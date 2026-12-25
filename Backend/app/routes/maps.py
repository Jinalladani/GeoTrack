from flask import Blueprint, request, g
from ..models.borehole import Borehole, resolve_borehole_status
from ..models.project import Project
from ..utils.response import success_response, error_response
from ..utils.auth import roles_required, is_site_manager_only, get_assigned_project_ids, get_current_company_id
from ..utils.db import safe_uuid

maps_bp = Blueprint('maps', __name__)


@maps_bp.route('/maps/boreholes', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_map_boreholes():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    project_id = request.args.get('project_id')
    status = request.args.get('status')

    query = Borehole.query.join(Project, Borehole.project_id == Project.id).filter(
        Borehole.deleted_at == None,
        Project.company_id == company_id,
    )

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if not assigned_ids:
            return success_response([])
        query = query.filter(Borehole.project_id.in_(assigned_ids))

    if project_id and project_id != 'ALL':
        p_uuid = safe_uuid(project_id)
        if p_uuid:
            query = query.filter(Borehole.project_id == p_uuid)

    boreholes = query.order_by(Borehole.chainage_value.asc().nulls_last()).all()
    if status:
        target_status = status.strip().upper().replace(' ', '_')
        boreholes = [
            b for b in boreholes
            if resolve_borehole_status(b.start_date, b.end_date, b.status) == target_status
        ]

    markers = []
    for b in boreholes:
        planned = float(b.planned_depth or 0.0)
        actual = float(b.actual_depth or 0.0)
        markers.append({
            'id': str(b.id),
            'borehole_no': b.borehole_no,
            'name': b.borehole_no,
            'chainage': b.chainage_text or (f"Ch {b.chainage_value}" if b.chainage_value else "-"),
            'chainage_value': float(b.chainage_value) if b.chainage_value is not None else None,
            'latitude': float(b.latitude) if b.latitude is not None else None,
            'longitude': float(b.longitude) if b.longitude is not None else None,
            'status': resolve_borehole_status(b.start_date, b.end_date, b.status),
            'planned_depth': planned,
            'actual_depth': actual,
            'progress_percent': round((actual / planned * 100), 1) if planned > 0 else 0.0
        })

    return success_response(markers)
