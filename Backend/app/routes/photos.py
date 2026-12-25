from flask import Blueprint, request, g
from datetime import datetime, timezone
from ..extensions import db
from ..models.photo import Photo, Document
from ..models.borehole import Borehole
from ..models.project import Project
from ..utils.response import success_response, error_response
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.auth import roles_required, is_site_manager_only, get_assigned_project_ids, get_current_company_id, ensure_company_access
from ..utils.storage import save_base64_file, delete_stored_file

photos_bp = Blueprint('photos', __name__)
documents_bp = Blueprint('documents', __name__)

# --- PHOTOS ---
@photos_bp.route('/photos', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_photos():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    project_id = request.args.get('project_id')
    borehole_id = request.args.get('borehole_id')
    category = request.args.get('category')

    query = Photo.query.join(Project, Photo.project_id == Project.id).filter(Project.company_id == company_id)

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if not assigned_ids:
            return success_response([])
        query = query.filter(Photo.project_id.in_(assigned_ids))

    if project_id and project_id != 'ALL':
        p_uuid = safe_uuid(project_id)
        if p_uuid:
            query = query.filter(Photo.project_id == p_uuid)
    if borehole_id and borehole_id != 'ALL':
        b_uuid = safe_uuid(borehole_id)
        if b_uuid:
            query = query.filter(Photo.borehole_id == b_uuid)
    if category and category != 'All':
        query = query.filter(Photo.category == category)

    photos = query.order_by(Photo.created_at.desc()).all()
    return success_response([p.to_dict() for p in photos])

@photos_bp.route('/photos', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def create_photo():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    data = request.get_json() or {}
    project_id = safe_uuid(data.get('project_id'))
    borehole_id = safe_uuid(data.get('borehole_id'))

    if not project_id and borehole_id:
        bh = safe_get(Borehole, borehole_id)
        if bh:
            project_id = bh.project_id
    if not project_id:
        first_proj = Project.query.filter_by(deleted_at=None, company_id=company_id).first()
        if first_proj:
            project_id = first_proj.id
    if not project_id:
        return error_response("Project ID is required", 422)

    proj = Project.query.filter_by(id=project_id, deleted_at=None).first()
    if not proj:
        return error_response("Project not found", 404)
    denied = ensure_company_access(proj.company_id)
    if denied:
        return denied

    if borehole_id:
        bh = Borehole.query.filter_by(id=borehole_id, deleted_at=None).first()
        if not bh or str(bh.project_id) != str(project_id):
            return error_response("Borehole does not belong to the specified project", 422)

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and project_id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)

    raw_file_url = data.get('file_url') or data.get('url') or ''
    file_name = data.get('file_name', 'site_photo.jpg')

    try:
        actual_file_url = save_base64_file(raw_file_url, subfolder='photos', original_name=file_name, company_id=proj.company_id)
        thumb_input = data.get('thumbnail_url')
        if thumb_input and thumb_input != raw_file_url:
            actual_thumb_url = save_base64_file(thumb_input, subfolder='photos', original_name=f"thumb_{file_name}", company_id=proj.company_id)
        else:
            actual_thumb_url = actual_file_url
    except ValueError as ve:
        return error_response(str(ve), 422)

    photo = Photo(
        project_id=project_id,
        borehole_id=borehole_id,
        sample_id=safe_uuid(data.get('sample_id')),
        category=data.get('category', 'Drilling'),
        file_name=file_name,
        file_url=actual_file_url,
        thumbnail_url=actual_thumb_url,
        captured_at=datetime.now(timezone.utc),
        uploaded_by=safe_uuid(data.get('uploaded_by')) or (current_user.id if current_user else None),
        latitude=data.get('latitude'),
        longitude=data.get('longitude'),
        depth=data.get('depth'),
        description=data.get('description', data.get('title'))
    )
    db.session.add(photo)
    db.session.commit()

    log_audit(action='UPLOAD_PHOTO', entity_type='Photo', entity_id=str(photo.id), project_id=str(project_id))
    return success_response(photo.to_dict(), message="Photo uploaded", status_code=201)

@photos_bp.route('/photos/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def delete_photo(id):
    photo = safe_get(Photo, id)
    if not photo:
        return error_response("Photo not found", 404)
    denied = ensure_company_access(photo.project.company_id if photo.project else None)
    if denied:
        return denied
    if photo.file_url:
        delete_stored_file(photo.file_url)
    if photo.thumbnail_url and photo.thumbnail_url != photo.file_url:
        delete_stored_file(photo.thumbnail_url)
    proj_id = str(photo.project_id) if photo.project_id else None
    db.session.delete(photo)
    db.session.commit()
    log_audit(action='DELETE', entity_type='Photo', entity_id=str(id), project_id=proj_id)
    return success_response({'id': str(id)}, message="Photo deleted successfully")

# --- DOCUMENTS ---
@documents_bp.route('/documents', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_documents():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    project_id = request.args.get('project_id')
    borehole_id = request.args.get('borehole_id')

    query = Document.query.join(Project, Document.project_id == Project.id).filter(Project.company_id == company_id)
    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user):
        assigned_ids = get_assigned_project_ids(current_user)
        if not assigned_ids:
            return success_response([])
        query = query.filter(Document.project_id.in_(assigned_ids))

    if project_id and project_id != 'ALL':
        p_uuid = safe_uuid(project_id)
        if p_uuid:
            query = query.filter(Document.project_id == p_uuid)
    if borehole_id and borehole_id != 'ALL':
        b_uuid = safe_uuid(borehole_id)
        if b_uuid:
            query = query.filter(Document.borehole_id == b_uuid)

    docs = query.order_by(Document.created_at.desc()).all()
    return success_response([d.to_dict() for d in docs])

@documents_bp.route('/documents', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def create_document():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    data = request.get_json() or {}
    project_id = safe_uuid(data.get('project_id'))
    borehole_id = safe_uuid(data.get('borehole_id'))
    if not project_id and borehole_id:
        bh = safe_get(Borehole, borehole_id)
        if bh:
            project_id = bh.project_id
    if not project_id:
        first_proj = Project.query.filter_by(deleted_at=None, company_id=company_id).first()
        if first_proj:
            project_id = first_proj.id
    if not project_id:
        return error_response("Project ID is required", 422)

    proj = Project.query.filter_by(id=project_id, deleted_at=None).first()
    if not proj:
        return error_response("Project not found", 404)
    denied = ensure_company_access(proj.company_id)
    if denied:
        return denied

    if borehole_id:
        bh_doc = Borehole.query.filter_by(id=borehole_id, deleted_at=None).first()
        if not bh_doc or str(bh_doc.project_id) != str(project_id):
            return error_response("Borehole does not belong to the specified project", 422)

    current_user = getattr(g, 'current_user', None)
    if is_site_manager_only(current_user) and project_id not in get_assigned_project_ids(current_user):
        return error_response("Access forbidden: Project is not assigned to you", 403)

    raw_file_url = data.get('file_url', '')
    file_name = data.get('file_name', 'document.pdf')
    try:
        actual_file_url = save_base64_file(raw_file_url, subfolder='documents', original_name=file_name, company_id=proj.company_id)
    except ValueError as ve:
        return error_response(str(ve), 422)

    doc = Document(
        project_id=project_id,
        borehole_id=borehole_id,
        sample_id=safe_uuid(data.get('sample_id')),
        document_type=data.get('document_type', 'Report'),
        file_name=file_name,
        file_url=actual_file_url,
        uploaded_by=safe_uuid(data.get('uploaded_by')) or (current_user.id if current_user else None)
    )
    db.session.add(doc)
    db.session.commit()
    log_audit(action='UPLOAD_DOCUMENT', entity_type='Document', entity_id=str(doc.id), project_id=str(project_id))
    return success_response(doc.to_dict(), message="Document uploaded", status_code=201)

@documents_bp.route('/documents/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def delete_document(id):
    doc = safe_get(Document, id)
    if not doc:
        return error_response("Document not found", 404)
    denied = ensure_company_access(doc.project.company_id if doc.project else None)
    if denied:
        return denied
    if doc.file_url:
        delete_stored_file(doc.file_url)
    proj_id = str(doc.project_id) if doc.project_id else None
    db.session.delete(doc)
    db.session.commit()
    log_audit(action='DELETE', entity_type='Document', entity_id=str(id), project_id=proj_id)
    return success_response({'id': str(id)}, message="Document deleted successfully")


