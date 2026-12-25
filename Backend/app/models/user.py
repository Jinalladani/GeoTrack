import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID, JSONB
from ..extensions import db

class Role(db.Model):
    __tablename__ = 'roles'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = db.Column(db.String(50), nullable=False, unique=True)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text)
    scope = db.Column(db.String(20), nullable=False, default='COMPANY')  # PLATFORM | COMPANY
    permissions = db.Column(JSONB, nullable=False, default=list)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'id': str(self.id),
            'code': self.code,
            'name': self.name,
            'description': self.description,
            'scope': self.scope,
            'permissions': self.permissions if isinstance(self.permissions, list) else [],
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id = db.Column(UUID(as_uuid=True), db.ForeignKey('companies.id', ondelete='RESTRICT'))
    full_name = db.Column(db.String(150), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True)
    phone = db.Column(db.String(30))
    password_hash = db.Column(db.Text)
    avatar_url = db.Column(db.Text)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    token_version = db.Column(db.Integer, default=1, nullable=False)
    last_login_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = db.Column(db.DateTime(timezone=True))

    # Relationships
    roles = db.relationship('Role', secondary='user_roles', backref=db.backref('users', lazy='dynamic'))

    def to_dict(self, include_roles=True, include_projects=False):
        data = {
            'id': str(self.id),
            'company_id': str(self.company_id) if self.company_id else None,
            'company_name': self.company.name if getattr(self, 'company', None) else None,
            'company_status': self.company.status if getattr(self, 'company', None) else None,
            'full_name': self.full_name,
            'name': self.full_name,
            'email': self.email,
            'phone': self.phone,
            'mobile': self.phone,
            'avatar_url': self.avatar_url,
            'avatar': "".join([part[0] for part in self.full_name.split() if part][:2]).upper() if self.full_name else 'US',
            'is_active': self.is_active,
            'status': 'Active' if self.is_active else 'Inactive',
            'last_login_at': self.last_login_at.isoformat() if self.last_login_at else None,
            'lastActive': self.last_login_at.strftime('%Y-%m-%d %H:%M') if self.last_login_at else 'Never',
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'deleted_at': self.deleted_at.isoformat() if self.deleted_at else None
        }
        if include_roles:
            data['roles'] = [r.code for r in self.roles]
            data['role'] = self.roles[0].code if self.roles else 'VIEWER'
            data['role_name'] = self.roles[0].name if self.roles else 'Viewer'
            data['role_scope'] = self.roles[0].scope if self.roles else 'COMPANY'

        # Project access summary
        assigned = []
        if hasattr(self, 'project_assignments'):
            for pa in self.project_assignments:
                if pa.is_active and pa.project and not pa.project.deleted_at:
                    assigned.append(pa.project.project_name or pa.project.project_code)
        
        data['projectAccess'] = ", ".join(assigned) if assigned else 'All Projects' if (self.roles and self.roles[0].code in ('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'ENGINEER')) else 'Unassigned'
        data['assigned_projects_count'] = len(assigned)

        if include_projects and hasattr(self, 'project_assignments'):
            data['projects'] = [
                {
                    'id': str(pa.project.id),
                    'code': pa.project.project_code,
                    'name': pa.project.project_name,
                    'role': pa.assigned_role
                }
                for pa in self.project_assignments if pa.project and not pa.project.deleted_at
            ]

        return data

class UserRole(db.Model):
    __tablename__ = 'user_roles'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    role_id = db.Column(UUID(as_uuid=True), db.ForeignKey('roles.id', ondelete='RESTRICT'), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (db.UniqueConstraint('user_id', 'role_id', name='uq_user_role'),)
