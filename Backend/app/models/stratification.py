import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from ..extensions import db

class SoilRockStratification(db.Model):
    __tablename__ = 'soil_rock_stratifications'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='CASCADE'), nullable=False)
    from_depth = db.Column(db.Numeric(10, 3), nullable=False)
    to_depth = db.Column(db.Numeric(10, 3), nullable=False)
    stratum_title = db.Column(db.String(255))
    description = db.Column(db.Text)
    remarks = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'borehole_id': str(self.borehole_id),
            'from_depth': float(self.from_depth) if self.from_depth is not None else 0.0,
            'to_depth': float(self.to_depth) if self.to_depth is not None else 0.0,
            'thickness': round(float(self.to_depth) - float(self.from_depth), 3) if self.to_depth and self.from_depth else 0.0,
            'stratum_title': self.stratum_title or '',
            'description': self.description or '',
            'remarks': self.remarks or '',
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }
