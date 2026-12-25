import uuid
from flask import Blueprint, request, g
from datetime import datetime, timezone
from ..extensions import db
from ..models.stratification import SoilRockStratification
from ..models.borehole import Borehole
from ..utils.response import success_response, error_response
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.auth import roles_required, is_site_manager_only, get_assigned_project_ids, ensure_company_access

stratifications_bp = Blueprint('stratifications', __name__)


def _check_borehole_access(borehole):
    denied = ensure_company_access(borehole.project.company_id if borehole.project else None)
    if denied:
        return denied
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and borehole.project_id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)
    return None

@stratifications_bp.route('/boreholes/<id>/stratifications', methods=['GET', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def handle_borehole_stratifications(id):
    borehole = safe_get(Borehole, id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _check_borehole_access(borehole)
    if denied:
        return denied

    if request.method == 'GET':
        records = SoilRockStratification.query.filter_by(borehole_id=borehole.id).order_by(SoilRockStratification.from_depth.asc()).all()
        return success_response([r.to_dict() for r in records])

    data = request.get_json() or {}
    record = SoilRockStratification(
        project_id=borehole.project_id,
        borehole_id=id,
        from_depth=float(data.get('from_depth', 0)),
        to_depth=float(data.get('to_depth', 0)),
        stratum_title=data.get('stratum_title') or data.get('title') or '',
        description=data.get('description') or '',
        remarks=data.get('remarks') or ''
    )
    db.session.add(record)
    db.session.commit()
    log_audit(action='CREATE', entity_type='SoilRockStratification', entity_id=str(record.id), project_id=str(borehole.project_id))
    return success_response(record.to_dict(), message="Soil & rock stratum saved successfully", status_code=201)

@stratifications_bp.route('/boreholes/<id>/stratifications/bulk', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def bulk_create_stratifications(id):
    borehole = safe_get(Borehole, id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _check_borehole_access(borehole)
    if denied:
        return denied

    req_data = request.get_json() or {}
    items = req_data if isinstance(req_data, list) else req_data.get('layers', [])
    created = []
    for item in items:
        rec = SoilRockStratification(
            project_id=borehole.project_id,
            borehole_id=borehole.id,
            from_depth=float(item.get('from_depth', 0)),
            to_depth=float(item.get('to_depth', 0)),
            stratum_title=item.get('stratum_title') or item.get('title') or '',
            description=item.get('description') or '',
            remarks=item.get('remarks') or ''
        )
        db.session.add(rec)
        created.append(rec)
    db.session.commit()
    return success_response([r.to_dict() for r in created], message=f"{len(created)} strata layers saved successfully", status_code=201)

@stratifications_bp.route('/boreholes/<id>/stratifications/<strat_id>', methods=['PUT', 'DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def update_or_delete_stratification(id, strat_id):
    b_id = safe_uuid(id)
    s_id = safe_uuid(strat_id)
    if not b_id or not s_id:
        return error_response("Strata record not found", 404)

    record = SoilRockStratification.query.filter_by(id=s_id, borehole_id=b_id).first()
    if not record:
        return error_response("Strata record not found", 404)
    borehole = safe_get(Borehole, b_id)
    if borehole:
        denied = _check_borehole_access(borehole)
        if denied:
            return denied

    if request.method == 'DELETE':
        db.session.delete(record)
        db.session.commit()
        return success_response({'id': str(strat_id)}, message="Strata record deleted successfully")

    data = request.get_json() or {}
    if 'from_depth' in data:
        record.from_depth = float(data['from_depth'])
    if 'to_depth' in data:
        record.to_depth = float(data['to_depth'])
    if 'stratum_title' in data:
        record.stratum_title = data['stratum_title']
    if 'description' in data:
        record.description = data['description']
    if 'remarks' in data:
        record.remarks = data['remarks']

    record.updated_at = datetime.now(timezone.utc)
    db.session.commit()
    return success_response(record.to_dict(), message="Strata record updated successfully")

@stratifications_bp.route('/boreholes/<id>/stratifications/clear', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def clear_all_stratifications(id):
    borehole = safe_get(Borehole, id)
    if not borehole:
        return error_response("Borehole not found", 404)
    denied = _check_borehole_access(borehole)
    if denied:
        return denied

    SoilRockStratification.query.filter_by(borehole_id=borehole.id).delete()
    db.session.commit()
    return success_response({'cleared': True}, message="All strata cleared successfully")
