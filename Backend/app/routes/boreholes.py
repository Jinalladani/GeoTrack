from flask import Blueprint, request, send_file, g, current_app
from io import BytesIO
from datetime import datetime, timezone
from ..extensions import db
from ..models.borehole import Borehole, resolve_borehole_status
from ..models.project import Project
from ..models.drilling import DrillingLayer, GroundwaterRecord
from ..models.sample import Sample, SPTRecord
from ..models.stratification import SoilRockStratification
from ..models.permeability import FieldPermeabilityTest
from ..models.photo import Photo, Document
from ..utils.response import success_response, error_response
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.storage import save_base64_file, delete_stored_file, resolve_stored_file_path
from ..utils.limiter import rate_limit
from ..utils.auth import roles_required, is_site_manager_only, get_assigned_project_ids, get_current_company_id, ensure_company_access
from ..services.borelog_pdf import BorelogPDFGenerator
from ..services.rfi_pdf import RFIPDFGenerator
from ..services.excel_templates import (
    generate_samples_template_xlsx,
    generate_strata_template_xlsx,
    parse_samples_file,
    parse_strata_file
)

boreholes_bp = Blueprint('boreholes', __name__)

def _ensure_borehole_access(borehole):
    denied = ensure_company_access(borehole.project.company_id if borehole.project else None)
    if denied:
        return denied
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and borehole.project_id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)
    return None


@boreholes_bp.route('/boreholes', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_boreholes():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    project_id = request.args.get('project_id')
    status = request.args.get('status')
    location_type = request.args.get('location_type')
    search = request.args.get('search', '').strip()
    page = request.args.get('page', 1, type=int)
    limit = request.args.get('limit', 500, type=int)

    query = Borehole.query.join(Project, Borehole.project_id == Project.id).filter(
        Borehole.deleted_at == None,
        Project.company_id == company_id
    )

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if not assigned_ids:
            return success_response(
                data=[],
                pagination={'page': page, 'limit': limit, 'total': 0, 'pages': 1}
            )
        query = query.filter(Borehole.project_id.in_(assigned_ids))

    if project_id and project_id != 'ALL':
        p_uuid = safe_uuid(project_id)
        if p_uuid:
            query = query.filter(Borehole.project_id == p_uuid)
    if location_type:
        query = query.filter(Borehole.location_type == location_type)
    if search:
        s = f"%{search}%"
        query = query.filter(db.or_(Borehole.borehole_no.ilike(s), Borehole.chainage_text.ilike(s)))

    all_matching = query.order_by(Borehole.created_at.asc(), Borehole.id.asc()).all()
    if status:
        target_status = status.strip().upper().replace(' ', '_')
        all_matching = [
            b for b in all_matching
            if resolve_borehole_status(b.start_date, b.end_date, b.status) == target_status
        ]
    total = len(all_matching)

    def _natural_bh_key(bh_no):
        parts = re.split(r'(\d+)', str(bh_no or '').strip().lower())
        return [(0, int(p)) if p.isdigit() else (1, p) for p in parts if p]

    all_matching.sort(
        key=lambda b: (
            b.created_at or datetime.min.replace(tzinfo=timezone.utc),
            _natural_bh_key(b.borehole_no)
        )
    )
    start_idx = max(0, (page - 1) * limit)
    boreholes = all_matching[start_idx:start_idx + limit] if limit > 0 else all_matching

    # Recalculate actual depth only if explicitly requested via sync_depth=true
    if request.args.get('sync_depth', '').lower() in ('1', 'true', 'yes'):
        synced = False
        for b in boreholes:
            old_status = b.status
            old_depth = float(b.actual_depth or 0.0)
            new_depth = b.recalculate_actual_depth()
            if old_status != b.status or old_depth != new_depth:
                synced = True
        if synced:
            try:
                db.session.commit()
            except Exception:
                db.session.rollback()

    return success_response(
        data=[b.to_dict() for b in boreholes],
        pagination={
            'page': page,
            'limit': limit,
            'total': total,
            'pages': (total + limit - 1) // limit if limit > 0 else 1
        }
    )

@boreholes_bp.route('/boreholes/<id>', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_borehole_details(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    # Sync and calculate latest drilling progress from last SPT/UDS entry
    try:
        borehole.recalculate_actual_depth()
        db.session.commit()
    except Exception:
        db.session.rollback()

    data = borehole.to_dict(detailed=True)
    data['drilling_logs'] = [l.to_dict() for l in borehole.drilling_layers.order_by(DrillingLayer.from_depth.asc()).all()]
    data['spt_records'] = [s.to_dict() for s in borehole.spt_records.order_by(SPTRecord.depth.asc()).all()]
    data['groundwater_records'] = [g.to_dict() for g in borehole.groundwater_records.order_by(GroundwaterRecord.measurement_date.desc()).all()]
    data['samples'] = [s.to_dict() for s in borehole.samples.order_by(db.desc('created_at')).all()]
    data['photos'] = [p.to_dict() for p in borehole.photos.order_by(db.desc('created_at')).all()]

    return success_response(data)

import re
import uuid
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
from ..models.project import Project

def _parse_float(val):
    if val is None or val == '':
        return None
    if isinstance(val, (int, float)):
        return float(val)
    cleaned = re.sub(r'[^\d.-]', '', str(val))
    try:
        return float(cleaned) if cleaned else None
    except (ValueError, TypeError):
        return None

_parse_uuid = safe_uuid

@boreholes_bp.route('/boreholes', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def create_borehole():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    data = request.get_json() or {}
    project_id_input = data.get('project_id')
    borehole_no = (data.get('borehole_no') or data.get('bhNo') or '').strip()

    if not borehole_no:
        return error_response("Borehole number is required", 422)

    current_user = getattr(g, 'current_user', None)
    site_manager_only = is_site_manager_only(current_user)
    assigned_ids = get_assigned_project_ids(current_user) if site_manager_only else []

    # Resolve project strictly within caller's company
    project = None
    proj_uuid = _parse_uuid(project_id_input)
    if proj_uuid:
        project = Project.query.filter_by(id=proj_uuid, company_id=company_id, deleted_at=None).first()
    if not project and project_id_input:
        project = Project.query.filter_by(project_code=str(project_id_input), company_id=company_id, deleted_at=None).first()
    if not project:
        if site_manager_only:
            if assigned_ids:
                project = Project.query.filter(Project.company_id == company_id, Project.id.in_(assigned_ids), Project.deleted_at.is_(None)).first()
        else:
            project = Project.query.filter_by(company_id=company_id, deleted_at=None).first()

    if not project:
        return error_response("No active project found. Please create a project before adding boreholes.", 422)

    if site_manager_only and project.id not in assigned_ids:
        return error_response("Access forbidden: Project is not assigned to you", 403)

    # Check for duplicate in same project (including soft deleted or case-insensitive)
    existing = Borehole.query.filter(
        Borehole.project_id == project.id,
        func.lower(Borehole.borehole_no) == borehole_no.lower()
    ).first()

    planned_depth = _parse_float(data.get('planned_depth') or data.get('plannedDepth')) or 20.0
    actual_depth = _parse_float(data.get('actual_depth') or data.get('actualDepth')) or 0.0

    chainage_txt = data.get('chainage_text') or data.get('chainage')
    ch_val = data.get('chainage_value') or _parse_float(chainage_txt)

    start_date_str = data.get('start_date') or data.get('startDate')
    end_date_str = data.get('end_date') or data.get('endDate')
    start_date = None
    if start_date_str:
        try:
            start_date = datetime.strptime(str(start_date_str)[:10], '%Y-%m-%d').date()
        except (ValueError, TypeError):
            start_date = None
    end_date = None
    if end_date_str:
        try:
            end_date = datetime.strptime(str(end_date_str)[:10], '%Y-%m-%d').date()
        except (ValueError, TypeError):
            end_date = None

    creator_name = current_user.full_name if (current_user and getattr(current_user, 'full_name', None)) else None
    provided_contractor = (
        data.get('drilling_contractor')
        or data.get('drillingContractor')
        or data.get('site_manager')
        or data.get('siteManager')
        or ''
    ).strip() or None
    assigned_contractor = creator_name if (site_manager_only or not provided_contractor) else provided_contractor

    resolved_status = resolve_borehole_status(start_date, end_date, data.get('status'))

    if existing:
        if existing.deleted_at is not None:
            # Reactivate soft-deleted borehole with updated details
            existing.deleted_at = None
            existing.borehole_no = borehole_no
            existing.chainage_text = chainage_txt
            existing.chainage_value = ch_val
            existing.latitude = _parse_float(data.get('latitude'))
            existing.longitude = _parse_float(data.get('longitude'))
            existing.rl = _parse_float(data.get('rl'))
            existing.location_type = data.get('location_type') or data.get('locationType') or 'Ground'
            existing.planned_depth = planned_depth
            existing.actual_depth = actual_depth
            existing.status = resolved_status
            existing.drilling_contractor = assigned_contractor
            existing.remarks = data.get('remarks')
            existing.start_date = start_date
            existing.end_date = end_date
            existing.updated_at = datetime.now(timezone.utc)
            try:
                db.session.commit()
                log_audit(action='RESTORE', entity_type='Borehole', entity_id=str(existing.id), project_id=str(project.id), new_values=existing.to_dict())
                return success_response(existing.to_dict(), message="Borehole created successfully", status_code=201)
            except Exception as e:
                db.session.rollback()
                return error_response(f"Failed to create borehole: {str(e)}", 500)
        else:
            return error_response(f"Borehole '{borehole_no}' already exists in project '{project.project_name}'", 409)

    borehole = Borehole(
        project_id=project.id,
        borehole_no=borehole_no,
        chainage_text=chainage_txt,
        chainage_value=ch_val,
        latitude=_parse_float(data.get('latitude')),
        longitude=_parse_float(data.get('longitude')),
        rl=_parse_float(data.get('rl')),
        location_type=data.get('location_type') or data.get('locationType') or 'Ground',
        planned_depth=planned_depth,
        actual_depth=actual_depth,
        status=resolved_status,
        drilling_contractor=assigned_contractor,
        remarks=data.get('remarks'),
        start_date=start_date,
        end_date=end_date
    )

    try:
        db.session.add(borehole)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error_response(f"Borehole '{borehole_no}' already exists in project '{project.project_name}'", 409)
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to create borehole: {str(e)}", 500)

    log_audit(action='CREATE', entity_type='Borehole', entity_id=str(borehole.id), project_id=str(project.id), new_values=borehole.to_dict())

    return success_response(borehole.to_dict(), message="Borehole created successfully", status_code=201)

@boreholes_bp.route('/boreholes/<id>', methods=['PUT', 'PATCH'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_borehole(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)

    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    data = request.get_json() or {}
    old_values = borehole.to_dict()

    # Allow moving borehole to another project if specified
    project_id_input = data.get('project_id') or data.get('projectId')
    if project_id_input:
        proj_uuid = _parse_uuid(project_id_input)
        if proj_uuid and proj_uuid != borehole.project_id:
            target_proj = Project.query.filter_by(id=proj_uuid, deleted_at=None).first()
            if target_proj:
                current_user = getattr(g, 'current_user', None)
                if is_site_manager_only(current_user) and target_proj.id not in get_assigned_project_ids(current_user):
                    return error_response("Access forbidden: Target project is not assigned to you", 403)
                borehole.project_id = target_proj.id

    bh_no_input = data.get('borehole_no') or data.get('bhNo')
    if bh_no_input is not None:
        new_bh_no = bh_no_input.strip()
        if new_bh_no and new_bh_no.lower() != (borehole.borehole_no or '').lower():
            # Check duplicate in same project
            dup = Borehole.query.filter(
                Borehole.project_id == borehole.project_id,
                Borehole.id != borehole.id,
                Borehole.deleted_at == None,
                func.lower(Borehole.borehole_no) == new_bh_no.lower()
            ).first()
            if dup:
                return error_response(f"Borehole '{new_bh_no}' already exists in this project", 409)
            borehole.borehole_no = new_bh_no

    if 'chainage_text' in data or 'chainage' in data:
        borehole.chainage_text = data.get('chainage_text') or data.get('chainage')
    if 'chainage_value' in data or 'chainageValue' in data:
        val = data.get('chainage_value') if 'chainage_value' in data else data.get('chainageValue')
        borehole.chainage_value = _parse_float(val)
    elif ('chainage_text' in data or 'chainage' in data) and borehole.chainage_text:
        borehole.chainage_value = _parse_float(borehole.chainage_text)

    if 'latitude' in data:
        borehole.latitude = _parse_float(data['latitude'])
    if 'longitude' in data:
        borehole.longitude = _parse_float(data['longitude'])
    if 'rl' in data:
        borehole.rl = _parse_float(data['rl'])
    if 'location_type' in data or 'locationType' in data:
        borehole.location_type = data.get('location_type') or data.get('locationType') or 'Ground'
    if 'planned_depth' in data or 'plannedDepth' in data:
        p_depth = data.get('planned_depth') if 'planned_depth' in data else data.get('plannedDepth')
        borehole.planned_depth = _parse_float(p_depth)
    if 'actual_depth' in data or 'actualDepth' in data:
        a_depth = data.get('actual_depth') if 'actual_depth' in data else data.get('actualDepth')
        borehole.actual_depth = _parse_float(a_depth)
    if 'status' in data:
        borehole.status = data['status'].upper().replace(' ', '_')
    if 'drilling_contractor' in data or 'drillingContractor' in data or 'site_manager' in data or 'siteManager' in data:
        borehole.drilling_contractor = data.get('drilling_contractor') or data.get('drillingContractor') or data.get('site_manager') or data.get('siteManager')
    if 'remarks' in data:
        borehole.remarks = data['remarks']

    if 'start_date' in data or 'startDate' in data:
        s_date = data.get('start_date') if 'start_date' in data else data.get('startDate')
        if s_date:
            try:
                borehole.start_date = datetime.strptime(str(s_date)[:10], '%Y-%m-%d').date()
            except (ValueError, TypeError):
                borehole.start_date = None
        else:
            borehole.start_date = None

    if 'end_date' in data or 'endDate' in data:
        e_date = data.get('end_date') if 'end_date' in data else data.get('endDate')
        if e_date:
            try:
                borehole.end_date = datetime.strptime(str(e_date)[:10], '%Y-%m-%d').date()
            except (ValueError, TypeError):
                borehole.end_date = None
        else:
            borehole.end_date = None

    if any(k in data for k in ('start_date', 'startDate', 'end_date', 'endDate')):
        borehole.sync_status_from_dates()

    borehole.updated_at = datetime.now(timezone.utc)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error_response("Borehole number conflict in this project", 409)
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to update borehole: {str(e)}", 500)

    log_audit(action='UPDATE', entity_type='Borehole', entity_id=str(borehole.id), project_id=str(borehole.project_id), old_values=old_values, new_values=borehole.to_dict())

    return success_response(borehole.to_dict(), message="Borehole updated successfully")

@boreholes_bp.route('/boreholes/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def delete_borehole(id):
    b_id = safe_uuid(id)
    if not b_id:
        return error_response("Borehole not found", 404)

    borehole = Borehole.query.filter_by(id=b_id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    now = datetime.now(timezone.utc)
    borehole.deleted_at = now

    # Cascade soft-delete to child samples
    Sample.query.filter_by(borehole_id=borehole.id, deleted_at=None).update({'deleted_at': now})

    db.session.commit()

    log_audit(action='DELETE', entity_type='Borehole', entity_id=str(borehole.id), project_id=str(borehole.project_id))
    return success_response({'id': str(borehole.id)}, message="Borehole deleted")

@boreholes_bp.route('/boreholes/<id>/restore', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def restore_borehole(id):
    b_id = safe_uuid(id)
    if not b_id:
        return error_response("Borehole not found", 404)

    borehole = Borehole.query.filter_by(id=b_id).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied
    if not borehole.deleted_at:
        return error_response("Borehole is not deleted", 400)

    borehole.deleted_at = None
    Sample.query.filter_by(borehole_id=borehole.id).update({'deleted_at': None})
    db.session.commit()

    log_audit(action='RESTORE', entity_type='Borehole', entity_id=str(borehole.id), project_id=str(borehole.project_id))
    return success_response(borehole.to_dict(), message="Borehole restored successfully")

# --- DRILLING LAYERS ---
@boreholes_bp.route('/boreholes/<id>/drilling-layers', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_drilling_layers(id):
    borehole = safe_get(Borehole, id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        layers = DrillingLayer.query.filter_by(borehole_id=id).order_by(DrillingLayer.from_depth.asc()).all()
        return success_response([l.to_dict() for l in layers])

    data = request.get_json() or {}
    layer = DrillingLayer(
        borehole_id=id,
        from_depth=data.get('from_depth', 0),
        to_depth=data.get('to_depth', 0),
        description=data.get('description', ''),
        colour=data.get('colour'),
        consistency_density=data.get('consistency_density') or data.get('stratum_title') or data.get('consistency'),
        remarks=data.get('remarks')
    )
    db.session.add(layer)
    db.session.commit()
    return success_response(layer.to_dict(), message="Drilling layer added successfully", status_code=201)

@boreholes_bp.route('/boreholes/<id>/drilling-layers/bulk', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def bulk_create_drilling_layers(id):
    borehole = Borehole.query.get(id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    req_data = request.get_json() or {}
    layers_list = req_data if isinstance(req_data, list) else req_data.get('layers', [])
    created = []
    for item in layers_list:
        l = DrillingLayer(
            borehole_id=id,
            from_depth=item.get('from_depth', 0),
            to_depth=item.get('to_depth', 0),
            description=item.get('description', ''),
            colour=item.get('colour'),
            consistency_density=item.get('consistency_density') or item.get('stratum_title') or item.get('consistency'),
            remarks=item.get('remarks')
        )
        db.session.add(l)
        created.append(l)
    db.session.commit()
    return success_response([l.to_dict() for l in created], message=f"{len(created)} strata layers added successfully", status_code=201)

@boreholes_bp.route('/boreholes/<id>/drilling-layers/clear', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def clear_all_drilling_layers(id):
    borehole = Borehole.query.get(id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    DrillingLayer.query.filter_by(borehole_id=id).delete()
    db.session.commit()
    return success_response({'cleared': True}, message="All strata cleared successfully")

@boreholes_bp.route('/boreholes/<id>/drilling-layers/<layer_id>', methods=['PUT', 'DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_or_delete_drilling_layer(id, layer_id):
    layer = DrillingLayer.query.filter_by(id=layer_id, borehole_id=id).first()
    if not layer:
        return error_response("Drilling layer not found", 404)
    borehole = Borehole.query.get(id)
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied

    if request.method == 'DELETE':
        db.session.delete(layer)
        db.session.commit()
        return success_response({'id': str(layer_id)}, message="Drilling layer deleted successfully")

    data = request.get_json() or {}
    if 'from_depth' in data:
        layer.from_depth = data['from_depth']
    if 'to_depth' in data:
        layer.to_depth = data['to_depth']
    if 'description' in data:
        layer.description = data['description']
    if 'colour' in data:
        layer.colour = data['colour']
    if 'consistency_density' in data or 'stratum_title' in data or 'consistency' in data:
        layer.consistency_density = data.get('consistency_density') or data.get('stratum_title') or data.get('consistency')
    if 'remarks' in data:
        layer.remarks = data['remarks']
    
    layer.updated_at = datetime.now(timezone.utc)
    db.session.commit()
    return success_response(layer.to_dict(), message="Drilling layer updated successfully")

# --- SPT RECORDS ---
@boreholes_bp.route('/boreholes/<id>/spt', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_spt(id):
    borehole = Borehole.query.get(id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        records = SPTRecord.query.filter_by(borehole_id=id).order_by(SPTRecord.depth.asc()).all()
        return success_response([r.to_dict() for r in records])

    data = request.get_json() or {}
    test_date = None
    if data.get('test_date') or data.get('date'):
        d_str = str(data.get('test_date') or data.get('date'))[:10]
        try:
            test_date = datetime.strptime(d_str, '%Y-%m-%d').date()
        except ValueError:
            test_date = datetime.now(timezone.utc).date()
    else:
        test_date = datetime.now(timezone.utc).date()

    n_val = data.get('n_value')
    b2 = data.get('blow_2')
    b3 = data.get('blow_3')
    if (n_val is None or n_val == '') and b2 is not None and b3 is not None:
        try:
            n_val = int(b2) + int(b3)
        except (ValueError, TypeError):
            n_val = 0
            
    corr = _parse_float(data.get('correction_factor')) or 1.0
    n60_val = _parse_float(data.get('n60'))
    if n60_val is None and n_val is not None:
        n60_val = round(float(n_val) * float(corr), 2)
    
    spt = SPTRecord(
        project_id=borehole.project_id,
        borehole_id=id,
        test_date=test_date,
        depth=_parse_float(data.get('depth')) or 0,
        seating_blow=data.get('seating_blow'),
        blow_1=data.get('blow_1'),
        blow_2=data.get('blow_2'),
        blow_3=data.get('blow_3'),
        n_value=n_val,
        correction_factor=corr,
        n60=n60_val,
        remarks=data.get('remarks')
    )
    db.session.add(spt)
    db.session.flush()

    borehole.recalculate_actual_depth()
    db.session.commit()
    return success_response(spt.to_dict(), message="SPT record added successfully", status_code=201)

@boreholes_bp.route('/boreholes/<id>/spt/<spt_id>', methods=['PUT', 'DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_or_delete_spt(id, spt_id):
    spt = SPTRecord.query.filter_by(id=spt_id, borehole_id=id).first()
    if not spt:
        return error_response("SPT record not found", 404)

    borehole = Borehole.query.get(id)
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied

    if request.method == 'DELETE':
        db.session.delete(spt)
        db.session.flush()
        if borehole:
            borehole.recalculate_actual_depth()
        db.session.commit()
        return success_response({'id': str(spt_id)}, message="SPT record deleted successfully")

    data = request.get_json() or {}
    if 'depth' in data:
        spt.depth = _parse_float(data['depth'])
    if 'seating_blow' in data:
        spt.seating_blow = data['seating_blow']
    if 'blow_1' in data:
        spt.blow_1 = data['blow_1']
    if 'blow_2' in data:
        spt.blow_2 = data['blow_2']
    if 'blow_3' in data:
        spt.blow_3 = data['blow_3']
    if 'n_value' in data:
        spt.n_value = data['n_value']
    if 'correction_factor' in data:
        spt.correction_factor = _parse_float(data['correction_factor'])
    if 'n60' in data:
        spt.n60 = _parse_float(data['n60'])
    if 'remarks' in data:
        spt.remarks = data['remarks']
    if 'test_date' in data or 'date' in data:
        d_str = str(data.get('test_date') or data.get('date'))[:10]
        try:
            spt.test_date = datetime.strptime(d_str, '%Y-%m-%d').date()
        except ValueError:
            pass
            
    spt.updated_at = datetime.now(timezone.utc)
    db.session.flush()
    if borehole:
        borehole.recalculate_actual_depth()
    db.session.commit()
    return success_response(spt.to_dict(), message="SPT record updated successfully")

# --- GROUNDWATER RECORDS ---
@boreholes_bp.route('/boreholes/<id>/groundwater', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_groundwater(id):
    borehole = Borehole.query.get(id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        records = GroundwaterRecord.query.filter_by(borehole_id=id).order_by(GroundwaterRecord.measurement_date.desc()).all()
        return success_response([r.to_dict() for r in records])

    data = request.get_json() or {}
    m_date = None
    if data.get('measurement_date') or data.get('date'):
        d_str = str(data.get('measurement_date') or data.get('date'))[:10]
        try:
            m_date = datetime.strptime(d_str, '%Y-%m-%d').date()
        except ValueError:
            m_date = datetime.now(timezone.utc).date()
    else:
        m_date = datetime.now(timezone.utc).date()

    rec = GroundwaterRecord(
        borehole_id=id,
        measurement_date=m_date,
        water_level=_parse_float(data.get('water_level') or data.get('depth')),
        measurement_method=data.get('measurement_method') or data.get('method') or 'Tape Method',
        remarks=data.get('remarks')
    )
    db.session.add(rec)
    db.session.commit()
    return success_response(rec.to_dict(), message="Groundwater observation saved", status_code=201)

@boreholes_bp.route('/boreholes/<id>/groundwater/<gw_id>', methods=['PUT', 'DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_or_delete_groundwater(id, gw_id):
    rec = GroundwaterRecord.query.filter_by(id=gw_id, borehole_id=id).first()
    if not rec:
        return error_response("Groundwater record not found", 404)
    borehole = Borehole.query.get(id)
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied

    if request.method == 'DELETE':
        db.session.delete(rec)
        db.session.commit()
        return success_response({'id': str(gw_id)}, message="Groundwater record deleted")

    data = request.get_json() or {}
    if 'water_level' in data or 'depth' in data:
        rec.water_level = _parse_float(data.get('water_level') or data.get('depth'))
    if 'measurement_method' in data or 'method' in data:
        rec.measurement_method = data.get('measurement_method') or data.get('method')
    if 'remarks' in data:
        rec.remarks = data['remarks']
    if 'measurement_date' in data or 'date' in data:
        d_str = str(data.get('measurement_date') or data.get('date'))[:10]
        try:
            rec.measurement_date = datetime.strptime(d_str, '%Y-%m-%d').date()
        except ValueError:
            pass

    db.session.commit()
    return success_response(rec.to_dict(), message="Groundwater record updated")

# --- DOCUMENTS ---
@boreholes_bp.route('/boreholes/<id>/documents', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_borehole_documents(id):
    borehole = safe_get(Borehole, id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        docs = Document.query.filter_by(borehole_id=borehole.id).order_by(Document.created_at.desc()).all()
        return success_response([d.to_dict() for d in docs])

    data = request.get_json() or {}
    raw_doc_url = data.get('file_url') or data.get('url') or ''
    file_name = data.get('file_name') or 'document.pdf'
    target_company_id = borehole.project.company_id if borehole.project else get_current_company_id()
    try:
        actual_file_url = save_base64_file(raw_doc_url, subfolder='documents', original_name=file_name, company_id=target_company_id)
    except ValueError as ve:
        return error_response(str(ve), 422)

    current_user = getattr(g, 'current_user', None)
    doc = Document(
        project_id=borehole.project_id,
        borehole_id=borehole.id,
        document_type=data.get('document_type') or data.get('type') or 'Drilling Log',
        file_name=file_name,
        file_url=actual_file_url,
        uploaded_by=_parse_uuid(data.get('uploaded_by')) or (current_user.id if current_user else None)
    )
    db.session.add(doc)
    db.session.commit()
    log_audit(action='UPLOAD_DOCUMENT', entity_type='Document', entity_id=str(doc.id), project_id=str(borehole.project_id))
    return success_response(doc.to_dict(), message="Document uploaded successfully", status_code=201)

@boreholes_bp.route('/boreholes/<id>/documents/<doc_id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def delete_borehole_document(id, doc_id):
    b_id = safe_uuid(id)
    d_id = safe_uuid(doc_id)
    if not b_id or not d_id:
        return error_response("Document not found", 404)
    doc = Document.query.filter_by(id=d_id, borehole_id=b_id).first()
    if not doc:
        return error_response("Document not found", 404)
    borehole = safe_get(Borehole, b_id)
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied

    if doc.file_url:
        delete_stored_file(doc.file_url)
    db.session.delete(doc)
    db.session.commit()
    log_audit(action='DELETE', entity_type='Document', entity_id=str(doc_id), project_id=str(doc.project_id))
    return success_response({'id': str(doc_id)}, message="Document deleted successfully")

# --- PHOTOS ---
@boreholes_bp.route('/boreholes/<id>/photos', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_borehole_photos(id):
    borehole = safe_get(Borehole, id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        photos = Photo.query.filter_by(borehole_id=borehole.id).order_by(Photo.created_at.desc()).all()
        return success_response([p.to_dict() for p in photos])

    data = request.get_json() or {}
    raw_file_url = data.get('file_url') or data.get('url') or ''
    file_name = data.get('file_name') or 'photo.jpg'
    target_company_id = borehole.project.company_id if borehole.project else get_current_company_id()

    # Save base64 image data to disk as real image
    try:
        actual_file_url = save_base64_file(raw_file_url, subfolder='photos', original_name=file_name, company_id=target_company_id)
        thumb_input = data.get('thumbnail_url')
        if thumb_input and thumb_input != raw_file_url:
            actual_thumb_url = save_base64_file(thumb_input, subfolder='photos', original_name=f"thumb_{file_name}", company_id=target_company_id)
        else:
            actual_thumb_url = actual_file_url
    except ValueError as ve:
        return error_response(str(ve), 422)

    current_user = getattr(g, 'current_user', None)
    photo = Photo(
        project_id=borehole.project_id,
        borehole_id=borehole.id,
        category=data.get('category') or 'Drilling Activity',
        file_name=file_name,
        file_url=actual_file_url,
        thumbnail_url=actual_thumb_url,
        depth=_parse_float(data.get('depth')),
        description=data.get('description') or data.get('caption') or '',
        uploaded_by=safe_uuid(data.get('uploaded_by')) or (current_user.id if current_user else None)
    )
    db.session.add(photo)
    db.session.commit()
    log_audit(action='UPLOAD_PHOTO', entity_type='Photo', entity_id=str(photo.id), project_id=str(borehole.project_id))
    return success_response(photo.to_dict(), message="Photo uploaded successfully", status_code=201)

@boreholes_bp.route('/boreholes/<id>/photos/<photo_id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def delete_borehole_photo(id, photo_id):
    b_id = safe_uuid(id)
    p_id = safe_uuid(photo_id)
    if not b_id or not p_id:
        return error_response("Photo not found", 404)

    photo = Photo.query.filter_by(id=p_id, borehole_id=b_id).first()
    if not photo:
        return error_response("Photo not found", 404)
    borehole = safe_get(Borehole, b_id)
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied

    delete_stored_file(photo.file_url)
    db.session.delete(photo)
    db.session.commit()
    log_audit(action='DELETE_PHOTO', entity_type='Photo', entity_id=str(photo_id), project_id=str(photo.project_id))
    return success_response({'id': str(photo_id)}, message="Photo deleted successfully")


# --- PDF & RFI GENERATION MODULE (Integrated with ReportLab Engine) ---

def _build_pdf_data(borehole):
    proj = borehole.project

    # 1. Gather Strata (Soil & Rock Stratification)
    strata_records = SoilRockStratification.query.filter_by(borehole_id=borehole.id).order_by(SoilRockStratification.from_depth.asc()).all()
    strata = []
    if strata_records:
        for st in strata_records:
            strata.append({
                "from_depth": float(st.from_depth) if st.from_depth is not None else 0.0,
                "to_depth": float(st.to_depth) if st.to_depth is not None else 0.0,
                "title": st.stratum_title or '',
                "description": st.description or '',
                "remarks": st.remarks or ''
            })
    else:
        for layer in borehole.drilling_layers.order_by(DrillingLayer.from_depth.asc()).all():
            strata.append({
                "from_depth": float(layer.from_depth) if layer.from_depth is not None else 0.0,
                "to_depth": float(layer.to_depth) if layer.to_depth is not None else 0.0,
                "title": layer.consistency_density or layer.description or '',
                "description": layer.description or '',
                "remarks": layer.remarks or ''
            })

    # 2. Gather Samples (SPT, UDS, DS, CORE)
    samples_records = Sample.query.filter_by(borehole_id=borehole.id).order_by(Sample.depth_from.asc().nulls_last()).all()
    samples = []
    for samp in samples_records:
        samples.append({
            "from_depth": float(samp.depth_from) if samp.depth_from is not None else 0.0,
            "to_depth": float(samp.depth_to) if samp.depth_to is not None else (float(samp.depth_from or 0.0) + 1.5),
            "sample_type": samp.sample_type or 'SPT',
            "sample_id": samp.sample_code or '',
            "n1": samp.n1 or '',
            "n2": samp.n2 or '',
            "n3": samp.n3 or '',
            "n_val": samp.n_value or '',
            "tcr": samp.tcr or '',
            "scr": samp.scr or '',
            "rqd": samp.rqd or '',
            "remarks": samp.remarks or ''
        })

    # Format Coordinates
    coords = ""
    if borehole.latitude is not None and borehole.longitude is not None:
        coords = f"Lat: {float(borehole.latitude):.6f}° N, Long: {float(borehole.longitude):.6f}° E"

    # Location / Chainage
    loc = borehole.chainage_text or (f"Ch. {float(borehole.chainage_value):.3f}" if borehole.chainage_value is not None else (borehole.location_type or (proj.location if proj else '')))

    # Rig & Operator string
    rig_op = borehole.rig_and_operator or (borehole.operator_name or '')

    general_remarks = [
        borehole.general_remarks_1 or "1.  Borehole logged based on field observation and recovered samples.",
        borehole.general_remarks_2 or "2.  SPT carried out at 1.5 m interval or as specified.",
        borehole.general_remarks_3 or "3.  Samples preserved and transported to laboratory.",
        borehole.general_remarks_4 or "4.  Groundwater level measured after 24 hours of completion of drilling."
    ]

    total_d = float(borehole.actual_depth if (borehole.actual_depth and float(borehole.actual_depth) > 0) else (borehole.planned_depth or 15.0))
    proposed_d = float(borehole.planned_depth if (borehole.planned_depth is not None and float(borehole.planned_depth) > 0) else total_d)

    perm_tests = (
        FieldPermeabilityTest.query
        .filter_by(borehole_id=borehole.id)
        .order_by(FieldPermeabilityTest.created_at.asc())
        .all()
    )

    return {
        "project_name": proj.project_name if proj else "",
        "name_of_work": (proj.description or "").strip() if proj else "",
        "loi_no": (proj.loi_no if proj and proj.loi_no else "") or current_app.config.get("DEFAULT_LOI_NO", ""),
        "stretch": (proj.stretch if proj else "") or "",
        "client_name": (proj.client.name if proj and proj.client else "") or current_app.config.get("DEFAULT_CLIENT_NAME", "Client Organization"),
        "investigation_agency": (proj.company.name if proj and proj.company and proj.company.name else "") or current_app.config.get("DEFAULT_COMPANY_NAME", "GeoTrack Engineering Platform"),
        "company_code": (proj.company.code if proj and proj.company and proj.company.code else "") or "GEO",
        "company_logo_path": resolve_stored_file_path(proj.company.logo_url) if proj and proj.company and proj.company.logo_url else "",
        "location": loc,
        "structure_location": borehole.structure_location or "Pier Location / Alignment",
        "borehole_id": borehole.borehole_no,
        "coordinates": coords,
        "ground_rl": float(borehole.rl) if borehole.rl is not None else 0.0,
        "total_depth": total_d,
        "proposed_depth": proposed_d,
        "depth_per_page": 15.0,
        "drilling_method": borehole.drilling_method or "Rotary Wash / Core",
        "borehole_dia": borehole.borehole_dia or "101 mm",
        "drilling_date": borehole.drilling_date or (borehole.created_at.strftime('%d-%m-%Y') if borehole.created_at else ""),
        "rig_and_operator": rig_op,
        "logged_by": borehole.logged_by or current_app.config.get("DEFAULT_LOGGED_BY", ""),
        "logged_by_desig": borehole.logged_by_desig or "Site Geotechnical Engineer",
        "logged_by_date": borehole.logged_by_date or (borehole.created_at.strftime('%d-%m-%Y') if borehole.created_at else ""),
        "checked_by": borehole.checked_by or current_app.config.get("DEFAULT_CHECKED_BY", ""),
        "checked_by_desig": borehole.checked_by_desig or "Senior Geotechnical Engineer",
        "checked_by_date": borehole.checked_by_date or (borehole.created_at.strftime('%d-%m-%Y') if borehole.created_at else ""),
        "rfi_date": borehole.rfi_date or (borehole.created_at.strftime('%d-%m-%Y') if borehole.created_at else ""),
        "inspection_date_time": borehole.inspection_date_time or "",
        "rfi_prepared_by": borehole.rfi_prepared_by or current_app.config.get("DEFAULT_LOGGED_BY", ""),
        "rfi_designation": borehole.rfi_designation or "Senior Engineer",
        "water_level_depth": borehole.water_level_depth or "",
        "gw_initial": borehole.gw_initial or "",
        "gw_final": borehole.gw_final or "",
        "gw_during": borehole.gw_during or "",
        "general_remarks": general_remarks,
        "strata": strata,
        "samples": samples,
        "permeability_tests": [t.to_dict() for t in perm_tests]
    }


@boreholes_bp.route('/boreholes/<id>/pdf-data', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_borehole_pdf_data(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    data = _build_pdf_data(borehole)
    return success_response(data)


@boreholes_bp.route('/boreholes/<id>/pdf-metadata', methods=['PUT'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_borehole_pdf_metadata(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    body = request.get_json() or {}

    # Update project-level fields if provided
    if borehole.project:
        if 'stretch' in body:
            borehole.project.stretch = body['stretch']
        if 'loi_no' in body:
            borehole.project.loi_no = body['loi_no']

    # Update borehole-level fields
    for field in [
        'structure_location', 'borehole_dia', 'drilling_method', 'drilling_date',
        'operator_name', 'rig_and_operator', 'water_level_depth', 'gw_initial',
        'gw_during', 'gw_final', 'logged_by', 'logged_by_desig', 'logged_by_date',
        'checked_by', 'checked_by_desig', 'checked_by_date', 'rfi_date',
        'inspection_date_time', 'rfi_prepared_by', 'rfi_designation'
    ]:
        if field in body:
            setattr(borehole, field, body[field])

    if 'general_remarks' in body and isinstance(body['general_remarks'], list):
        gr = body['general_remarks']
        if len(gr) > 0: borehole.general_remarks_1 = gr[0]
        if len(gr) > 1: borehole.general_remarks_2 = gr[1]
        if len(gr) > 2: borehole.general_remarks_3 = gr[2]
        if len(gr) > 3: borehole.general_remarks_4 = gr[3]

    db.session.commit()
    updated_data = _build_pdf_data(borehole)
    return success_response(updated_data, message="PDF metadata updated successfully")


@boreholes_bp.route('/boreholes/<id>/generate-borelog-pdf', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
@rate_limit(max_requests=30, window_seconds=60, key_prefix='pdf_borelog')
def generate_borelog_pdf(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    try:
        data = _build_pdf_data(borehole)
        generator = BorelogPDFGenerator(data)
        pdf_bytes = generator.generate_pdf()

        filename = f"Borehole_Log_{borehole.borehole_no or 'BH'}.pdf"
        return send_file(
            BytesIO(pdf_bytes),
            mimetype='application/pdf',
            as_attachment=False,
            download_name=filename
        )
    except Exception as e:
        current_app.logger.exception("Borehole Log PDF generation failed for %s", id)
        return error_response(f"Failed to generate Borehole Log PDF: {str(e)}", 500)


@boreholes_bp.route('/boreholes/<id>/generate-rfi-pdf', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
@rate_limit(max_requests=30, window_seconds=60, key_prefix='pdf_rfi')
def generate_rfi_pdf(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    try:
        data = _build_pdf_data(borehole)
        for field in ('rfi_date', 'inspection_date_time', 'rfi_prepared_by', 'rfi_designation'):
            val = request.args.get(field)
            if val is not None:
                data[field] = val
        generator = RFIPDFGenerator(data)
        pdf_bytes = generator.generate_pdf()

        filename = f"RFI-GI-{generator.rfi_num_str}_{borehole.borehole_no or 'BH'}.pdf"
        return send_file(
            BytesIO(pdf_bytes),
            mimetype='application/pdf',
            as_attachment=False,
            download_name=filename
        )
    except Exception as e:
        current_app.logger.exception("RFI PDF generation failed for %s", id)
        return error_response(f"Failed to generate RFI PDF: {str(e)}", 500)


# =========================================================================
# EXCEL TEMPLATES & BULK EXCEL UPLOADS
# =========================================================================

@boreholes_bp.route('/boreholes/<id>/samples-template', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def download_samples_template(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied
    bh_no = borehole.borehole_no if borehole else 'BH'
    data_bytes, filename = generate_samples_template_xlsx(bh_no)
    mimetype = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' if filename.endswith('.xlsx') else 'text/csv'
    return send_file(
        BytesIO(data_bytes),
        mimetype=mimetype,
        as_attachment=True,
        download_name=filename
    )


@boreholes_bp.route('/boreholes/<id>/strata-template', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def download_strata_template(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if borehole:
        denied = _ensure_borehole_access(borehole)
        if denied:
            return denied
    bh_no = borehole.borehole_no if borehole else 'BH'
    data_bytes, filename = generate_strata_template_xlsx(bh_no)
    mimetype = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' if filename.endswith('.xlsx') else 'text/csv'
    return send_file(
        BytesIO(data_bytes),
        mimetype=mimetype,
        as_attachment=True,
        download_name=filename
    )


@boreholes_bp.route('/boreholes/<id>/upload-samples-excel', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def upload_samples_excel(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    file = request.files.get('file')
    if not file or not file.filename:
        return error_response("No Excel/CSV file uploaded", 400)

    try:
        content = file.read()
        records = parse_samples_file(content, file.filename)
        if not records:
            return error_response("No valid sample/SPT rows found in uploaded file. Please check column headers.", 400)

        imported = 0
        import uuid
        for r in records:
            from_d = float(r.get('from_depth', 0.0))
            to_d = float(r.get('to_depth', round(from_d + 1.5, 2)))
            stype = (r.get('sample_type') or 'SPT').upper()
            raw_sid = (r.get('sample_id') or '').strip()

            # 1. Match existing sample within THIS borehole first
            existing = None
            if raw_sid:
                existing = Sample.query.filter(
                    Sample.borehole_id == id,
                    Sample.sample_code.ilike(raw_sid)
                ).first()

            if not existing:
                existing = Sample.query.filter(
                    Sample.borehole_id == id,
                    Sample.sample_type == stype,
                    db.func.abs(Sample.depth_from - from_d) < 0.05
                ).first()

            if existing:
                existing.depth_from = from_d
                existing.depth_to = to_d
                existing.sample_type = stype
                if raw_sid:
                    conflict = Sample.query.filter(
                        Sample.sample_code.ilike(raw_sid),
                        Sample.id != existing.id
                    ).first()
                    if not conflict:
                        existing.sample_code = raw_sid
                existing.n1 = r.get('n1', '-')
                existing.n2 = r.get('n2', '-')
                existing.n3 = r.get('n3', '-')
                existing.n_value = r.get('n_val', '-')
                existing.tcr = r.get('tcr', '-')
                existing.scr = r.get('scr', '-')
                existing.rqd = r.get('rqd', '-')
                existing.remarks = r.get('remarks', '')
            else:
                base_code = raw_sid if raw_sid else f"{borehole.borehole_no}-{stype}-{str(int(from_d)).zfill(2)}"
                code_to_use = base_code
                dup = Sample.query.filter(Sample.sample_code.ilike(code_to_use)).first()
                if dup:
                    if not code_to_use.startswith(borehole.borehole_no):
                        code_to_use = f"{borehole.borehole_no}-{code_to_use}"
                    dup2 = Sample.query.filter(Sample.sample_code.ilike(code_to_use)).first()
                    if dup2:
                        code_to_use = f"{code_to_use}-{uuid.uuid4().hex[:4].upper()}"

                sample = Sample(
                    sample_code=code_to_use,
                    project_id=borehole.project_id,
                    borehole_id=id,
                    sample_type=stype,
                    depth_from=from_d,
                    depth_to=to_d,
                    n1=r.get('n1', '-'),
                    n2=r.get('n2', '-'),
                    n3=r.get('n3', '-'),
                    n_value=r.get('n_val', '-'),
                    tcr=r.get('tcr', '-'),
                    scr=r.get('scr', '-'),
                    rqd=r.get('rqd', '-'),
                    remarks=r.get('remarks', ''),
                    status='COLLECTED',
                    collected_date=datetime.now(timezone.utc).date()
                )
                db.session.add(sample)
            imported += 1

        db.session.flush()
        borehole.recalculate_actual_depth()
        db.session.commit()
        return success_response(
            {'imported_count': imported},
            message=f"Successfully imported {imported} sample records from Excel!"
        )
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to process Excel file: {str(e)}", 500)


@boreholes_bp.route('/boreholes/<id>/upload-strata-excel', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def upload_strata_excel(id):
    borehole = Borehole.query.filter_by(id=id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    file = request.files.get('file')
    if not file or not file.filename:
        return error_response("No Excel/CSV file uploaded", 400)

    try:
        content = file.read()
        records = parse_strata_file(content, file.filename)
        if not records:
            return error_response("No valid strata rows found in uploaded file. Please check column headers.", 400)

        imported = 0
        for r in records:
            from_d = float(r.get('from_depth', 0.0))
            to_d = float(r.get('to_depth', round(from_d + 1.5, 2)))
            title = (r.get('title') or '').strip()
            desc = (r.get('description') or title or 'Strata layer').strip()
            rem = (r.get('remarks') or '').strip()

            # 1. Update/Insert in SoilRockStratification (Dedicated Stratification table)
            existing_strat = SoilRockStratification.query.filter(
                SoilRockStratification.borehole_id == id,
                db.func.abs(SoilRockStratification.from_depth - from_d) < 0.05
            ).first()

            if existing_strat:
                existing_strat.to_depth = to_d
                existing_strat.stratum_title = title or existing_strat.stratum_title
                existing_strat.description = desc
                existing_strat.remarks = rem
                existing_strat.updated_at = datetime.now(timezone.utc)
            else:
                strat = SoilRockStratification(
                    project_id=borehole.project_id,
                    borehole_id=id,
                    from_depth=from_d,
                    to_depth=to_d,
                    stratum_title=title,
                    description=desc,
                    remarks=rem
                )
                db.session.add(strat)

            # 2. Also keep DrillingLayer in sync
            existing_layer = DrillingLayer.query.filter(
                DrillingLayer.borehole_id == id,
                db.func.abs(DrillingLayer.from_depth - from_d) < 0.05
            ).first()

            if existing_layer:
                existing_layer.to_depth = to_d
                existing_layer.consistency_density = title or existing_layer.consistency_density
                existing_layer.description = desc
                existing_layer.remarks = rem
            else:
                layer = DrillingLayer(
                    borehole_id=id,
                    from_depth=from_d,
                    to_depth=to_d,
                    description=desc,
                    consistency_density=title,
                    remarks=rem
                )
                db.session.add(layer)

            imported += 1

        db.session.commit()
        return success_response(
            {'imported_count': imported},
            message=f"Successfully imported {imported} strata layers from Excel!"
        )
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to process Strata Excel file: {str(e)}", 500)


# =========================================================================
# FIELD PERMEABILITY TESTS (IS 5529 Part-1 2013 RA 2019)
# =========================================================================

@boreholes_bp.route('/boreholes/<id>/permeability-tests', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_permeability_tests(id):
    b_id = safe_uuid(id)
    if not b_id:
        return error_response("Borehole not found", 404)
    borehole = Borehole.query.filter_by(id=b_id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        tests = (
            FieldPermeabilityTest.query
            .filter_by(borehole_id=borehole.id)
            .order_by(FieldPermeabilityTest.created_at.asc())
            .all()
        )
        return success_response([t.to_dict() for t in tests])

    data = request.get_json(force=True, silent=True) or {}
    current_user = getattr(g, 'current_user', None)
    obs = data.get('observations')
    if not isinstance(obs, list):
        obs = []

    rec = FieldPermeabilityTest(
        project_id=borehole.project_id,
        borehole_id=borehole.id,
        depth_of_borehole=str(data.get('depth_of_borehole') or '').strip() or None,
        depth_of_casing_pipe=str(data.get('depth_of_casing_pipe') or '').strip() or None,
        test_section_length=str(data.get('test_section_length') or '').strip() or None,
        borehole_diameter=str(data.get('borehole_diameter') or '').strip() or None,
        temperature=str(data.get('temperature') or '').strip() or None,
        groundwater_level=str(data.get('groundwater_level') or '').strip() or None,
        remarks=str(data.get('remarks') or '').strip() or None,
        tested_by=str(data.get('tested_by') or '').strip() or None,
        checked_by=str(data.get('checked_by') or '').strip() or None,
        observations=obs,
        created_by=current_user.id if current_user else None
    )
    db.session.add(rec)
    db.session.commit()
    log_audit(action='CREATE', entity_type='FieldPermeabilityTest', entity_id=str(rec.id), project_id=str(borehole.project_id))
    return success_response(rec.to_dict(), message="Field permeability test saved successfully", status_code=201)


@boreholes_bp.route('/boreholes/<id>/permeability-tests/<test_id>', methods=['PUT', 'DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_or_delete_permeability_test(id, test_id):
    b_id = safe_uuid(id)
    t_id = safe_uuid(test_id)
    if not b_id or not t_id:
        return error_response("Field permeability test not found", 404)

    borehole = Borehole.query.filter_by(id=b_id, deleted_at=None).first()
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _ensure_borehole_access(borehole)
    if denied:
        return denied

    rec = FieldPermeabilityTest.query.filter_by(id=t_id, borehole_id=borehole.id).first()
    if not rec:
        return error_response("Field permeability test not found", 404)

    if request.method == 'DELETE':
        db.session.delete(rec)
        db.session.commit()
        return success_response({'id': str(t_id)}, message="Field permeability test deleted successfully")

    data = request.get_json(force=True, silent=True) or {}
    for field in [
        'depth_of_borehole',
        'depth_of_casing_pipe',
        'test_section_length',
        'borehole_diameter',
        'temperature',
        'groundwater_level',
        'remarks',
        'tested_by',
        'checked_by'
    ]:
        if field in data:
            val = data[field]
            setattr(rec, field, str(val).strip() if val is not None and str(val).strip() != '' else None)

    if 'observations' in data and isinstance(data['observations'], list):
        rec.observations = data['observations']

    rec.updated_at = datetime.now(timezone.utc)
    db.session.commit()
    return success_response(rec.to_dict(), message="Field permeability test updated successfully")
