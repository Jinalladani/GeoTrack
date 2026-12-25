import uuid
from flask import Blueprint, request, g
from datetime import datetime, timezone
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
from ..extensions import db
from ..models.project import Project, ProjectUser
from ..models.client import Client
from ..models.photo import Document
from ..utils.response import success_response, error_response
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.storage import save_base64_file
from ..utils.auth import roles_required, admin_required, is_site_manager_only, get_assigned_project_ids, get_current_company_id, ensure_company_access
from ..models.user import User, Role
from ..utils.validator import validate_schema, ProjectCreateSchema

projects_bp = Blueprint('projects', __name__)

_parse_uuid = safe_uuid

def _resolve_client_id(val, company_id=None):
    if not val:
        return None
    parsed = _parse_uuid(val)
    if parsed:
        c = Client.query.filter_by(id=parsed, deleted_at=None).first()
        if c and (not company_id or str(c.company_id) == str(company_id)):
            return c.id
        return None
    # Fallback lookup by client name if name was passed instead of ID
    q = Client.query.filter(Client.deleted_at.is_(None), Client.name.ilike(str(val).strip()))
    if company_id:
        q = q.filter(Client.company_id == company_id)
    client = q.first()
    if client:
        return client.id
    return None

def _resolve_company_user_id(val, company_id):
    parsed = _parse_uuid(val)
    if not parsed or not company_id:
        return None
    user = User.query.filter_by(id=parsed, deleted_at=None, company_id=company_id).first()
    return user.id if user else None


def _sync_project_site_managers(project, site_manager_ids):
    """Synchronize assigned SITE_MANAGER users for a project in project_users."""
    if site_manager_ids is None:
        return
    clean_ids = []
    seen = set()
    for raw_id in site_manager_ids:
        u_uuid = safe_uuid(raw_id)
        if u_uuid and u_uuid not in seen:
            seen.add(u_uuid)
            clean_ids.append(u_uuid)

    # Deactivate existing project_user rows for site managers not in clean_ids
    existing_links = ProjectUser.query.filter_by(project_id=project.id).all()
    existing_by_user = {link.user_id: link for link in existing_links}

    for user_id, link in existing_by_user.items():
        if user_id in seen:
            link.is_active = True
            link.assigned_role = 'SITE_MANAGER'
        else:
            link.is_active = False

    for user_id in clean_ids:
        if user_id not in existing_by_user:
            user_obj = User.query.filter_by(id=user_id, deleted_at=None, company_id=project.company_id).first()
            if user_obj:
                db.session.add(ProjectUser(
                    project_id=project.id,
                    user_id=user_id,
                    assigned_role='SITE_MANAGER',
                    is_active=True
                ))


@projects_bp.route('/projects', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_projects():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    page = request.args.get('page', 1, type=int)
    limit = request.args.get('limit', 10, type=int)
    search = request.args.get('search', '', type=str).strip()
    status = request.args.get('status', '', type=str).strip()
    client_id = request.args.get('client_id', '', type=str).strip()
    location = request.args.get('location', '', type=str).strip()

    query = Project.query.filter_by(deleted_at=None, company_id=company_id)
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if not assigned_ids:
            return success_response(
                data=[],
                pagination={'page': page, 'limit': limit, 'total': 0, 'pages': 1}
            )
        query = query.filter(Project.id.in_(assigned_ids))

    if search:
        search_fmt = f"%{search}%"
        query = query.outerjoin(Client).filter(
            db.or_(
                Project.project_name.ilike(search_fmt),
                Project.project_code.ilike(search_fmt),
                Project.location.ilike(search_fmt),
                Client.name.ilike(search_fmt)
            )
        )

    if status:
        query = query.filter(Project.status == status)

    if client_id and client_id != 'ALL':
        c_uuid = safe_uuid(client_id)
        if c_uuid:
            query = query.filter(Project.client_id == c_uuid)

    if location:
        query = query.filter(Project.location.ilike(f"%{location}%"))

    total = query.count()
    projects = query.order_by(Project.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    pages = (total + limit - 1) // limit if limit > 0 else 1

    return success_response(
        data=[p.to_dict() for p in projects],
        pagination={
            'page': page,
            'limit': limit,
            'total': total,
            'pages': pages
        }
    )

@projects_bp.route('/projects/<id>', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_project_by_id(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)
    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and project.id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)
    return success_response(project.to_dict(detailed=True))

@projects_bp.route('/projects', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
@validate_schema(ProjectCreateSchema)
def create_project():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    data = request.get_json(force=True, silent=True) or {}
    project_code = data.get('project_code', '').strip()
    project_name = data.get('project_name', '').strip()
    loi_no = data.get('loi_no', '').strip() or None
    stretch = data.get('stretch', '').strip() or None
    client_id = data.get('client_id')
    status = data.get('status', 'NOT_STARTED').upper()
    location = data.get('location', '').strip()
    start_date_str = data.get('start_date')
    end_date_str = data.get('end_date')
    target_boreholes = data.get('target_boreholes')
    description = data.get('description', '').strip()
    project_manager_id = data.get('project_manager_id')

    if not project_code:
        return error_response("Project code is required", 422, errors={'project_code': 'Required'})
    if not project_name:
        return error_response("Project name is required", 422, errors={'project_name': 'Required'})

    # Check for duplicate code within company
    existing = Project.query.filter_by(company_id=company_id, project_code=project_code, deleted_at=None).first()
    if existing:
        return error_response(f"Project code '{project_code}' already exists", 409)

    # Valid status check
    valid_statuses = ['NOT_STARTED', 'ONGOING', 'ON_HOLD', 'COMPLETED', 'CANCELLED']
    if status not in valid_statuses:
        status = 'NOT_STARTED'

    start_date = datetime.strptime(start_date_str, '%Y-%m-%d').date() if start_date_str else None
    end_date = datetime.strptime(end_date_str, '%Y-%m-%d').date() if end_date_str else None

    if start_date and end_date and end_date < start_date:
        return error_response("End date cannot be earlier than start date", 422)

    project = Project(
        company_id=company_id,
        project_code=project_code,
        project_name=project_name,
        loi_no=loi_no,
        stretch=stretch,
        client_id=_resolve_client_id(client_id, company_id=company_id),
        status=status,
        location=location,
        start_date=start_date,
        end_date=end_date,
        target_boreholes=int(target_boreholes) if target_boreholes is not None and str(target_boreholes).isdigit() else None,
        description=description,
        project_manager_id=_resolve_company_user_id(project_manager_id, company_id)
    )

    try:
        db.session.add(project)
        db.session.flush()

        # Handle multiple uploaded documents (BOQ document, Client request document, LOI document, etc.)
        documents_data = data.get('documents', [])
        if isinstance(documents_data, list):
            for doc_item in documents_data:
                if isinstance(doc_item, dict) and (doc_item.get('file_name') or doc_item.get('name')):
                    raw_doc_url = doc_item.get('file_url') or doc_item.get('url') or ''
                    file_name = doc_item.get('file_name') or doc_item.get('name') or 'document.pdf'
                    try:
                        saved_doc_url = save_base64_file(raw_doc_url, subfolder='documents', original_name=file_name, company_id=company_id)
                    except ValueError as ve:
                        db.session.rollback()
                        return error_response(str(ve), 422)
                    doc = Document(
                        project_id=project.id,
                        document_type=doc_item.get('document_type') or doc_item.get('type') or 'BOQ Document',
                        file_name=file_name,
                        file_url=saved_doc_url,
                        uploaded_by=_parse_uuid(doc_item.get('uploaded_by'))
                    )
                    db.session.add(doc)

        # Assign Site Managers (many-to-many)
        if 'site_manager_ids' in data and isinstance(data['site_manager_ids'], list):
            _sync_project_site_managers(project, data['site_manager_ids'])

        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error_response(f"Project code '{project_code}' already exists.", 409)
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to create project: {str(e)}", 500)

    log_audit(action='CREATE', entity_type='Project', entity_id=str(project.id), project_id=str(project.id), new_values=project.to_dict())

    return success_response(project.to_dict(), message="Project created successfully", status_code=201)

@projects_bp.route('/projects/<id>', methods=['PUT', 'PATCH'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def update_project(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)

    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied

    data = request.get_json() or {}
    old_values = project.to_dict()

    if 'project_code' in data:
        new_code = str(data['project_code'] or '').strip()
        if not new_code:
            return error_response("Project code cannot be empty", 422)
        if new_code.lower() != (project.project_code or '').lower():
            dup = Project.query.filter(
                Project.id != project.id,
                Project.company_id == project.company_id,
                Project.deleted_at == None,
                func.lower(Project.project_code) == new_code.lower()
            ).first()
            if dup:
                return error_response(f"Project code '{new_code}' already exists", 409)
        project.project_code = new_code

    if 'project_name' in data and data['project_name'] is not None:
        project.project_name = str(data['project_name']).strip()
    if 'loi_no' in data:
        project.loi_no = str(data['loi_no']).strip() if data['loi_no'] else None
    if 'stretch' in data:
        project.stretch = str(data['stretch']).strip() if data['stretch'] else None
    if 'client_id' in data:
        project.client_id = _resolve_client_id(data['client_id'], company_id=project.company_id)
    if 'status' in data and data['status']:
        st = str(data['status']).upper()
        if st in ['NOT_STARTED', 'ONGOING', 'ON_HOLD', 'COMPLETED', 'CANCELLED']:
            project.status = st
    if 'location' in data and data['location'] is not None:
        project.location = str(data['location']).strip()
    if 'start_date' in data:
        s_val = data['start_date']
        project.start_date = datetime.strptime(str(s_val)[:10], '%Y-%m-%d').date() if s_val else None
    if 'end_date' in data:
        e_val = data['end_date']
        project.end_date = datetime.strptime(str(e_val)[:10], '%Y-%m-%d').date() if e_val else None
    if project.start_date and project.end_date and project.end_date < project.start_date:
        return error_response("End date cannot be earlier than start date", 422)
    if 'target_boreholes' in data:
        project.target_boreholes = int(data['target_boreholes']) if data['target_boreholes'] is not None else None
    if 'description' in data:
        project.description = str(data['description'] or '').strip()
    if 'project_manager_id' in data:
        project.project_manager_id = _resolve_company_user_id(data['project_manager_id'], project.company_id)

    # Handle any new documents appended in update
    documents_data = data.get('documents', [])
    if isinstance(documents_data, list) and len(documents_data) > 0:
        for doc_item in documents_data:
            if isinstance(doc_item, dict) and (doc_item.get('file_name') or doc_item.get('name')):
                raw_doc_url = doc_item.get('file_url') or doc_item.get('url') or ''
                file_name = doc_item.get('file_name') or doc_item.get('name') or 'document.pdf'
                try:
                    saved_doc_url = save_base64_file(raw_doc_url, subfolder='documents', original_name=file_name, company_id=project.company_id)
                except ValueError as ve:
                    db.session.rollback()
                    return error_response(str(ve), 422)
                doc = Document(
                    project_id=project.id,
                    document_type=doc_item.get('document_type') or doc_item.get('type') or 'BOQ Document',
                    file_name=file_name,
                    file_url=saved_doc_url,
                    uploaded_by=_parse_uuid(doc_item.get('uploaded_by'))
                )
                db.session.add(doc)

    project.updated_at = datetime.now(timezone.utc)
    try:
        # Assign Site Managers (many-to-many)
        if 'site_manager_ids' in data and isinstance(data['site_manager_ids'], list):
            _sync_project_site_managers(project, data['site_manager_ids'])

        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error_response("Project update conflict", 409)
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to update project: {str(e)}", 500)

    log_audit(action='UPDATE', entity_type='Project', entity_id=str(project.id), project_id=str(project.id), old_values=old_values, new_values=project.to_dict())

    return success_response(project.to_dict(), message="Project updated successfully")

# --- PROJECT DOCUMENTS ENDPOINTS ---
@projects_bp.route('/projects/<id>/documents', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_project_documents(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)
    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and p_uuid not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)
    docs = Document.query.filter_by(project_id=p_uuid).order_by(Document.created_at.desc()).all()
    return success_response([d.to_dict() for d in docs])

@projects_bp.route('/projects/<id>/documents', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def add_project_document(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)

    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied

    data = request.get_json() or {}
    raw_doc_url = data.get('file_url') or data.get('url') or ''
    file_name = data.get('file_name') or data.get('name') or 'document.pdf'
    try:
        saved_doc_url = save_base64_file(raw_doc_url, subfolder='documents', original_name=file_name, company_id=project.company_id)
    except ValueError as ve:
        return error_response(str(ve), 422)

    current_user = getattr(g, 'current_user', None)
    doc = Document(
        project_id=project.id,
        document_type=data.get('document_type') or data.get('type') or 'BOQ Document',
        file_name=file_name,
        file_url=saved_doc_url,
        uploaded_by=_parse_uuid(data.get('uploaded_by')) or (current_user.id if current_user else None)
    )
    db.session.add(doc)
    db.session.commit()
    log_audit(action='UPLOAD_DOCUMENT', entity_type='Document', entity_id=str(doc.id), project_id=str(project.id))
    return success_response(doc.to_dict(), message="Document uploaded successfully", status_code=201)

@projects_bp.route('/projects/<id>/documents/<doc_id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def delete_project_document(id, doc_id):
    p_uuid = safe_uuid(id)
    d_uuid = safe_uuid(doc_id)
    if not p_uuid or not d_uuid:
        return error_response("Document not found", 404)

    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Document not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied

    doc = Document.query.filter_by(id=d_uuid, project_id=p_uuid).first()
    if not doc:
        return error_response("Document not found", 404)
    db.session.delete(doc)
    db.session.commit()
    return success_response({'id': str(doc_id)}, message="Document deleted successfully")

@projects_bp.route('/projects/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER')
def delete_project(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)

    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied

    now = datetime.now(timezone.utc)
    project.deleted_at = now

    # Cascade soft-delete to child boreholes, samples and user assignments
    from ..models.borehole import Borehole
    from ..models.sample import Sample
    Borehole.query.filter_by(project_id=project.id, deleted_at=None).update({'deleted_at': now})
    Sample.query.filter_by(project_id=project.id, deleted_at=None).update({'deleted_at': now})
    ProjectUser.query.filter_by(project_id=project.id).update({'is_active': False})

    db.session.commit()

    log_audit(action='DELETE', entity_type='Project', entity_id=str(project.id), project_id=str(project.id))

    return success_response({'id': str(project.id)}, message="Project deleted successfully")

@projects_bp.route('/projects/<id>/restore', methods=['POST'])
@roles_required('ADMIN', 'MANAGER')
def restore_project(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)

    project = Project.query.filter_by(id=p_uuid).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied
    if not project.deleted_at:
        return error_response("Project is not deleted", 400)

    project.deleted_at = None

    # Cascade restore to child boreholes and samples
    from ..models.borehole import Borehole
    from ..models.sample import Sample
    Borehole.query.filter_by(project_id=project.id).update({'deleted_at': None})
    Sample.query.filter_by(project_id=project.id).update({'deleted_at': None})
    ProjectUser.query.filter_by(project_id=project.id).update({'is_active': True})

    db.session.commit()
    log_audit(action='RESTORE', entity_type='Project', entity_id=str(project.id), project_id=str(project.id))
    return success_response(project.to_dict(), message="Project restored successfully")

@projects_bp.route('/projects/<id>/dashboard', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_project_dashboard(id):
    p_uuid = safe_uuid(id)
    if not p_uuid:
        return error_response("Project not found", 404)

    project = Project.query.filter_by(id=p_uuid, deleted_at=None).first()
    if not project:
        return error_response("Project not found", 404)
    denied = ensure_company_access(project.company_id)
    if denied:
        return denied

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and project.id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)

    # Aggregations
    from ..models.borehole import resolve_borehole_status
    active_bhs = project.boreholes.filter_by(deleted_at=None).all()
    total_bh = len(active_bhs)
    resolved_statuses = [resolve_borehole_status(b.start_date, b.end_date, b.status) for b in active_bhs]
    completed_bh = sum(1 for st in resolved_statuses if st == 'COMPLETED')
    in_progress_bh = sum(1 for st in resolved_statuses if st == 'IN_PROGRESS')
    not_started_bh = sum(1 for st in resolved_statuses if st == 'NOT_STARTED')

    total_planned = sum([float(b.planned_depth or 0) for b in active_bhs])
    total_actual = sum([float(b.actual_depth or 0) for b in active_bhs])
    progress_pct = round((total_actual / total_planned * 100), 1) if total_planned > 0 else 0

    recent_samples = [s.to_dict() for s in project.samples.order_by(db.desc('created_at')).limit(5).all()]

    return success_response({
        'project': project.to_dict(),
        'borehole_counts': {
            'total': total_bh,
            'completed': completed_bh,
            'in_progress': in_progress_bh,
            'not_started': not_started_bh
        },
        'drilling_progress': {
            'planned_depth': round(total_planned, 2),
            'actual_depth': round(total_actual, 2),
            'progress_percent': progress_pct
        },
        'samples_count': project.samples.count(),
        'photos_count': project.photos.count(),
        'recent_samples': recent_samples
    })

