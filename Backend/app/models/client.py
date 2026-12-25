import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from ..extensions import db

class Client(db.Model):
    __tablename__ = 'clients'
    __table_args__ = (
        db.Index(
            'uq_clients_company_code_active',
            'company_id',
            'code',
            unique=True,
            postgresql_where=db.text('deleted_at IS NULL AND code IS NOT NULL')
        ),
    )

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id = db.Column(UUID(as_uuid=True), db.ForeignKey('companies.id', ondelete='CASCADE'))
    code = db.Column(db.String(50))
    name = db.Column(db.String(255), nullable=False)
    contact_person = db.Column(db.String(150))
    email = db.Column(db.String(255))
    phone = db.Column(db.String(30))
    address = db.Column(db.Text)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = db.Column(db.DateTime(timezone=True))

    # Relationships
    projects = db.relationship('Project', backref='client', lazy='dynamic')

    def to_dict(self, include_projects=False):
        project_count = self.projects.filter_by(deleted_at=None).count() if hasattr(self, 'projects') else 0
        data = {
            'id': str(self.id),
            'code': self.code,
            'name': self.name,
            'contact_person': self.contact_person,
            'email': self.email,
            'phone': self.phone,
            'address': self.address,
            'is_active': self.is_active,
            'projects_count': project_count,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'deleted_at': self.deleted_at.isoformat() if self.deleted_at else None
        }
        if include_projects:
            data['projects'] = [
                {
                    'id': str(p.id),
                    'project_code': p.project_code,
                    'project_name': p.project_name,
                    'status': p.status,
                    'location': p.location
                } for p in self.projects.filter_by(deleted_at=None).all()
            ]
        return data
