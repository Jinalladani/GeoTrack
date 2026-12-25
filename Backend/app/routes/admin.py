from flask import Blueprint, request, jsonify, g
from sqlalchemy import func, text
from ..extensions import db
from ..models.company import Company, PlatformSetting
from ..models.user import User, Role, UserRole
from ..models.project import Project
from ..models.borehole import Borehole
from ..models.photo import Photo, Document
from ..models.notification import AuditLog
from ..utils.auth import roles_required, hash_password, validate_password_strength, get_user_role_codes
from ..utils.audit import log_audit
from ..utils.db import safe_uuid, safe_get
from ..utils.response import success_response, error_response

admin_bp = Blueprint('admin', __name__)


def _build_company_stats_map(company_ids):
    """Aggregate user counts, project counts, and primary Admin info in bulk queries."""
    stats = {
        cid: {'users_count': 0, 'projects_count': 0, 'admin_name': None, 'admin_email': None}
        for cid in company_ids
    }
    if not company_ids:
        return stats

    user_counts = (
        db.session.query(User.company_id, func.count(User.id))
        .filter(User.company_id.in_(company_ids), User.deleted_at.is_(None))
        .group_by(User.company_id)
        .all()
    )
    for cid, cnt in user_counts:
        if cid in stats:
            stats[cid]['users_count'] = cnt

    proj_counts = (
        db.session.query(Project.company_id, func.count(Project.id))
        .filter(Project.company_id.in_(company_ids), Project.deleted_at.is_(None))
        .group_by(Project.company_id)
        .all()
    )
    for cid, cnt in proj_counts:
        if cid in stats:
            stats[cid]['projects_count'] = cnt

    admin_rows = (
        db.session.query(User.company_id, User.full_name, User.email)
        .join(UserRole, User.id == UserRole.user_id)
        .join(Role, UserRole.role_id == Role.id)
        .filter(
            User.company_id.in_(company_ids),
            User.deleted_at.is_(None),
            Role.code == 'ADMIN',
        )
        .order_by(User.company_id.asc(), User.created_at.asc())
        .all()
    )
    for cid, full_name, email in admin_rows:
        if cid in stats and not stats[cid]['admin_email']:
            stats[cid]['admin_name'] = full_name
            stats[cid]['admin_email'] = email

    return stats


@admin_bp.route('/superadmin/overview', methods=['GET'])
@roles_required('SUPER_ADMIN')
def superadmin_overview():
    """SaaS Platform Owner Dashboard summary (strictly separated from tenant operations)."""
    db_status = 'healthy'
    try:
        db.session.execute(text('SELECT 1'))
    except Exception:
        db_status = 'error'

    companies_q = Company.query.filter(Company.deleted_at.is_(None))
    companies_total = companies_q.count()
    companies_active = companies_q.filter(Company.status == 'ACTIVE').count()
    companies_inactive = companies_q.filter(Company.status == 'INACTIVE').count()
    companies_suspended = companies_q.filter(Company.status == 'SUSPENDED').count()

    company_users_q = User.query.filter(
        User.deleted_at.is_(None),
        ~User.roles.any(Role.code == 'SUPER_ADMIN')
    )
    users_total = company_users_q.count()
    users_active = company_users_q.filter(User.is_active.is_(True)).count()

    company_admins_total = company_users_q.filter(User.roles.any(Role.code == 'ADMIN')).count()

    recent_companies = (
        companies_q.order_by(Company.created_at.desc())
        .limit(5)
        .all()
    )
    recent_stats = _build_company_stats_map([c.id for c in recent_companies])

    recent_logs = (
        AuditLog.query.order_by(AuditLog.created_at.desc())
        .limit(8)
        .all()
    )

    return success_response({
        'database': db_status,
        'counts': {
            'companies_total': companies_total,
            'companies_active': companies_active,
            'companies_inactive': companies_inactive,
            'companies_suspended': companies_suspended,
            'company_admins_total': company_admins_total,
            'users_total': users_total,
            'users_active': users_active,
            'projects_total': Project.query.filter(Project.deleted_at.is_(None)).count(),
            'boreholes_total': Borehole.query.filter(Borehole.deleted_at.is_(None)).count(),
            'files_total': Photo.query.count() + Document.query.count(),
            'audit_logs_total': AuditLog.query.count(),
        },
        'subscription': {
            'status': 'COMING_SOON',
            'active_plans': 0,
            'message': 'Subscription plans, billing, and renewals will be activated in the next phase.',
        },
        'recent_companies': [
            c.to_dict(include_stats=True, precomputed_stats=recent_stats.get(c.id))
            for c in recent_companies
        ],
        'recent_activities': [
            {
                'id': str(log.id),
                'created_at': log.created_at.isoformat() if log.created_at else None,
                'actor': log.user.full_name if log.user else 'System',
                'action': log.action,
                'entity_type': log.entity_type,
            }
            for log in recent_logs
        ],
    })


@admin_bp.route('/superadmin/companies', methods=['GET'])
@roles_required('SUPER_ADMIN')
def superadmin_list_companies():
    search = (request.args.get('search') or '').strip()
    status = (request.args.get('status') or '').strip().upper()

    query = Company.query.filter(Company.deleted_at.is_(None))
    if status and status in ('ACTIVE', 'INACTIVE', 'SUSPENDED'):
        query = query.filter(Company.status == status)
    if search:
        s = f'%{search}%'
        query = query.filter(
            db.or_(
                Company.name.ilike(s),
                Company.code.ilike(s),
                Company.email.ilike(s),
                Company.contact_person.ilike(s),
            )
        )

    companies = query.order_by(Company.created_at.desc()).all()
    stats_map = _build_company_stats_map([c.id for c in companies])
    return success_response([
        c.to_dict(include_stats=True, precomputed_stats=stats_map.get(c.id))
        for c in companies
    ])


@admin_bp.route('/superadmin/companies', methods=['POST'])
@roles_required('SUPER_ADMIN')
def superadmin_create_company():
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    code = (data.get('code') or '').strip().upper() or None
    contact_person = (data.get('contact_person') or '').strip() or None
    email = (data.get('email') or '').strip().lower() or None
    phone = (data.get('phone') or '').strip() or None
    address = (data.get('address') or '').strip() or None

    if not name:
        return error_response("Company name is required", 422)

    if code and Company.query.filter(db.func.lower(Company.code) == code.lower(), Company.deleted_at.is_(None)).first():
        return error_response(f"Company code '{code}' already exists", 409)

    if not code:
        words = name.split()
        prefix = ("".join(w[0] for w in words if w) if len(words) > 1 else name[:4]).upper()
        code = f"CO-{prefix}-{Company.query.count() + 1:03d}"

    admin_email = (data.get('admin_email') or '').strip().lower()
    admin_name = (data.get('admin_name') or contact_person or '').strip()
    admin_password = (data.get('admin_password') or '').strip()
    admin_phone = (data.get('admin_phone') or phone or '').strip() or None

    if admin_email:
        if not admin_name:
            return error_response("Company Admin name is required when provisioning an admin user", 422)
        if not admin_password:
            return error_response("Company Admin password is required", 422)
        ok, pw_err = validate_password_strength(admin_password)
        if not ok:
            return error_response(pw_err, 422)
        if User.query.filter(db.func.lower(User.email) == admin_email).first():
            return error_response(f"Email '{admin_email}' is already registered", 409)

    company = Company(
        name=name,
        code=code,
        contact_person=contact_person or admin_name or None,
        email=email or admin_email or None,
        phone=phone,
        address=address,
        status='ACTIVE',
    )
    db.session.add(company)
    db.session.flush()

    if admin_email:
        admin_role = Role.query.filter_by(code='ADMIN').first()
        if not admin_role:
            db.session.rollback()
            return error_response("Company ADMIN role is not configured in database", 500)
        admin_user = User(
            company_id=company.id,
            full_name=admin_name,
            email=admin_email,
            phone=admin_phone,
            password_hash=hash_password(admin_password),
            is_active=True,
            token_version=1,
        )
        db.session.add(admin_user)
        db.session.flush()
        db.session.add(UserRole(user_id=admin_user.id, role_id=admin_role.id))
        company.owner_user_id = admin_user.id

    db.session.commit()
    log_audit(action='CREATE_COMPANY', entity_type='Company', entity_id=str(company.id), company_id=company.id)
    return success_response(company.to_dict(include_stats=True), message="Company registered successfully", status_code=201)


@admin_bp.route('/superadmin/companies/<id>', methods=['PUT', 'PATCH'])
@roles_required('SUPER_ADMIN')
def superadmin_update_company(id):
    company = safe_get(Company, id)
    if not company or company.deleted_at is not None:
        return error_response("Company not found", 404)

    data = request.get_json() or {}
    if 'name' in data:
        name = (data['name'] or '').strip()
        if not name:
            return error_response("Company name cannot be empty", 422)
        company.name = name
    if 'code' in data and data['code']:
        new_code = data['code'].strip().upper()
        if new_code != company.code:
            dup = Company.query.filter(
                Company.id != company.id,
                db.func.lower(Company.code) == new_code.lower(),
                Company.deleted_at.is_(None),
            ).first()
            if dup:
                return error_response(f"Company code '{new_code}' already exists", 409)
            company.code = new_code
    if 'contact_person' in data:
        company.contact_person = (data['contact_person'] or '').strip() or None
    if 'email' in data:
        company.email = (data['email'] or '').strip().lower() or None
    if 'phone' in data:
        company.phone = (data['phone'] or '').strip() or None
    if 'address' in data:
        company.address = (data['address'] or '').strip() or None

    db.session.commit()
    log_audit(action='UPDATE_COMPANY', entity_type='Company', entity_id=str(company.id), company_id=company.id)
    return success_response(company.to_dict(include_stats=True), message="Company details updated")


@admin_bp.route('/superadmin/companies/<id>/status', methods=['PATCH', 'PUT'])
@roles_required('SUPER_ADMIN')
def superadmin_update_company_status(id):
    company = safe_get(Company, id)
    if not company or company.deleted_at is not None:
        return error_response("Company not found", 404)

    data = request.get_json() or {}
    status = (data.get('status') or '').strip().upper()
    if status not in ('ACTIVE', 'INACTIVE', 'SUSPENDED'):
        return error_response("Invalid status. Allowed: ACTIVE, INACTIVE, SUSPENDED", 422)

    old_status = company.status
    company.status = status

    # Revoke active user tokens immediately if company is deactivated or suspended
    if status != 'ACTIVE':
        for u in User.query.filter_by(company_id=company.id, deleted_at=None).all():
            u.token_version = (getattr(u, 'token_version', 1) or 1) + 1

    db.session.commit()
    log_audit(
        action='UPDATE_COMPANY_STATUS',
        entity_type='Company',
        entity_id=str(company.id),
        company_id=company.id,
        old_values={'status': old_status},
        new_values={'status': status},
    )
    return success_response(company.to_dict(include_stats=True), message=f"Company status updated to {status}")


@admin_bp.route('/superadmin/users', methods=['GET'])
@roles_required('SUPER_ADMIN')
def superadmin_list_company_admins():
    """List registered Company Admin users across SaaS companies (never Super Admins)."""
    company_id = safe_uuid(request.args.get('company_id'))
    status = (request.args.get('status') or '').strip().lower()
    search = (request.args.get('search') or '').strip()

    query = (
        User.query.filter(
            User.deleted_at.is_(None),
            User.company_id.isnot(None),
            User.roles.any(Role.code == 'ADMIN'),
            ~User.roles.any(Role.code == 'SUPER_ADMIN'),
        )
    )
    if company_id:
        query = query.filter(User.company_id == company_id)
    if status == 'active':
        query = query.filter(User.is_active.is_(True))
    elif status == 'inactive':
        query = query.filter(User.is_active.is_(False))
    if search:
        s = f'%{search}%'
        query = query.join(Company, User.company_id == Company.id).filter(
            db.or_(
                User.full_name.ilike(s),
                User.email.ilike(s),
                Company.name.ilike(s),
                Company.code.ilike(s),
            )
        )

    admins = query.order_by(User.created_at.desc()).all()
    return success_response([
        {
            'id': str(u.id),
            'full_name': u.full_name,
            'email': u.email,
            'phone': u.phone,
            'company_id': str(u.company_id) if u.company_id else None,
            'company_name': u.company.name if u.company else None,
            'company_code': u.company.code if u.company else None,
            'company_status': u.company.status if u.company else None,
            'is_active': u.is_active,
            'last_login_at': u.last_login_at.isoformat() if u.last_login_at else None,
            'created_at': u.created_at.isoformat() if u.created_at else None,
        }
        for u in admins
    ])


@admin_bp.route('/superadmin/users/<id>/toggle-status', methods=['PATCH', 'POST'])
@roles_required('SUPER_ADMIN')
def superadmin_toggle_company_admin_status(id):
    user = safe_get(User, id)
    if not user or user.deleted_at is not None:
        return error_response("User not found", 404)
    if 'SUPER_ADMIN' in get_user_role_codes(user) or not user.company_id:
        return error_response("Cannot modify platform Super Admin via this endpoint", 403)

    user.is_active = not user.is_active
    if not user.is_active:
        user.token_version = (getattr(user, 'token_version', 1) or 1) + 1
    db.session.commit()
    log_audit(action='TOGGLE_COMPANY_ADMIN', entity_type='User', entity_id=str(user.id), company_id=user.company_id)
    return success_response({'id': str(user.id), 'is_active': user.is_active}, message="Company Admin status updated")


@admin_bp.route('/superadmin/roles', methods=['GET'])
@roles_required('SUPER_ADMIN')
def superadmin_list_roles():
    roles = Role.query.order_by(Role.scope.desc(), Role.name.asc()).all()
    return success_response([r.to_dict() for r in roles])


@admin_bp.route('/superadmin/roles/<id>', methods=['PUT', 'PATCH'])
@roles_required('SUPER_ADMIN')
def superadmin_update_role(id):
    role = safe_get(Role, id)
    if not role:
        return error_response("Role not found", 404)

    data = request.get_json() or {}
    if 'description' in data:
        role.description = (data['description'] or '').strip() or None
    if 'permissions' in data and isinstance(data['permissions'], list):
        role.permissions = [str(p).strip() for p in data['permissions'] if str(p).strip()]

    db.session.commit()
    log_audit(action='UPDATE_ROLE_PERMISSIONS', entity_type='Role', entity_id=str(role.id))
    return success_response(role.to_dict(), message=f"Permissions updated for role {role.code}")


@admin_bp.route('/superadmin/settings', methods=['GET'])
@roles_required('SUPER_ADMIN')
def superadmin_get_settings():
    current_user = getattr(g, 'current_user', None)
    settings_rows = PlatformSetting.query.order_by(PlatformSetting.category.asc(), PlatformSetting.key.asc()).all()
    return success_response({
        'profile': {
            'id': str(current_user.id),
            'full_name': current_user.full_name,
            'email': current_user.email,
            'phone': current_user.phone,
            'last_login_at': current_user.last_login_at.isoformat() if current_user.last_login_at else None,
        },
        'settings': [s.to_dict() for s in settings_rows],
    })


@admin_bp.route('/superadmin/settings', methods=['PUT', 'PATCH'])
@roles_required('SUPER_ADMIN')
def superadmin_update_settings():
    current_user = getattr(g, 'current_user', None)
    data = request.get_json() or {}

    if isinstance(data.get('profile'), dict):
        prof = data['profile']
        if prof.get('full_name'):
            current_user.full_name = str(prof['full_name']).strip()
        if 'phone' in prof:
            current_user.phone = (prof['phone'] or '').strip() or None

    if isinstance(data.get('settings'), dict):
        for k, v in data['settings'].items():
            row = PlatformSetting.query.get(str(k))
            if row:
                row.value = v
                row.updated_by = current_user.id

    db.session.commit()
    log_audit(action='UPDATE_PLATFORM_SETTINGS', entity_type='PlatformSetting', user_id=current_user.id)
    return superadmin_get_settings()


@admin_bp.route('/superadmin/audit-logs', methods=['GET'])
@roles_required('SUPER_ADMIN')
def superadmin_audit_logs():
    """Paginated summary audit activity without exposing tenant operational payloads."""
    try:
        page = max(1, int(request.args.get('page', 1)))
    except ValueError:
        page = 1
    try:
        limit = min(100, max(1, int(request.args.get('limit', 25))))
    except ValueError:
        limit = 25

    action = (request.args.get('action') or '').strip()
    entity_type = (request.args.get('entity_type') or '').strip()
    search = (request.args.get('search') or '').strip()

    query = AuditLog.query

    if action:
        query = query.filter(AuditLog.action.ilike(f'%{action}%'))
    if entity_type:
        query = query.filter(AuditLog.entity_type.ilike(f'%{entity_type}%'))
    if search:
        pattern = f'%{search}%'
        query = query.outerjoin(User, AuditLog.user_id == User.id).filter(
            db.or_(
                AuditLog.action.ilike(pattern),
                AuditLog.entity_type.ilike(pattern),
                User.email.ilike(pattern),
                User.full_name.ilike(pattern),
            )
        )

    total = query.count()
    logs = (
        query.order_by(AuditLog.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return jsonify({
        'status': 'success',
        'data': [
            {
                'id': str(log.id),
                'created_at': log.created_at.isoformat() if log.created_at else None,
                'actor': log.user.full_name if log.user else 'System',
                'action': log.action,
                'entity_type': log.entity_type,
            }
            for log in logs
        ],
        'pagination': {
            'total': total,
            'page': page,
            'limit': limit,
            'pages': max(1, (total + limit - 1) // limit),
        }
    }), 200
