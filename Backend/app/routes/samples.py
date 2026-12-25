import uuid
from flask import Blueprint, request, g
from datetime import datetime, timezone
from ..extensions import db
from ..models.sample import Sample, UDSSample, RockCoreSample
from ..models.borehole import Borehole
from ..models.project import Project
from ..models.user import User
from ..utils.response import success_response, error_response
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.auth import roles_required, admin_required, is_site_manager_only, get_assigned_project_ids, get_current_company_id, ensure_company_access

samples_bp = Blueprint('samples', __name__)

@samples_bp.route('/samples', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_samples():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    project_id = request.args.get('project_id')
    borehole_id = request.args.get('borehole_id')
    sample_type = request.args.get('sample_type')
    status = request.args.get('status')
    search = request.args.get('search', '').strip()
    page = request.args.get('page', 1, type=int)
    limit = request.args.get('limit', 50, type=int)

    query = Sample.query.join(Project, Sample.project_id == Project.id).filter(
        Sample.deleted_at == None,
        Project.company_id == company_id
    )

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if not assigned_ids:
            return success_response(data=[], pagination={'page': page, 'limit': limit, 'total': 0, 'pages': 1})
        query = query.filter(Sample.project_id.in_(assigned_ids))

    if project_id and project_id != 'ALL':
        p_uuid = safe_uuid(project_id)
        if p_uuid:
            query = query.filter(Sample.project_id == p_uuid)
    if borehole_id and borehole_id != 'ALL':
        b_uuid = safe_uuid(borehole_id)
        if b_uuid:
            query = query.filter(Sample.borehole_id == b_uuid)
    if sample_type:
        query = query.filter(Sample.sample_type == sample_type.upper())
    if status:
        query = query.filter(Sample.status == status.upper())
    if search:
        s = f"%{search}%"
        query = query.filter(db.or_(Sample.sample_code.ilike(s), Sample.sample_type.ilike(s)))

    total = query.count()
    samples = query.order_by(Sample.collected_date.desc().nulls_last(), Sample.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    return success_response(
        data=[s.to_dict() for s in samples],
        pagination={
            'page': page,
            'limit': limit,
            'total': total,
            'pages': (total + limit - 1) // limit if limit > 0 else 1
        }
    )

@samples_bp.route('/samples/<id>', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_sample(id):
    s_id = safe_uuid(id)
    if not s_id:
        return error_response("Sample not found", 404)
    sample = Sample.query.filter_by(id=s_id, deleted_at=None).first()
    if not sample:
        return error_response("Sample not found", 404)
    denied = ensure_company_access(sample.project.company_id if sample.project else None)
    if denied:
        return denied
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and sample.project_id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)
    return success_response(sample.to_dict())

@samples_bp.route('/samples', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def create_sample():
    data = request.get_json() or {}
    sample_code = data.get('sample_code') or data.get('sample_id')
    project_id = safe_uuid(data.get('project_id'))
    borehole_id = safe_uuid(data.get('borehole_id'))
    sample_type = (data.get('sample_type') or data.get('type') or 'SPT').upper()

    if not project_id and borehole_id:
        bh = safe_get(Borehole, borehole_id)
        if bh and bh.project_id:
            project_id = bh.project_id

    if not borehole_id and project_id:
        bh = Borehole.query.filter_by(project_id=project_id, deleted_at=None).first()
        if bh:
            borehole_id = bh.id

    if not project_id or not borehole_id:
        return error_response("Valid Project ID and Borehole ID are required", 422)

    proj = Project.query.filter_by(id=project_id, deleted_at=None).first()
    if not proj:
        return error_response("Project not found", 404)
    denied = ensure_company_access(proj.company_id)
    if denied:
        return denied

    bh = Borehole.query.filter_by(id=borehole_id, deleted_at=None).first()
    if not bh:
        return error_response("Borehole not found", 404)
    if str(bh.project_id) != str(project_id):
        return error_response("Borehole does not belong to the specified project", 422)

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if project_id not in assigned_ids:
            return error_response("Access forbidden: Project is not assigned to you", 403)

    # Auto-generate unique sample code if not provided
    if not sample_code:
        bh = safe_get(Borehole, borehole_id)
        bh_prefix = bh.borehole_no if bh else 'BH'
        d_from = str(data.get('depth_from') or '0').replace('.', '_')
        sample_code = f"{bh_prefix}-{sample_type}-{d_from}-{uuid.uuid4().hex[:4].upper()}"
    else:
        # If exists, append unique suffix to avoid 409 conflict
        existing = Sample.query.filter(Sample.sample_code.ilike(sample_code.strip())).first()
        if existing:
            sample_code = f"{sample_code.strip()}-{uuid.uuid4().hex[:4].upper()}"

    collected_date = None
    if data.get('collected_date'):
        try:
            collected_date = datetime.strptime(str(data.get('collected_date'))[:10], '%Y-%m-%d').date()
        except ValueError:
            collected_date = datetime.now(timezone.utc).date()
    else:
        collected_date = datetime.now(timezone.utc).date()

    collected_by_id = None
    if data.get('collected_by'):
        parsed_cb = safe_uuid(data.get('collected_by'))
        if parsed_cb:
            cb_user = User.query.filter_by(id=parsed_cb, deleted_at=None, company_id=proj.company_id).first()
            if cb_user:
                collected_by_id = cb_user.id
        else:
            user = User.query.filter(
                User.company_id == proj.company_id,
                User.deleted_at.is_(None),
                User.full_name.ilike(str(data.get('collected_by')).strip())
            ).first()
            if user:
                collected_by_id = user.id

    sample = Sample(
        sample_code=sample_code.strip(),
        project_id=project_id,
        borehole_id=borehole_id,
        sample_type=sample_type,
        depth_from=data.get('depth_from') if data.get('depth_from') not in (None, '') else None,
        depth_to=data.get('depth_to') if data.get('depth_to') not in (None, '') else None,
        collected_date=collected_date,
        collected_by=collected_by_id,
        status=data.get('status', 'COLLECTED').upper(),
        remarks=data.get('remarks') or '',
        n1=str(data.get('n1')) if data.get('n1') not in (None, '') else '-',
        n2=str(data.get('n2')) if data.get('n2') not in (None, '') else '-',
        n3=str(data.get('n3')) if data.get('n3') not in (None, '') else '-',
        n_value=str(data.get('n_value') or data.get('n')) if (data.get('n_value') or data.get('n')) not in (None, '') else '-',
        tcr=str(data.get('tcr')) if data.get('tcr') not in (None, '') else '-',
        scr=str(data.get('scr')) if data.get('scr') not in (None, '') else '-',
        rqd=str(data.get('rqd')) if data.get('rqd') not in (None, '') else '-',
        soil_description=data.get('soil_description') or data.get('description') or ''
    )
    db.session.add(sample)
    db.session.flush()

    # Create UDS details if passed
    if data.get('uds') and sample_type == 'UDS':
        uds_data = data['uds']
        uds_record = UDSSample(
            sample_id=sample.id,
            length_mm=uds_data.get('length_mm'),
            diameter_mm=uds_data.get('diameter_mm', 100),
            recovery_percent=uds_data.get('recovery_percent'),
            sample_condition=uds_data.get('sample_condition', 'Good'),
            remarks=uds_data.get('remarks')
        )
        db.session.add(uds_record)

    # Create Rock Core details if passed
    if data.get('rock_core') and (sample_type == 'CORE' or sample_type == 'RC'):
        rc_data = data['rock_core']
        rc_record = RockCoreSample(
            sample_id=sample.id,
            core_length=rc_data.get('core_length'),
            recovery_percent=rc_data.get('recovery_percent'),
            rqd_percent=rc_data.get('rqd_percent'),
            rock_type=rc_data.get('rock_type'),
            weathering=rc_data.get('weathering'),
            fracture_description=rc_data.get('fracture_description'),
            remarks=rc_data.get('remarks')
        )
        db.session.add(rc_record)

    # Recalculate and update borehole drilling progress based on last entry
    bh = Borehole.query.get(borehole_id)
    if bh:
        bh.recalculate_actual_depth()

    db.session.commit()

    log_audit(action='CREATE', entity_type='Sample', entity_id=str(sample.id), project_id=str(project_id), new_values=sample.to_dict())

    return success_response(sample.to_dict(), message="Sample saved to database successfully", status_code=201)

@samples_bp.route('/samples/<id>', methods=['PUT', 'PATCH'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_sample(id):
    sample = safe_get(Sample, id)
    if not sample:
        return error_response("Sample not found", 404)
    denied = ensure_company_access(sample.project.company_id if sample.project else None)
    if denied:
        return denied

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if sample.project_id not in assigned_ids:
            return error_response("Access forbidden: Project is not assigned to you", 403)

    data = request.get_json() or {}
    old_values = sample.to_dict()
    old_bh_id = sample.borehole_id

    if 'sample_code' in data or 'sample_id' in data:
        new_code = (data.get('sample_code') or data.get('sample_id') or '').strip()
        if new_code and new_code.lower() != (sample.sample_code or '').lower():
            dup = Sample.query.filter(Sample.sample_code.ilike(new_code), Sample.id != sample.id).first()
            if dup:
                return error_response(f"Sample code '{new_code}' already exists", 409)
            sample.sample_code = new_code

    if 'sample_type' in data or 'type' in data:
        new_type = data.get('sample_type') or data.get('type')
        if new_type:
            sample.sample_type = new_type.strip()

    if 'borehole_id' in data and data['borehole_id']:
        parsed_b_id = safe_uuid(data['borehole_id'])
        if parsed_b_id:
            sample.borehole_id = parsed_b_id
            bh = safe_get(Borehole, parsed_b_id)
            if bh and bh.project_id:
                sample.project_id = bh.project_id

    if 'project_id' in data and data['project_id']:
        parsed_p_id = safe_uuid(data['project_id'])
        if parsed_p_id:
            sample.project_id = parsed_p_id

    if 'depth_from' in data:
        sample.depth_from = data['depth_from'] if data['depth_from'] not in (None, '') else None

    if 'depth_to' in data:
        sample.depth_to = data['depth_to'] if data['depth_to'] not in (None, '') else None

    if 'n1' in data:
        sample.n1 = str(data['n1'])
    if 'n2' in data:
        sample.n2 = str(data['n2'])
    if 'n3' in data:
        sample.n3 = str(data['n3'])
    if 'n_value' in data or 'n' in data:
        sample.n_value = str(data.get('n_value') or data.get('n'))
    if 'tcr' in data:
        sample.tcr = str(data['tcr'])
    if 'scr' in data:
        sample.scr = str(data['scr'])
    if 'rqd' in data:
        sample.rqd = str(data['rqd'])
    if 'soil_description' in data or 'description' in data:
        sample.soil_description = data.get('soil_description') or data.get('description') or ''

    if 'remarks' in data:
        sample.remarks = data['remarks']

    # Recalculate and update borehole drilling progress based on last entry
    db.session.flush()
    if sample.borehole_id:
        bh = safe_get(Borehole, sample.borehole_id)
        if bh:
            bh.recalculate_actual_depth()
    if old_bh_id and str(old_bh_id) != str(sample.borehole_id):
        old_bh = safe_get(Borehole, old_bh_id)
        if old_bh:
            old_bh.recalculate_actual_depth()

    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to update sample: {str(e)}", 500)

    log_audit(action='UPDATE', entity_type='Sample', entity_id=str(sample.id), project_id=str(sample.project_id), old_values=old_values, new_values=sample.to_dict())

    return success_response(sample.to_dict(), message="Sample updated successfully")

@samples_bp.route('/samples/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def delete_sample(id):
    s_id = safe_uuid(id)
    if not s_id:
        return error_response("Sample not found", 404)

    sample = Sample.query.filter_by(id=s_id, deleted_at=None).first()
    if not sample:
        return error_response("Sample not found", 404)
    denied = ensure_company_access(sample.project.company_id if sample.project else None)
    if denied:
        return denied

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if sample.project_id not in assigned_ids:
            return error_response("Access forbidden: Project is not assigned to you", 403)

    try:
        sample_id = str(sample.id)
        bh_id = sample.borehole_id
        project_id = str(sample.project_id) if sample.project_id else None

        # Soft delete sample to avoid FK constraint crashes in lab tests / photos
        sample.deleted_at = datetime.now(timezone.utc)
        db.session.flush()

        # Recalculate drilling progress from remaining last entry
        if bh_id:
            bh = safe_get(Borehole, bh_id)
            if bh:
                bh.recalculate_actual_depth()

        db.session.commit()
        log_audit(action='DELETE', entity_type='Sample', entity_id=sample_id, project_id=project_id)
        return success_response({'id': sample_id}, message="Sample deleted successfully")
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to delete sample: {str(e)}", 500)

@samples_bp.route('/samples/<id>/restore', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def restore_sample(id):
    s_id = safe_uuid(id)
    if not s_id:
        return error_response("Sample not found", 404)

    sample = Sample.query.filter_by(id=s_id).first()
    if not sample:
        return error_response("Sample not found", 404)
    denied = ensure_company_access(sample.project.company_id if sample.project else None)
    if denied:
        return denied
    if not sample.deleted_at:
        return error_response("Sample is not deleted", 400)

    sample.deleted_at = None
    if sample.borehole_id:
        bh = safe_get(Borehole, sample.borehole_id)
        if bh:
            bh.recalculate_actual_depth()

    db.session.commit()
    log_audit(action='RESTORE', entity_type='Sample', entity_id=str(sample.id), project_id=str(sample.project_id))
    return success_response(sample.to_dict(), message="Sample restored successfully")
