from flask import Blueprint, request, g
from sqlalchemy import func
from ..extensions import db
from ..models.project import Project
from ..models.borehole import Borehole
from ..models.sample import Sample
from ..utils.response import success_response
from ..utils.auth import roles_required, is_site_manager_only, get_assigned_project_ids, get_current_company_id
from ..utils.db import safe_uuid

dashboard_bp = Blueprint('dashboard', __name__)

@dashboard_bp.route('/dashboard', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_dashboard_summary():
    company_id = get_current_company_id()
    if not company_id:
        return success_response({})
    project_id = request.args.get('project_id')
    if project_id in ('ALL', 'all', '', 'null', 'undefined'):
        project_id = None

    current_user = getattr(g, 'current_user', None)
    scoped_project_ids = None
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if project_id:
            p_uuid = safe_uuid(project_id)
            scoped_project_ids = [p_uuid] if (p_uuid and p_uuid in assigned_ids) else []
        else:
            scoped_project_ids = assigned_ids

    # Projects (strictly company-scoped)
    if scoped_project_ids is not None:
        total_projects = Project.query.filter(Project.deleted_at == None, Project.company_id == company_id, Project.id.in_(scoped_project_ids)).count() if scoped_project_ids else 0
        active_projects = Project.query.filter(Project.deleted_at == None, Project.company_id == company_id, Project.status == 'ONGOING', Project.id.in_(scoped_project_ids)).count() if scoped_project_ids else 0
    elif project_id:
        total_projects = Project.query.filter_by(id=project_id, company_id=company_id, deleted_at=None).count()
        active_projects = Project.query.filter_by(id=project_id, company_id=company_id, deleted_at=None, status='ONGOING').count()
    else:
        total_projects = Project.query.filter_by(deleted_at=None, company_id=company_id).count()
        active_projects = Project.query.filter_by(deleted_at=None, company_id=company_id, status='ONGOING').count()

    # Boreholes
    bh_query = Borehole.query.join(Project, Borehole.project_id == Project.id).filter(Borehole.deleted_at == None, Project.company_id == company_id)
    if scoped_project_ids is not None:
        bh_query = bh_query.filter(Borehole.project_id.in_(scoped_project_ids)) if scoped_project_ids else bh_query.filter(False)
    elif project_id:
        bh_query = bh_query.filter(Borehole.project_id == project_id)

    from ..models.borehole import resolve_borehole_status
    bh_list = bh_query.all()
    total_bh = len(bh_list)
    resolved_statuses = [resolve_borehole_status(b.start_date, b.end_date, b.status) for b in bh_list]
    completed_bh = sum(1 for st in resolved_statuses if st in ('COMPLETED', 'COMPLETE'))
    in_progress_bh = sum(1 for st in resolved_statuses if st in ('IN_PROGRESS', 'DRILLING'))
    not_started_bh = sum(1 for st in resolved_statuses if st in ('NOT_STARTED', 'PLANNED'))
    delayed_bh = sum(1 for st in resolved_statuses if st == 'DELAYED')
    hold_bh = sum(1 for st in resolved_statuses if st in ('HOLD', 'ON_HOLD'))
    pending_bh = max(0, total_bh - completed_bh - in_progress_bh)

    # Drilling depths
    planned_sum = db.session.query(func.coalesce(func.sum(Borehole.planned_depth), 0)).join(Project, Borehole.project_id == Project.id).filter(Borehole.deleted_at == None, Project.company_id == company_id)
    actual_sum = db.session.query(func.coalesce(func.sum(Borehole.actual_depth), 0)).join(Project, Borehole.project_id == Project.id).filter(Borehole.deleted_at == None, Project.company_id == company_id)
    if scoped_project_ids is not None:
        if scoped_project_ids:
            planned_sum = planned_sum.filter(Borehole.project_id.in_(scoped_project_ids))
            actual_sum = actual_sum.filter(Borehole.project_id.in_(scoped_project_ids))
        else:
            planned_sum = planned_sum.filter(False)
            actual_sum = actual_sum.filter(False)
    elif project_id:
        planned_sum = planned_sum.filter(Borehole.project_id == project_id)
        actual_sum = actual_sum.filter(Borehole.project_id == project_id)

    planned_depth = float(planned_sum.scalar() or 0.0)
    actual_depth = float(actual_sum.scalar() or 0.0)
    progress_percent = round((actual_depth / planned_depth * 100), 1) if planned_depth > 0 else 0.0

    # Samples
    samp_query = Sample.query.join(Project, Sample.project_id == Project.id).filter(Sample.deleted_at == None, Project.company_id == company_id)
    if scoped_project_ids is not None:
        samp_query = samp_query.filter(Sample.project_id.in_(scoped_project_ids)) if scoped_project_ids else samp_query.filter(False)
    elif project_id:
        samp_query = samp_query.filter(Sample.project_id == project_id)
    total_samples = samp_query.count()
    spt_samples = samp_query.filter(Sample.sample_type == 'SPT').count()
    uds_samples = samp_query.filter(Sample.sample_type == 'UDS').count()
    rock_core_samples = samp_query.filter(Sample.sample_type == 'ROCK_CORE').count()

    recent_samples = [s.to_dict() for s in samp_query.order_by(Sample.created_at.desc()).limit(5).all()]

    return success_response({
        'projects': {
            'total': total_projects,
            'active': active_projects
        },
        'boreholes': {
            'total': total_bh,
            'completed': completed_bh,
            'in_progress': in_progress_bh,
            'pending': pending_bh,
            'not_started': not_started_bh,
            'delayed': delayed_bh,
            'hold': hold_bh
        },
        'drilling': {
            'planned_depth': round(planned_depth, 2),
            'actual_depth': round(actual_depth, 2),
            'progress_percent': progress_percent
        },
        'samples': {
            'total': total_samples,
            'spt': spt_samples,
            'uds': uds_samples,
            'rock_core': rock_core_samples
        },
        'recent_samples': recent_samples
    })
