from datetime import datetime, timezone
from flask import Blueprint, request
from sqlalchemy.exc import IntegrityError
from ..extensions import db
from ..models.client import Client
from ..models.project import Project
from ..utils.response import success_response, error_response
from ..utils.db import safe_uuid, safe_get
from ..utils.audit import log_audit
from ..utils.auth import roles_required, get_current_company_id, ensure_company_access
from ..utils.validator import validate_schema, ClientSchema

clients_bp = Blueprint('clients', __name__)

# --- GET ALL CLIENTS ---
@clients_bp.route('/clients', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def get_clients():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    search = request.args.get('search', '').strip()
    status = request.args.get('status', '').strip().lower()
    include_projects = request.args.get('include_projects', 'false').lower() == 'true'

    query = Client.query.filter_by(deleted_at=None, company_id=company_id)

    if status == 'active':
        query = query.filter_by(is_active=True)
    elif status == 'inactive':
        query = query.filter_by(is_active=False)

    if search:
        s = f"%{search}%"
        query = query.filter(
            db.or_(
                Client.name.ilike(s),
                Client.code.ilike(s),
                Client.contact_person.ilike(s),
                Client.email.ilike(s),
                Client.phone.ilike(s),
                Client.address.ilike(s)
            )
        )

    clients = query.order_by(Client.name.asc()).all()
    return success_response([c.to_dict(include_projects=include_projects) for c in clients])

# --- GET SINGLE CLIENT ---
@clients_bp.route('/clients/<id>', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def get_client(id):
    c_id = safe_uuid(id)
    if not c_id:
        return error_response("Client not found", 404)
    client = Client.query.filter_by(id=c_id, deleted_at=None).first()
    if not client:
        return error_response("Client not found", 404)
    denied = ensure_company_access(client.company_id)
    if denied:
        return denied
    return success_response(client.to_dict(include_projects=True))

# --- CREATE CLIENT ---
@clients_bp.route('/clients', methods=['POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
@validate_schema(ClientSchema)
def create_client():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    data = request.get_json() or {}
    name = data.get('name', '').strip()
    code = data.get('code', '').strip().upper() if data.get('code') else None

    if not name:
        return error_response("Client name is required", 422)

    # Check for duplicate code within company if provided
    if code:
        existing = Client.query.filter_by(company_id=company_id, code=code, deleted_at=None).first()
        if existing:
            return error_response(f"Client code '{code}' already exists", 409)

    # If code is not provided, generate a default short code
    if not code:
        words = name.split()
        base_code = ("".join(w[0] for w in words if w) if len(words) > 1 else name[:4]).upper()
        count = Client.query.filter_by(company_id=company_id).count() + 1
        code = f"CL-{base_code}-{count:03d}"

    client = Client(
        company_id=company_id,
        code=code,
        name=name,
        contact_person=data.get('contact_person', '').strip() or None,
        email=data.get('email', '').strip() or None,
        phone=data.get('phone', '').strip() or None,
        address=data.get('address', '').strip() or None,
        is_active=bool(data.get('is_active', True))
    )
    try:
        db.session.add(client)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error_response(f"Client with name or code already exists", 409)
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to create client: {str(e)}", 500)
    log_audit(action='CREATE', entity_type='Client', entity_id=str(client.id), new_values=client.to_dict())
    return success_response(client.to_dict(), message="Client created successfully", status_code=201)

# --- UPDATE CLIENT ---
@clients_bp.route('/clients/<id>', methods=['PUT', 'PATCH'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def update_client(id):
    client = safe_get(Client, id)
    if not client or client.deleted_at:
        return error_response("Client not found", 404)
    denied = ensure_company_access(client.company_id)
    if denied:
        return denied

    data = request.get_json() or {}

    if 'name' in data:
        name = data['name'].strip()
        if not name:
            return error_response("Client name cannot be empty", 422)
        client.name = name

    if 'code' in data:
        code = data['code'].strip().upper() if data['code'] else None
        if code and code != client.code:
            existing = Client.query.filter_by(company_id=client.company_id, code=code, deleted_at=None).first()
            if existing:
                return error_response(f"Client code '{code}' already exists", 409)
            client.code = code

    if 'contact_person' in data:
        client.contact_person = data['contact_person'].strip() or None

    if 'email' in data:
        client.email = data['email'].strip() or None

    if 'phone' in data:
        client.phone = data['phone'].strip() or None

    if 'address' in data:
        client.address = data['address'].strip() or None

    if 'is_active' in data:
        client.is_active = bool(data['is_active'])

    db.session.commit()
    log_audit(action='UPDATE', entity_type='Client', entity_id=str(client.id), new_values=client.to_dict())
    return success_response(client.to_dict(include_projects=True), message="Client updated successfully")

# --- TOGGLE CLIENT STATUS ---
@clients_bp.route('/clients/<id>/toggle-status', methods=['PATCH', 'POST'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def toggle_client_status(id):
    client = safe_get(Client, id)
    if not client or client.deleted_at:
        return error_response("Client not found", 404)
    denied = ensure_company_access(client.company_id)
    if denied:
        return denied

    client.is_active = not client.is_active
    db.session.commit()
    log_audit(action='TOGGLE_STATUS', entity_type='Client', entity_id=str(client.id), new_values={'is_active': client.is_active})
    status_label = "activated" if client.is_active else "deactivated"
    return success_response(client.to_dict(), message=f"Client {status_label} successfully")

# --- DELETE CLIENT ---
@clients_bp.route('/clients/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def delete_client(id):
    c_id = safe_uuid(id)
    if not c_id:
        return error_response("Client not found", 404)

    client = Client.query.filter_by(id=c_id, deleted_at=None).first()
    if not client:
        return error_response("Client not found", 404)
    denied = ensure_company_access(client.company_id)
    if denied:
        return denied

    # Check if there are active projects referencing this client
    project_count = Project.query.filter_by(client_id=client.id, deleted_at=None).count()
    if project_count > 0:
        return error_response(
            f"Cannot delete client with {project_count} active project(s). You can deactivate the client instead.",
            400
        )

    try:
        # Soft-delete client to preserve foreign key constraints with historical projects
        client.deleted_at = datetime.now(timezone.utc)
        client.is_active = False
        db.session.commit()
        log_audit(action='DELETE', entity_type='Client', entity_id=str(id))
        return success_response({'id': str(id)}, message="Client deleted successfully")
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to delete client: {str(e)}", 500)
