from datetime import datetime, timezone
from flask import Blueprint, request, g
from ..extensions import db
from ..models.user import User, Role, UserRole
from ..models.project import Project, ProjectUser
from ..models.notification import Notification
from ..utils.response import success_response, error_response
from ..utils.auth import hash_password, roles_required, token_required, validate_password_strength, get_user_role_codes, get_current_company_id, ensure_company_access
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.validator import validate_schema, UserCreateSchema, UserUpdateSchema

users_bp = Blueprint('users', __name__)
notifications_bp = Blueprint('notifications', __name__)

ALLOWED_ROLE_MAP = {
    'SUPER_ADMIN': 'SUPER_ADMIN',
    'SUPER_ADMINISTRATOR': 'SUPER_ADMIN',
    'ADMIN': 'ADMIN',
    'MANAGER': 'MANAGER',
    'PROJECT_MANAGER': 'MANAGER',
    'ENGINEER': 'ENGINEER',
    'ENGGINER': 'ENGINEER',
    'SITE_MANAGER': 'SITE_MANAGER',
    'SITE': 'SITE_MANAGER'
}

# --- ROLES ---
@users_bp.route('/roles', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def get_roles():
    # Admin/Team management only exposes organization roles; SUPER_ADMIN stays strictly isolated
    roles = Role.query.filter(Role.code != 'SUPER_ADMIN').order_by(Role.name).all()
    return success_response([r.to_dict() for r in roles])

@users_bp.route('/users/site-managers', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def get_site_managers():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    users = (
        User.query.filter_by(deleted_at=None, is_active=True, company_id=company_id)
        .join(UserRole)
        .join(Role)
        .filter(Role.code == 'SITE_MANAGER')
        .order_by(User.full_name.asc())
        .all()
    )
    return success_response([
        {
            'id': str(u.id),
            'full_name': u.full_name,
            'name': u.full_name,
            'email': u.email,
            'phone': u.phone
        }
        for u in users
    ])

@users_bp.route('/users/project-managers', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER')
def get_project_managers():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    users = (
        User.query.filter_by(deleted_at=None, is_active=True, company_id=company_id)
        .join(UserRole)
        .join(Role)
        .filter(Role.code.in_(['ADMIN', 'MANAGER']))
        .order_by(User.full_name.asc())
        .all()
    )
    seen = set()
    result = []
    for u in users:
        uid = str(u.id)
        if uid not in seen:
            seen.add(uid)
            role_codes = [r.code for r in (u.roles or [])]
            result.append({
                'id': uid,
                'full_name': u.full_name,
                'name': u.full_name,
                'email': u.email,
                'role': role_codes[0] if role_codes else 'MANAGER',
                'roles': role_codes
            })
    return success_response(result)

# --- USERS CRUD ---
@users_bp.route('/users', methods=['GET'])
@roles_required('ADMIN', 'MANAGER')
def get_users():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    role = request.args.get('role', '').strip()
    status = request.args.get('status', '').strip().lower()
    search = request.args.get('search', '').strip()

    # Admin panel user directory lists ONLY current company's employees, never SUPER_ADMIN
    query = User.query.filter(
        User.deleted_at.is_(None),
        User.company_id == company_id,
        ~User.roles.any(Role.code == 'SUPER_ADMIN')
    )

    if status == 'active':
        query = query.filter(User.is_active == True)
    elif status == 'inactive':
        query = query.filter(User.is_active == False)

    if search:
        s = f"%{search}%"
        query = query.filter(
            db.or_(
                User.full_name.ilike(s),
                User.email.ilike(s),
                User.phone.ilike(s)
            )
        )

    if role:
        if role.upper().replace(' ', '_') == 'SUPER_ADMIN':
            return success_response([])
        # Match by code or role name
        query = query.join(UserRole).join(Role).filter(
            db.or_(
                Role.code.ilike(role),
                Role.name.ilike(role)
            )
        )

    users = query.order_by(User.full_name.asc()).all()
    return success_response([u.to_dict(include_projects=True) for u in users])

@users_bp.route('/users/<id>', methods=['GET'])
@roles_required('ADMIN', 'MANAGER')
def get_user(id):
    u_id = safe_uuid(id)
    if not u_id:
        return error_response("User not found", 404)
    user = User.query.filter_by(id=u_id, deleted_at=None).first()
    if not user:
        return error_response("User not found", 404)
    if 'SUPER_ADMIN' in get_user_role_codes(user):
        return error_response("User not found", 404)
    denied = ensure_company_access(user.company_id)
    if denied:
        return denied
    return success_response(user.to_dict(include_projects=True))

@users_bp.route('/users', methods=['POST'])
@roles_required('ADMIN', 'MANAGER')
@validate_schema(UserCreateSchema)
def create_user():
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    full_name = data.get('full_name') or data.get('name', '').strip()
    role_input = (data.get('role') or 'ENGINEER').strip().upper().replace(' ', '_')

    if not email or not full_name:
        return error_response("Full name and email are required", 422)

    existing = User.query.filter_by(email=email).first()
    if existing:
        return error_response(f"User with email '{email}' already exists", 409)

    password_raw = (data.get('password') or '').strip()
    if not password_raw:
        return error_response("Password is required to create a new user account", 422)
    pw_ok, pw_err = validate_password_strength(password_raw)
    if not pw_ok:
        return error_response(pw_err, 422)

    mapped_code = ALLOWED_ROLE_MAP.get(role_input)
    if not mapped_code or mapped_code == 'SUPER_ADMIN':
        return error_response("Invalid role. Allowed company roles are: Admin, Manager, Engineer, Site Manager", 422)

    role = Role.query.filter_by(code=mapped_code).first()
    if not role:
        return error_response(f"Role '{mapped_code}' is not configured in database", 500)

    user = User(
        company_id=company_id,
        full_name=full_name,
        email=email,
        phone=data.get('phone') or (data.get('mobile') or '').strip() or None,
        password_hash=hash_password(password_raw),
        avatar_url=data.get('avatar_url'),
        is_active=bool(data.get('is_active', True) if 'is_active' in data else (data.get('status') != 'Inactive'))
    )
    db.session.add(user)
    db.session.flush()

    user_role = UserRole(user_id=user.id, role_id=role.id)
    db.session.add(user_role)

    # Optional project assignment
    project_id = data.get('project_id') or data.get('projectId')
    if project_id and project_id != 'All Projects':
        p_uuid = safe_uuid(project_id)
        filters = [Project.project_name == project_id, Project.project_code == project_id]
        if p_uuid:
            filters.append(Project.id == p_uuid)
        proj = Project.query.filter(Project.company_id == company_id, Project.deleted_at.is_(None), db.or_(*filters)).first()
        if proj:
            proj_user = ProjectUser(
                project_id=proj.id,
                user_id=user.id,
                assigned_role=role.name if role else 'Member'
            )
            db.session.add(proj_user)

    db.session.commit()
    log_audit(action='CREATE', entity_type='User', entity_id=str(user.id), new_values={'email': user.email, 'role': mapped_code})
    return success_response(user.to_dict(include_projects=True), message="User created successfully", status_code=201)

@users_bp.route('/users/<id>', methods=['PUT', 'PATCH'])
@roles_required('ADMIN', 'MANAGER')
@validate_schema(UserUpdateSchema)
def update_user(id):
    user = safe_get(User, id)
    if not user or user.deleted_at:
        return error_response("User not found", 404)

    target_roles = get_user_role_codes(user)
    if 'SUPER_ADMIN' in target_roles:
        return error_response("User not found", 404)
    denied = ensure_company_access(user.company_id)
    if denied:
        return denied
    company_id = get_current_company_id()

    data = request.get_json() or {}
    old_values = {'full_name': user.full_name, 'email': user.email, 'is_active': user.is_active}

    if 'full_name' in data or 'name' in data:
        name = (data.get('full_name') or data.get('name', '')).strip()
        if not name:
            return error_response("User name cannot be empty", 422)
        user.full_name = name

    if 'email' in data:
        email = data['email'].strip().lower()
        if not email:
            return error_response("Email cannot be empty", 422)
        if email != user.email:
            existing = User.query.filter_by(email=email).first()
            if existing:
                return error_response(f"User with email '{email}' already exists", 409)
            user.email = email

    if 'phone' in data or 'mobile' in data:
        user.phone = (data.get('phone') or data.get('mobile', '')).strip() or None

    if 'is_active' in data:
        user.is_active = bool(data['is_active'])
        if not user.is_active:
            user.token_version = (getattr(user, 'token_version', 1) or 1) + 1
    elif 'status' in data:
        user.is_active = data['status'] == 'Active'
        if not user.is_active:
            user.token_version = (getattr(user, 'token_version', 1) or 1) + 1

    if 'password' in data and data['password']:
        pw_ok, pw_err = validate_password_strength(str(data['password']).strip())
        if not pw_ok:
            return error_response(pw_err, 422)
        user.password_hash = hash_password(str(data['password']).strip())
        user.token_version = (getattr(user, 'token_version', 1) or 1) + 1

    # Update role if provided
    if 'role' in data and data['role']:
        role_input = data['role'].strip().upper().replace(' ', '_')
        mapped_code = ALLOWED_ROLE_MAP.get(role_input)
        if not mapped_code or mapped_code == 'SUPER_ADMIN':
            return error_response("Invalid role. Allowed company roles are: Admin, Manager, Engineer, Site Manager", 422)
        role = Role.query.filter_by(code=mapped_code).first()
        if role:
            UserRole.query.filter_by(user_id=user.id).delete()
            db.session.add(UserRole(user_id=user.id, role_id=role.id))
            user.token_version = (getattr(user, 'token_version', 1) or 1) + 1

    # Optional project assignment
    if 'project_id' in data or 'projectAccess' in data:
        proj_val = data.get('project_id') or data.get('projectAccess')
        if proj_val and proj_val != 'All Projects' and proj_val != 'Unassigned':
            p_uuid = safe_uuid(proj_val)
            filters = [Project.project_name == proj_val, Project.project_code == proj_val]
            if p_uuid:
                filters.append(Project.id == p_uuid)
            proj = Project.query.filter(Project.company_id == company_id, Project.deleted_at.is_(None), db.or_(*filters)).first()
            if proj:
                existing_pu = ProjectUser.query.filter_by(project_id=proj.id, user_id=user.id).first()
                if not existing_pu:
                    db.session.add(ProjectUser(project_id=proj.id, user_id=user.id, assigned_role='Member'))

    db.session.commit()
    log_audit(action='UPDATE', entity_type='User', entity_id=str(user.id), old_values=old_values, new_values={'full_name': user.full_name, 'email': user.email, 'is_active': user.is_active})
    return success_response(user.to_dict(include_projects=True), message="User updated successfully")

@users_bp.route('/users/<id>/toggle-status', methods=['PATCH', 'POST'])
@roles_required('ADMIN', 'MANAGER')
def toggle_user_status(id):
    user = safe_get(User, id)
    if not user or user.deleted_at:
        return error_response("User not found", 404)

    if 'SUPER_ADMIN' in get_user_role_codes(user):
        return error_response("User not found", 404)
    denied = ensure_company_access(user.company_id)
    if denied:
        return denied

    user.is_active = not user.is_active
    if not user.is_active:
        user.token_version = (getattr(user, 'token_version', 1) or 1) + 1
    db.session.commit()
    log_audit(action='TOGGLE_STATUS', entity_type='User', entity_id=str(user.id), new_values={'is_active': user.is_active})
    status_label = "activated" if user.is_active else "deactivated"
    return success_response(user.to_dict(), message=f"User account {status_label} successfully")

@users_bp.route('/users/<id>', methods=['DELETE'])
@roles_required('ADMIN', 'MANAGER')
def delete_user(id):
    u_id = safe_uuid(id)
    if not u_id:
        return error_response("User not found", 404)

    user = User.query.filter_by(id=u_id, deleted_at=None).first()
    if not user:
        return error_response("User not found", 404)

    if 'SUPER_ADMIN' in get_user_role_codes(user):
        return error_response("User not found", 404)
    denied = ensure_company_access(user.company_id)
    if denied:
        return denied

    try:
        now = datetime.now(timezone.utc)
        user.deleted_at = now
        user.is_active = False
        user.token_version = (getattr(user, 'token_version', 1) or 1) + 1

        # Deactivate project assignments
        ProjectUser.query.filter_by(user_id=user.id).update({'is_active': False})

        db.session.commit()
        log_audit(action='DELETE', entity_type='User', entity_id=str(user.id), old_values={'email': user.email})
        return success_response({'id': str(id)}, message="User deleted successfully")
    except Exception as e:
        db.session.rollback()
        return error_response(f"Failed to delete user: {str(e)}", 500)

# --- NOTIFICATIONS (Strictly scoped to current authenticated user) ---
@notifications_bp.route('/notifications', methods=['GET'])
@token_required
def get_notifications(current_user):
    notifications = (
        Notification.query
        .filter_by(user_id=current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
    return success_response([n.to_dict() for n in notifications])

@notifications_bp.route('/notifications/<id>/read', methods=['PUT'])
@token_required
def mark_notification_read(current_user, id):
    notification = safe_get(Notification, id)
    if not notification or notification.user_id != current_user.id:
        return error_response("Notification not found", 404)

    notification.is_read = True
    notification.read_at = datetime.now(timezone.utc)
    db.session.commit()
    return success_response(notification.to_dict())
