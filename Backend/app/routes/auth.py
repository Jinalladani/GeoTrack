from flask import Blueprint, request, g
from datetime import datetime, timezone
from ..extensions import db
from ..models.user import User, Role
from ..utils.response import success_response, error_response
from ..utils.auth import check_password, generate_token, token_required, hash_password, validate_password_strength, get_user_role_codes, is_maintenance_mode_enabled
from ..utils.audit import log_audit
from ..utils.limiter import rate_limit
from ..utils.validator import validate_schema, LoginSchema

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/auth/login', methods=['POST'])
@rate_limit(max_requests=5, window_seconds=60, key_prefix='auth_login')
@validate_schema(LoginSchema)
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return error_response("Email and password are required", 400)

    user = User.query.filter(db.func.lower(User.email) == email, User.deleted_at == None).first()

    if not user:
        log_audit(action='LOGIN_FAILED', entity_type='Auth', new_values={'email': email, 'reason': 'not_found'})
        return error_response("Invalid email or password", 401)

    if not user.is_active or user.deleted_at:
        log_audit(action='LOGIN_FAILED', entity_type='Auth', entity_id=str(user.id), user_id=user.id, new_values={'email': email, 'reason': 'inactive'})
        return error_response("User account is deactivated. Contact Administrator.", 403)

    # Verify password strictly using bcrypt
    if not user.password_hash or not check_password(password, user.password_hash):
        log_audit(action='LOGIN_FAILED', entity_type='Auth', entity_id=str(user.id), user_id=user.id, company_id=user.company_id, new_values={'email': email, 'reason': 'bad_password'})
        return error_response("Invalid email or password", 401)

    # Enforce maintenance mode & company active status for all non-Super-Admin users
    role_codes = get_user_role_codes(user)
    if 'SUPER_ADMIN' not in role_codes:
        if is_maintenance_mode_enabled():
            return error_response("Platform is currently undergoing scheduled maintenance. Please try again later.", 503)
        company = getattr(user, 'company', None)
        if not user.company_id or not company or company.deleted_at is not None:
            return error_response("Your company account is not active. Contact platform support.", 403)
        if (company.status or '').upper() != 'ACTIVE':
            return error_response(f"Company account is {company.status.lower()}. Contact platform support.", 403)

    # Auto-upgrade older hash formats to current bcrypt
    try:
        cleaned = str(user.password_hash).strip()
        if not cleaned.startswith('$2b$'):
            user.password_hash = hash_password(password)
    except Exception:
        pass

    # Update last login timestamp
    user.last_login_at = datetime.now(timezone.utc)
    db.session.commit()

    token = generate_token(user)
    log_audit(action='LOGIN_SUCCESS', entity_type='User', entity_id=str(user.id), user_id=user.id)
    return success_response({
        'token': token,
        'user': user.to_dict()
    }, message="Logged in successfully", status_code=200)

@auth_bp.route('/auth/logout', methods=['POST'])
@token_required
def logout(current_user):
    current_user.token_version = (getattr(current_user, 'token_version', 1) or 1) + 1
    db.session.commit()
    log_audit(action='LOGOUT', entity_type='User', entity_id=str(current_user.id), user_id=current_user.id)
    return success_response(message="Logged out successfully", status_code=200)

@auth_bp.route('/auth/me', methods=['GET'])
@token_required
def get_me(current_user):
    return success_response(current_user.to_dict())

@auth_bp.route('/auth/roles', methods=['GET'])
@token_required
def get_roles(current_user):
    roles = Role.query.filter(Role.code != 'SUPER_ADMIN').order_by(Role.name).all()
    return success_response([r.to_dict() for r in roles])

@auth_bp.route('/auth/change-password', methods=['POST'])
@rate_limit(max_requests=5, window_seconds=60, key_prefix='auth_change_pw')
@token_required
def change_password(current_user):
    data = request.get_json() or {}
    current_password = data.get('current_password', '')
    new_password = (data.get('new_password') or '').strip()

    if not current_password or not new_password:
        return error_response("Both current password and new password are required", 400)

    if not check_password(current_password, current_user.password_hash):
        return error_response("Incorrect current password", 401)

    ok, msg = validate_password_strength(new_password)
    if not ok:
        return error_response(msg, 422)

    if current_password == new_password:
        return error_response("New password must be different from current password", 422)

    current_user.password_hash = hash_password(new_password)
    current_user.token_version = (getattr(current_user, 'token_version', 1) or 1) + 1
    db.session.commit()
    log_audit(action='CHANGE_PASSWORD', entity_type='User', entity_id=str(current_user.id), user_id=current_user.id)

    # Generate a fresh token with updated claims & token_version
    new_token = generate_token(current_user)
    return success_response({
        'token': new_token,
        'user': current_user.to_dict()
    }, message="Password updated successfully", status_code=200)

@auth_bp.route('/auth/refresh', methods=['POST'])
@token_required
def refresh_token(current_user):
    new_token = generate_token(current_user)
    return success_response({
        'token': new_token,
        'user': current_user.to_dict()
    }, message="Session refreshed successfully", status_code=200)
