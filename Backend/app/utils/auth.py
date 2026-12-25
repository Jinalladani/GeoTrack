import jwt
import bcrypt
import re
import uuid
from datetime import datetime, timezone, timedelta
from functools import wraps
import inspect
from flask import request, current_app, g
from ..models.user import User
from .response import error_response

def get_platform_setting(key: str, default=None):
    """Safely read a platform_settings value from the database with graceful fallback."""
    try:
        from ..models.company import PlatformSetting
        from ..extensions import db
        row = db.session.get(PlatformSetting, key)
        if row is not None and row.value is not None:
            return row.value
    except Exception:
        pass
    return default


def is_maintenance_mode_enabled() -> bool:
    val = get_platform_setting('maintenance_mode', False)
    if isinstance(val, bool):
        return val
    return str(val).strip().lower() in ('true', '1', 'yes', 'on')


def validate_password_strength(password: str):
    """Enforce configurable baseline password complexity for commercial SaaS security."""
    enforce_raw = get_platform_setting('enforce_strong_passwords', True)
    enforce_strong = enforce_raw if isinstance(enforce_raw, bool) else str(enforce_raw).strip().lower() not in ('false', '0', 'no', 'off')

    if not enforce_strong:
        if not password or len(password) < 6:
            return False, "Password must be at least 6 characters long"
        if len(password) > 128:
            return False, "Password cannot exceed 128 characters"
        return True, None

    if not password or len(password) < 8:
        return False, "Password must be at least 8 characters long"
    if len(password) > 128:
        return False, "Password cannot exceed 128 characters"
    if not re.search(r'[A-Z]', password):
        return False, "Password must contain at least one uppercase letter"
    if not re.search(r'[a-z]', password):
        return False, "Password must contain at least one lowercase letter"
    if not re.search(r'\d', password):
        return False, "Password must contain at least one number"
    return True, None

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def check_password(password: str, hashed: str) -> bool:
    if not hashed or not password:
        return False

    cleaned_hash = str(hashed).strip()

    # Standard bcrypt verification
    try:
        if cleaned_hash.startswith(('$2a$', '$2b$', '$2y$', '$2x$')):
            return bcrypt.checkpw(password.encode('utf-8'), cleaned_hash.encode('utf-8'))
    except Exception:
        pass

    return False

import base64
import json
import hmac
import hashlib
import time

def _base64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode('utf-8').rstrip('=')

def _base64url_decode(data_str: str) -> bytes:
    rem = len(data_str) % 4
    if rem > 0:
        data_str += '=' * (4 - rem)
    return base64.urlsafe_b64decode(data_str.encode('utf-8'))

def _pure_jwt_encode(payload: dict, secret: str) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    header_bytes = json.dumps(header, separators=(',', ':')).encode('utf-8')
    payload_bytes = json.dumps(payload, separators=(',', ':'), default=str).encode('utf-8')

    header_b64 = _base64url_encode(header_bytes)
    payload_b64 = _base64url_encode(payload_bytes)

    signing_input = f"{header_b64}.{payload_b64}".encode('utf-8')
    signature = hmac.new(secret.encode('utf-8'), signing_input, hashlib.sha256).digest()
    sig_b64 = _base64url_encode(signature)

    return f"{header_b64}.{payload_b64}.{sig_b64}"

def _pure_jwt_decode(token: str, secret: str) -> dict:
    try:
        parts = token.strip().split('.')
        if len(parts) != 3:
            return None

        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode('utf-8')
        expected_sig = hmac.new(secret.encode('utf-8'), signing_input, hashlib.sha256).digest()
        actual_sig = _base64url_decode(sig_b64)

        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        payload_bytes = _base64url_decode(payload_b64)
        payload = json.loads(payload_bytes.decode('utf-8'))

        # Check expiration
        exp = payload.get('exp')
        if exp is not None:
            if isinstance(exp, (int, float)):
                if time.time() > exp:
                    return None
            elif isinstance(exp, str):
                try:
                    exp_val = float(exp)
                    if time.time() > exp_val:
                        return None
                except Exception:
                    pass

        return payload
    except Exception:
        return None

def generate_token(user: User) -> str:
    default_hours = int(current_app.config.get('JWT_EXPIRATION_HOURS', 24))
    raw_hours = get_platform_setting('session_timeout_hours', default_hours)
    try:
        timeout_hours = max(1, min(720, int(str(raw_hours).strip().strip('"'))))
    except Exception:
        timeout_hours = default_hours

    exp_time = datetime.now(timezone.utc) + timedelta(hours=timeout_hours)
    payload = {
        'user_id': str(user.id),
        'company_id': str(user.company_id) if getattr(user, 'company_id', None) else None,
        'email': user.email,
        'roles': [r.code for r in user.roles],
        'tv': getattr(user, 'token_version', 1) or 1,
        'jti': uuid.uuid4().hex,
        'exp': int(exp_time.timestamp()),
        'iat': int(datetime.now(timezone.utc).timestamp())
    }

    # If PyJWT is installed and has encode
    if hasattr(jwt, 'encode'):
        try:
            return jwt.encode(payload, current_app.config['SECRET_KEY'], algorithm='HS256')
        except Exception:
            pass

    # Built-in standard RFC 7519 HS256 encoder
    return _pure_jwt_encode(payload, current_app.config['SECRET_KEY'])

def decode_token(token: str):
    if not token:
        return None

    # If PyJWT is installed and has decode
    if hasattr(jwt, 'decode'):
        try:
            return jwt.decode(token, current_app.config['SECRET_KEY'], algorithms=['HS256'])
        except Exception:
            pass

    # Built-in standard RFC 7519 HS256 decoder
    return _pure_jwt_decode(token, current_app.config['SECRET_KEY'])

def _extract_bearer_user():
    current_user = getattr(g, 'current_user', None)
    if current_user:
        return current_user, None

    auth_header = request.headers.get('Authorization')
    token = None
    if auth_header:
        parts = auth_header.strip().split()
        if len(parts) == 2 and parts[0].lower() == 'bearer':
            token = parts[1]

    if not token:
        return None, error_response("Authentication token is required", 401)

    payload = decode_token(token)
    if not payload or not payload.get('user_id'):
        return None, error_response("Invalid or expired authentication token", 401)

    current_user = User.query.get(payload['user_id'])
    if not current_user or not current_user.is_active or current_user.deleted_at:
        return None, error_response("User account is inactive, deleted, or not found", 401)

    token_tv = payload.get('tv', 1)
    user_tv = getattr(current_user, 'token_version', 1) or 1
    if token_tv != user_tv:
        return None, error_response("Session has been revoked. Please sign in again.", 401)

    role_codes = get_user_role_codes(current_user)
    if 'SUPER_ADMIN' not in role_codes:
        if is_maintenance_mode_enabled():
            return None, error_response("Platform is currently undergoing scheduled maintenance. Please try again later.", 503)
        company = getattr(current_user, 'company', None)
        if not current_user.company_id or not company or company.deleted_at is not None:
            return None, error_response("Company account not found or inactive.", 403)
        if (company.status or '').upper() != 'ACTIVE':
            return None, error_response(f"Company account is {company.status.lower()}. Contact platform support.", 403)

    g.current_user = current_user
    g.company_id = current_user.company_id
    return current_user, None

def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        current_user, err = _extract_bearer_user()
        if err:
            return err

        sig = inspect.signature(f)
        if 'current_user' in sig.parameters or (len(sig.parameters) > (len(args) + len(kwargs))):
            return f(current_user, *args, **kwargs)
        return f(*args, **kwargs)
    return decorated

def roles_required(*allowed_roles):
    """
    Decorator to enforce strict Role-Based Access Control (RBAC).
    Checks that the authenticated user possesses at least one explicitly listed role.
    No implicit SUPER_ADMIN or ADMIN bypass: every endpoint explicitly declares allowed roles.
    """
    normalized_allowed = {
        str(r).strip().upper().replace(' ', '_')
        for r in allowed_roles
        if r and str(r).strip()
    }

    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            current_user, err = _extract_bearer_user()
            if err:
                return err

            user_roles = get_user_role_codes(current_user)
            has_access = bool(user_roles and normalized_allowed and (user_roles & normalized_allowed))

            if not has_access:
                return error_response(
                    f"Access forbidden: Insufficient permissions. Required role: {', '.join(allowed_roles)}",
                    403
                )

            sig = inspect.signature(f)
            if 'current_user' in sig.parameters or (len(sig.parameters) > (len(args) + len(kwargs))):
                return f(current_user, *args, **kwargs)
            return f(*args, **kwargs)

        return decorated
    return decorator

def admin_required(f):
    """Shorthand decorator for admin-only routes."""
    return roles_required('ADMIN')(f)


def get_user_role_codes(user):
    """Return normalized uppercase role code set for a user."""
    if not user:
        return set()
    return {r.code.upper().replace(' ', '_') for r in (user.roles or [])}


def is_site_manager_only(user):
    """Return True if the user is strictly a Site Manager (no Admin/Manager/Engineer role)."""
    codes = get_user_role_codes(user)
    return 'SITE_MANAGER' in codes and not bool(codes & {'ADMIN', 'SUPER_ADMIN', 'MANAGER', 'ENGINEER'})


def get_current_company_id(user=None):
    """Return the active company UUID for the authenticated company user."""
    target = user or getattr(g, 'current_user', None)
    return getattr(target, 'company_id', None) if target else None


def ensure_company_access(record_company_id, user=None):
    """Verify that a resource's company_id matches the current user's company_id."""
    actor_company_id = get_current_company_id(user)
    if not actor_company_id or not record_company_id or str(actor_company_id) != str(record_company_id):
        return error_response("Access forbidden: Resource belongs to another company", 403)
    return None


def get_assigned_project_ids(user):
    """Return list of active assigned project UUIDs for the given user."""
    if not user:
        return []
    from ..models.project import ProjectUser
    rows = ProjectUser.query.filter_by(user_id=user.id, is_active=True).all()
    return [r.project_id for r in rows]


