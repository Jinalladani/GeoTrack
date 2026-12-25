import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID, JSONB
from ..extensions import db


class Company(db.Model):
    """SaaS Customer Organization / Tenant."""
    __tablename__ = 'companies'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = db.Column(db.String(255), nullable=False)
    code = db.Column(db.String(50), unique=True)
    contact_person = db.Column(db.String(150))
    email = db.Column(db.String(255))
    phone = db.Column(db.String(30))
    address = db.Column(db.Text)
    logo_url = db.Column(db.Text)
    status = db.Column(db.String(30), nullable=False, default='ACTIVE')  # ACTIVE, INACTIVE, SUSPENDED
    owner_user_id = db.Column(UUID(as_uuid=True))
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = db.Column(db.DateTime(timezone=True))

    users = db.relationship('User', backref='company', lazy='dynamic')
    clients = db.relationship('Client', backref='company', lazy='dynamic')
    projects = db.relationship('Project', backref='company', lazy='dynamic')

    def to_dict(self, include_stats=False, precomputed_stats=None):
        data = {
            'id': str(self.id),
            'name': self.name,
            'code': self.code,
            'contact_person': self.contact_person,
            'email': self.email,
            'phone': self.phone,
            'address': self.address,
            'logo_url': self.logo_url,
            'status': self.status,
            'is_active': self.status == 'ACTIVE',
            'owner_user_id': str(self.owner_user_id) if self.owner_user_id else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_stats:
            if precomputed_stats is not None:
                data['users_count'] = precomputed_stats.get('users_count', 0)
                data['projects_count'] = precomputed_stats.get('projects_count', 0)
                data['admin_name'] = precomputed_stats.get('admin_name') or self.contact_person or 'Unassigned'
                data['admin_email'] = precomputed_stats.get('admin_email') or self.email
            else:
                from .user import Role, User
                active_users_q = User.query.filter_by(company_id=self.id, deleted_at=None)
                admin_users = active_users_q.filter(User.roles.any(Role.code == 'ADMIN')).order_by(User.created_at.asc()).all()
                data['users_count'] = active_users_q.count()
                data['projects_count'] = self.projects.filter_by(deleted_at=None).count()
                data['admin_name'] = admin_users[0].full_name if admin_users else (self.contact_person or 'Unassigned')
                data['admin_email'] = admin_users[0].email if admin_users else self.email
        return data


class PlatformSetting(db.Model):
    """Global platform configuration managed strictly by Super Admin."""
    __tablename__ = 'platform_settings'

    key = db.Column(db.String(100), primary_key=True)
    value = db.Column(JSONB, nullable=False, default=dict)
    category = db.Column(db.String(50), nullable=False, default='general')
    description = db.Column(db.Text)
    updated_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'key': self.key,
            'value': self.value,
            'category': self.category,
            'description': self.description,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }
