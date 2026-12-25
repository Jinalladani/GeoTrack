"""Idempotent seed script creating Super Admin, a Demo SaaS Company, all demo role users, and default Test Catalog items."""

from app import create_app
from app.extensions import db
from app.models.company import Company, PlatformSetting
from app.models.user import User, Role, UserRole
from app.models.project import Project, ProjectUser
from app.utils.auth import hash_password
from run_migrations import run_migrations


ROLE_DEFINITIONS = [
    (
        'SUPER_ADMIN',
        'Super Admin',
        'PLATFORM',
        'Platform owner with access exclusively to SaaS management console',
        ['platform.dashboard', 'platform.companies.manage', 'platform.admins.manage', 'platform.subscriptions.view', 'platform.roles.manage', 'platform.settings.manage'],
    ),
    (
        'ADMIN',
        'Admin',
        'COMPANY',
        'Company Admin with full operational and employee management access for their company',
        ['company.dashboard', 'company.projects.manage', 'company.clients.manage', 'company.boreholes.manage', 'company.samples.manage', 'company.media.manage', 'company.users.manage'],
    ),
    (
        'MANAGER',
        'Manager',
        'COMPANY',
        'Company Manager with full operational and team management access for their company',
        ['company.dashboard', 'company.projects.manage', 'company.clients.manage', 'company.boreholes.manage', 'company.samples.manage', 'company.media.manage', 'company.users.manage'],
    ),
    (
        'ENGINEER',
        'Engineer',
        'COMPANY',
        'Company Engineer with access across operational modules without user management',
        ['company.dashboard', 'company.projects.manage', 'company.clients.manage', 'company.boreholes.manage', 'company.samples.manage', 'company.media.manage'],
    ),
    (
        'SITE_MANAGER',
        'Site Manager',
        'COMPANY',
        'Assigned project field access: Dashboard, assigned Projects, Boreholes, and Logs',
        ['company.dashboard', 'company.projects.assigned', 'company.boreholes.assigned', 'company.samples.assigned', 'company.media.assigned'],
    ),
]

DEMO_USERS = [
    {
        'full_name': 'Platform Super Admin',
        'email': 'superadmin@geotrack.com',
        'phone': '+91 9800000001',
        'password': 'SuperAdmin@123',
        'role_code': 'SUPER_ADMIN',
        'company_scoped': False,
    },
    {
        'full_name': 'Demo Company Admin',
        'email': 'admin@geotrack.com',
        'phone': '+91 9800000002',
        'password': 'Admin@123',
        'role_code': 'ADMIN',
        'company_scoped': True,
    },
    {
        'full_name': 'Demo Manager',
        'email': 'manager@geotrack.com',
        'phone': '+91 9800000003',
        'password': 'Manager@123',
        'role_code': 'MANAGER',
        'company_scoped': True,
    },
    {
        'full_name': 'Demo Engineer',
        'email': 'engineer@geotrack.com',
        'phone': '+91 9800000004',
        'password': 'Engineer@123',
        'role_code': 'ENGINEER',
        'company_scoped': True,
    },
    {
        'full_name': 'Demo Site Manager',
        'email': 'sitemanager@geotrack.com',
        'phone': '+91 9800000005',
        'password': 'SiteManager@123',
        'role_code': 'SITE_MANAGER',
        'company_scoped': True,
    },
]

DEFAULT_SETTINGS = [
    ('app_name', 'GeoTrack SaaS', 'general', 'Public platform display name'),
    ('support_email', 'support@geotrack.com', 'general', 'Platform owner support email'),
    ('maintenance_mode', False, 'general', 'Maintenance banner toggle'),
    ('enforce_strong_passwords', True, 'security', 'Require 8+ chars with upper, lower, and numeric characters'),
    ('session_timeout_hours', 24, 'security', 'JWT access token lifetime in hours'),
]


def seed():
    run_migrations()
    app = create_app()
    with app.app_context():
        role_map = {}
        for code, name, scope, desc, perms in ROLE_DEFINITIONS:
            role = Role.query.filter_by(code=code).first()
            if not role:
                role = Role(code=code, name=name, scope=scope, description=desc, permissions=perms)
                db.session.add(role)
                db.session.flush()
            else:
                role.name = name
                role.scope = scope
                role.description = desc
                role.permissions = perms
            role_map[code] = role

        demo_company = Company.query.filter(
            Company.deleted_at.is_(None),
            db.func.lower(Company.code) == 'demo-geo'
        ).first()
        if not demo_company:
            demo_company = Company.query.filter(Company.deleted_at.is_(None)).order_by(Company.created_at.asc()).first()
        if not demo_company:
            demo_company = Company(
                name='GeoTrack Demo Engineering Pvt. Ltd.',
                code='DEMO-GEO',
                contact_person='Demo Company Admin',
                email='admin@geotrack.com',
                phone='+91 9800000002',
                address='Ahmedabad, Gujarat',
                status='ACTIVE',
            )
            db.session.add(demo_company)
            db.session.flush()
            print(f"[CREATED COMPANY] {demo_company.name} ({demo_company.code})")

        site_manager_user = None
        company_admin_user = None
        for spec in DEMO_USERS:
            user = User.query.filter(db.func.lower(User.email) == spec['email'].lower()).first()
            target_company_id = demo_company.id if spec['company_scoped'] else None
            if not user:
                user = User(
                    company_id=target_company_id,
                    full_name=spec['full_name'],
                    email=spec['email'],
                    phone=spec['phone'],
                    password_hash=hash_password(spec['password']),
                    is_active=True,
                    token_version=1,
                )
                db.session.add(user)
                db.session.flush()
                print(f"[CREATED] {spec['role_code']}: {spec['email']} / {spec['password']}")
            else:
                user.company_id = target_company_id
                user.full_name = spec['full_name']
                user.phone = spec['phone']
                user.password_hash = hash_password(spec['password'])
                user.is_active = True
                user.deleted_at = None
                print(f"[UPDATED] {spec['role_code']}: {spec['email']} / {spec['password']}")

            target_role = role_map[spec['role_code']]
            UserRole.query.filter_by(user_id=user.id).delete()
            db.session.add(UserRole(user_id=user.id, role_id=target_role.id))

            if spec['role_code'] == 'ADMIN':
                company_admin_user = user
            if spec['role_code'] == 'SITE_MANAGER':
                site_manager_user = user

        if company_admin_user and not demo_company.owner_user_id:
            demo_company.owner_user_id = company_admin_user.id

        if site_manager_user:
            has_assignment = ProjectUser.query.filter_by(user_id=site_manager_user.id, is_active=True).first()
            if not has_assignment:
                first_project = Project.query.filter(
                    Project.deleted_at.is_(None),
                    Project.company_id == demo_company.id,
                ).order_by(Project.created_at.desc()).first()
                if first_project:
                    db.session.add(ProjectUser(
                        project_id=first_project.id,
                        user_id=site_manager_user.id,
                        assigned_role='SITE_MANAGER',
                        is_active=True,
                    ))
                    print(f"[ASSIGNED] Site Manager linked to project {first_project.project_code}")

        # Second Demo SaaS Company for multi-company & Super Admin verification
        second_company = Company.query.filter(
            Company.deleted_at.is_(None),
            db.func.lower(Company.code) == 'horizon'
        ).first()
        if not second_company:
            second_company = Company(
                name='Horizon Infra Geotech Pvt. Ltd.',
                code='HORIZON',
                contact_person='Rohan Mehta',
                email='info@horizongeo.com',
                phone='+91 9800000010',
                address='Mumbai, Maharashtra',
                status='ACTIVE',
            )
            db.session.add(second_company)
            db.session.flush()
            print(f"[CREATED COMPANY] {second_company.name} ({second_company.code})")

        second_admin = User.query.filter(db.func.lower(User.email) == 'admin@horizongeo.com').first()
        if not second_admin:
            second_admin = User(
                company_id=second_company.id,
                full_name='Rohan Mehta (Horizon Admin)',
                email='admin@horizongeo.com',
                phone='+91 9800000010',
                password_hash=hash_password('Horizon@123'),
                is_active=True,
                token_version=1,
            )
            db.session.add(second_admin)
            db.session.flush()
            UserRole.query.filter_by(user_id=second_admin.id).delete()
            db.session.add(UserRole(user_id=second_admin.id, role_id=role_map['ADMIN'].id))
            second_company.owner_user_id = second_admin.id
            print("[CREATED] COMPANY_2_ADMIN: admin@horizongeo.com / Horizon@123")
        else:
            second_admin.company_id = second_company.id
            second_admin.password_hash = hash_password('Horizon@123')
            second_admin.is_active = True
            second_admin.deleted_at = None
            UserRole.query.filter_by(user_id=second_admin.id).delete()
            db.session.add(UserRole(user_id=second_admin.id, role_id=role_map['ADMIN'].id))
            if not second_company.owner_user_id:
                second_company.owner_user_id = second_admin.id

        for key, val, cat, desc in DEFAULT_SETTINGS:
            if not PlatformSetting.query.get(key):
                db.session.add(PlatformSetting(key=key, value=val, category=cat, description=desc))

        db.session.commit()
        print("[DONE] Roles, demo company & users synced.")


if __name__ == '__main__':
    seed()
