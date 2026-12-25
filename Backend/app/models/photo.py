import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from ..extensions import db

class Photo(db.Model):
    __tablename__ = 'photos'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='SET NULL'))
    sample_id = db.Column(UUID(as_uuid=True), db.ForeignKey('samples.id', ondelete='SET NULL'))
    category = db.Column(db.String(50))
    file_name = db.Column(db.String(255))
    file_url = db.Column(db.Text)
    thumbnail_url = db.Column(db.Text)
    captured_at = db.Column(db.DateTime(timezone=True))
    uploaded_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    latitude = db.Column(db.Numeric(10, 7))
    longitude = db.Column(db.Numeric(10, 7))
    depth = db.Column(db.Numeric(10, 3))
    description = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    uploader = db.relationship('User', foreign_keys=[uploaded_by])

    def to_dict(self):
        url = self.file_url or ''
        thumb = self.thumbnail_url or self.file_url or ''
        try:
            from flask import request
            if request and hasattr(request, 'host_url'):
                base = request.host_url.rstrip('/')
                if url.startswith('/'):
                    url = f"{base}{url}"
                if thumb.startswith('/'):
                    thumb = f"{base}{thumb}"
        except Exception:
            pass

        return {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'project_name': self.project.project_name if self.project else None,
            'borehole_id': str(self.borehole_id) if self.borehole_id else None,
            'borehole_no': self.borehole.borehole_no if self.borehole else None,
            'bh_no': self.borehole.borehole_no if self.borehole else None,
            'sample_id': str(self.sample_id) if self.sample_id else None,
            'category': self.category,
            'file_name': self.file_name,
            'file_url': url,
            'thumbnail_url': thumb,
            'captured_at': self.captured_at.isoformat() if self.captured_at else None,
            'uploaded_by_name': self.uploader.full_name if self.uploader else None,
            'latitude': float(self.latitude) if self.latitude is not None else None,
            'longitude': float(self.longitude) if self.longitude is not None else None,
            'depth': float(self.depth) if self.depth is not None else None,
            'description': self.description,
            'title': self.description or self.file_name,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

class Document(db.Model):
    __tablename__ = 'documents'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='SET NULL'))
    sample_id = db.Column(UUID(as_uuid=True), db.ForeignKey('samples.id', ondelete='SET NULL'))
    document_type = db.Column(db.String(100))
    file_name = db.Column(db.String(255))
    file_url = db.Column(db.Text)
    uploaded_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    uploader = db.relationship('User', foreign_keys=[uploaded_by])

    def to_dict(self):
        url = self.file_url or ''
        try:
            from flask import request
            if request and hasattr(request, 'host_url') and url.startswith('/'):
                url = f"{request.host_url.rstrip('/')}{url}"
        except Exception:
            pass

        return {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'project_name': self.project.project_name if self.project else None,
            'borehole_id': str(self.borehole_id) if self.borehole_id else None,
            'borehole_no': self.borehole.borehole_no if self.borehole else None,
            'document_type': self.document_type,
            'file_name': self.file_name,
            'file_url': url,
            'uploaded_by_name': self.uploader.full_name if self.uploader else None,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
