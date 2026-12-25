import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from ..extensions import db

class Project(db.Model):
    __tablename__ = 'projects'
    __table_args__ = (
        db.Index(
            'uq_projects_company_code_active',
            'company_id',
            'project_code',
            unique=True,
            postgresql_where=db.text('deleted_at IS NULL')
        ),
    )

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id = db.Column(UUID(as_uuid=True), db.ForeignKey('companies.id', ondelete='CASCADE'))
    project_code = db.Column(db.Text, nullable=False)
    project_name = db.Column(db.Text, nullable=False)
    loi_no = db.Column(db.Text)
    stretch = db.Column(db.Text)
    client_id = db.Column(UUID(as_uuid=True), db.ForeignKey('clients.id', ondelete='RESTRICT'))
    status = db.Column(db.String(30), nullable=False, default='NOT_STARTED')
    location = db.Column(db.Text)
    start_date = db.Column(db.Date)
    end_date = db.Column(db.Date)
    target_boreholes = db.Column(db.Integer)
    description = db.Column(db.Text)
    project_manager_id = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    created_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    updated_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = db.Column(db.DateTime(timezone=True))

    # Relationships
    project_manager = db.relationship('User', foreign_keys=[project_manager_id], backref='managed_projects')
    boreholes = db.relationship('Borehole', backref='project', lazy='dynamic', cascade='all, delete-orphan')
    samples = db.relationship('Sample', backref='project', lazy='dynamic')
    project_users = db.relationship('ProjectUser', backref='project', lazy='dynamic', cascade='all, delete-orphan')
    photos = db.relationship('Photo', backref='project', lazy='dynamic')
    documents = db.relationship('Document', backref='project', lazy='dynamic')

    def to_dict(self, detailed=False):
        data = {
            'id': str(self.id),
            'project_code': self.project_code,
            'code': self.project_code,
            'project_name': self.project_name,
            'name': self.project_name,
            'loi_no': self.loi_no,
            'stretch': self.stretch,
            'client_id': str(self.client_id) if self.client_id else None,
            'client_name': self.client.name if self.client else None,
            'client': self.client.name if self.client else None,
            'status': self.status,
            'location': self.location,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'end_date': self.end_date.isoformat() if self.end_date else None,
            'target_boreholes': self.target_boreholes,
            'description': self.description,
            'project_manager_id': str(self.project_manager_id) if self.project_manager_id else None,
            'project_manager_name': self.project_manager.full_name if self.project_manager else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'deleted_at': self.deleted_at.isoformat() if self.deleted_at else None
        }

        # Calculate progress metrics
        from .borehole import resolve_borehole_status
        active_bhs = self.boreholes.filter_by(deleted_at=None).all()
        total_bh = len(active_bhs)
        resolved_statuses = [resolve_borehole_status(b.start_date, b.end_date, b.status) for b in active_bhs]
        completed_bh = sum(1 for st in resolved_statuses if st == 'COMPLETED')
        in_progress_bh = sum(1 for st in resolved_statuses if st == 'IN_PROGRESS')

        target = self.target_boreholes or total_bh or 1
        progress_pct = round((completed_bh / target) * 100, 1) if target > 0 else 0

        data['total_boreholes'] = total_bh
        data['completed_boreholes'] = completed_bh
        data['in_progress_boreholes'] = in_progress_bh
        data['progress_percent'] = progress_pct
        data['progress'] = progress_pct

        # Assigned Site Managers (active ProjectUser assignments)
        site_managers = []
        site_manager_ids = []
        for pa in self.project_users.filter_by(is_active=True).all():
            if pa.user and not pa.user.deleted_at and pa.user.is_active:
                user_codes = {r.code.upper() for r in (pa.user.roles or [])}
                if pa.assigned_role == 'SITE_MANAGER' or 'SITE_MANAGER' in user_codes:
                    uid_str = str(pa.user.id)
                    if uid_str not in site_manager_ids:
                        site_manager_ids.append(uid_str)
                        site_managers.append({
                            'id': uid_str,
                            'full_name': pa.user.full_name,
                            'name': pa.user.full_name,
                            'email': pa.user.email,
                            'phone': pa.user.phone
                        })
        data['site_managers'] = site_managers
        data['site_manager_ids'] = site_manager_ids

        if detailed:
            data['samples_count'] = self.samples.count()
            data['photos_count'] = self.photos.count()
            data['documents_count'] = self.documents.count()

        return data

class ProjectUser(db.Model):
    __tablename__ = 'project_users'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    user_id = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    assigned_role = db.Column(db.String(50))
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    assigned_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    user = db.relationship('User', backref='project_assignments')

    __table_args__ = (db.UniqueConstraint('project_id', 'user_id', name='uq_project_user'),)

    def to_dict(self):
        return {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'user_id': str(self.user_id),
            'user_name': self.user.full_name if self.user else None,
            'user_email': self.user.email if self.user else None,
            'assigned_role': self.assigned_role,
            'is_active': self.is_active,
            'assigned_at': self.assigned_at.isoformat() if self.assigned_at else None
        }
