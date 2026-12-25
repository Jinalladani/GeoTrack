import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from ..extensions import db


class DrillingLayer(db.Model):
    __tablename__ = 'drilling_layers'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='CASCADE'), nullable=False)
    from_depth = db.Column(db.Numeric(10, 3), nullable=False)
    to_depth = db.Column(db.Numeric(10, 3), nullable=False)
    description = db.Column(db.Text)
    colour = db.Column(db.String(100))
    consistency_density = db.Column(db.String(150))
    remarks = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'id': str(self.id),
            'borehole_id': str(self.borehole_id),
            'from_depth': float(self.from_depth) if self.from_depth is not None else 0.0,
            'to_depth': float(self.to_depth) if self.to_depth is not None else 0.0,
            'thickness': round(float(self.to_depth) - float(self.from_depth), 3) if self.to_depth and self.from_depth else 0.0,
            'description': self.description,
            'colour': self.colour,
            'consistency_density': self.consistency_density,
            'stratum_title': self.consistency_density or '',
            'remarks': self.remarks,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class GroundwaterRecord(db.Model):
    __tablename__ = 'groundwater_records'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='CASCADE'), nullable=False)
    measurement_date = db.Column(db.Date, nullable=False)
    water_level = db.Column(db.Numeric(10, 3))
    measurement_method = db.Column(db.String(100))
    remarks = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'id': str(self.id),
            'borehole_id': str(self.borehole_id),
            'measurement_date': self.measurement_date.isoformat() if self.measurement_date else None,
            'water_level': float(self.water_level) if self.water_level is not None else None,
            'measurement_method': self.measurement_method,
            'remarks': self.remarks,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

