import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID, JSONB
from ..extensions import db


class FieldPermeabilityTest(db.Model):
    """Observation and calculation sheet for Field Permeability Test (IS 5529 Part-1 2013 RA 2019)."""
    __tablename__ = 'field_permeability_tests'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='CASCADE'), nullable=False)

    depth_of_borehole = db.Column(db.String(50))
    depth_of_casing_pipe = db.Column(db.String(50))
    test_section_length = db.Column(db.String(50))
    borehole_diameter = db.Column(db.String(50))
    temperature = db.Column(db.String(50))
    groundwater_level = db.Column(db.String(50))
    remarks = db.Column(db.Text)

    tested_by = db.Column(db.String(150))
    checked_by = db.Column(db.String(150))

    observations = db.Column(JSONB, nullable=False, default=list)

    created_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'borehole_id': str(self.borehole_id),
            'depth_of_borehole': self.depth_of_borehole or '',
            'depth_of_casing_pipe': self.depth_of_casing_pipe or '',
            'test_section_length': self.test_section_length or '',
            'borehole_diameter': self.borehole_diameter or '',
            'temperature': self.temperature or '',
            'groundwater_level': self.groundwater_level or '',
            'remarks': self.remarks or '',
            'tested_by': self.tested_by or '',
            'checked_by': self.checked_by or '',
            'observations': self.observations if isinstance(self.observations, list) else [],
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }
