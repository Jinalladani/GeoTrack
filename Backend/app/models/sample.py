import uuid
from datetime import datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
# pyrefly: ignore [missing-import]
from ..extensions import db

class Sample(db.Model):
    __tablename__ = 'samples'
    __table_args__ = (
        db.Index(
            'uq_samples_project_code_active',
            'project_id',
            'sample_code',
            unique=True,
            postgresql_where=db.text('deleted_at IS NULL')
        ),
    )

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sample_code = db.Column(db.String(100), nullable=False)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='CASCADE'), nullable=False)
    sample_type = db.Column(db.String(50), nullable=False)
    depth_from = db.Column(db.Numeric(10, 3))
    depth_to = db.Column(db.Numeric(10, 3))
    collected_date = db.Column(db.Date)
    collected_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    received_date = db.Column(db.Date)
    received_by = db.Column(UUID(as_uuid=True), db.ForeignKey('users.id', ondelete='SET NULL'))
    status = db.Column(db.String(30), nullable=False, default='COLLECTED')
    remarks = db.Column(db.Text)
    
    # Geotechnical Borehole Log Fields
    n1 = db.Column(db.String(50))
    n2 = db.Column(db.String(50))
    n3 = db.Column(db.String(50))
    n_value = db.Column(db.String(50))
    tcr = db.Column(db.String(50))
    scr = db.Column(db.String(50))
    rqd = db.Column(db.String(50))
    soil_description = db.Column(db.Text)

    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = db.Column(db.DateTime(timezone=True))

    # Relationships
    collector = db.relationship('User', foreign_keys=[collected_by])
    receiver = db.relationship('User', foreign_keys=[received_by])
    uds_details = db.relationship('UDSSample', backref='sample', uselist=False, cascade='all, delete-orphan')
    rock_core_details = db.relationship('RockCoreSample', backref='sample', uselist=False, cascade='all, delete-orphan')
    photos = db.relationship('Photo', backref='sample', lazy='dynamic')
    documents = db.relationship('Document', backref='sample', lazy='dynamic')

    def to_dict(self):
        depth_str = f"{float(self.depth_from):.1f} - {float(self.depth_to):.1f}" if self.depth_from is not None and self.depth_to is not None else (f"{float(self.depth_from):.1f}" if self.depth_from is not None else "-")
        return {
            'id': str(self.id),
            'sample_code': self.sample_code,
            'sample_id': self.sample_code,
            'project_id': str(self.project_id),
            'project_name': self.project.project_name if self.project else None,
            'borehole_id': str(self.borehole_id),
            'borehole_no': self.borehole.borehole_no if self.borehole else None,
            'bh_no': self.borehole.borehole_no if self.borehole else None,
            'chainage': self.borehole.chainage_text if self.borehole else None,
            'sample_type': self.sample_type,
            'type': self.sample_type,
            'depth_from': float(self.depth_from) if self.depth_from is not None else None,
            'depth_to': float(self.depth_to) if self.depth_to is not None else None,
            'depth': depth_str,
            'collected_date': self.collected_date.isoformat() if self.collected_date else None,
            'collected_by_name': self.collector.full_name if self.collector else None,
            'received_date': self.received_date.isoformat() if self.received_date else None,
            'received_by_name': self.receiver.full_name if self.receiver else None,
            'status': self.status,
            'remarks': self.remarks or '',
            'n1': self.n1 or '-',
            'n2': self.n2 or '-',
            'n3': self.n3 or '-',
            'n_value': self.n_value or '-',
            'tcr': self.tcr or '-',
            'scr': self.scr or '-',
            'rqd': self.rqd or '-',
            'soil_description': self.soil_description or self.remarks or '',
            'uds': self.uds_details.to_dict() if self.uds_details else None,
            'rock_core': self.rock_core_details.to_dict() if self.rock_core_details else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'deleted_at': self.deleted_at.isoformat() if self.deleted_at else None
        }

class UDSSample(db.Model):
    __tablename__ = 'uds_samples'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sample_id = db.Column(UUID(as_uuid=True), db.ForeignKey('samples.id', ondelete='CASCADE'), nullable=False, unique=True)
    length_mm = db.Column(db.Numeric(10, 3))
    diameter_mm = db.Column(db.Numeric(10, 3))
    recovery_percent = db.Column(db.Numeric(5, 2))
    sample_condition = db.Column(db.String(100))
    remarks = db.Column(db.Text)

    def to_dict(self):
        return {
            'id': str(self.id),
            'sample_id': str(self.sample_id),
            'length_mm': float(self.length_mm) if self.length_mm is not None else None,
            'diameter_mm': float(self.diameter_mm) if self.diameter_mm is not None else None,
            'recovery_percent': float(self.recovery_percent) if self.recovery_percent is not None else None,
            'sample_condition': self.sample_condition,
            'remarks': self.remarks
        }

class RockCoreSample(db.Model):
    __tablename__ = 'rock_core_samples'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sample_id = db.Column(UUID(as_uuid=True), db.ForeignKey('samples.id', ondelete='CASCADE'), nullable=False, unique=True)
    core_length = db.Column(db.Numeric(10, 3))
    recovery_percent = db.Column(db.Numeric(5, 2))
    rqd_percent = db.Column(db.Numeric(5, 2))
    rock_type = db.Column(db.String(150))
    weathering = db.Column(db.String(150))
    fracture_description = db.Column(db.Text)
    remarks = db.Column(db.Text)

    def to_dict(self):
        return {
            'id': str(self.id),
            'sample_id': str(self.sample_id),
            'core_length': float(self.core_length) if self.core_length is not None else None,
            'recovery_percent': float(self.recovery_percent) if self.recovery_percent is not None else None,
            'rqd_percent': float(self.rqd_percent) if self.rqd_percent is not None else None,
            'rock_type': self.rock_type,
            'weathering': self.weathering,
            'fracture_description': self.fracture_description,
            'remarks': self.remarks
        }

class SPTRecord(db.Model):
    __tablename__ = 'spt_records'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_id = db.Column(UUID(as_uuid=True), db.ForeignKey('boreholes.id', ondelete='CASCADE'), nullable=False)
    test_date = db.Column(db.Date, nullable=False)
    depth = db.Column(db.Numeric(10, 3), nullable=False)
    seating_blow = db.Column(db.Integer)
    blow_1 = db.Column(db.Integer)
    blow_2 = db.Column(db.Integer)
    blow_3 = db.Column(db.Integer)
    n_value = db.Column(db.Integer)
    correction_factor = db.Column(db.Numeric(10, 4))
    n60 = db.Column(db.Numeric(10, 3))
    remarks = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    def to_dict(self):
        return {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'borehole_id': str(self.borehole_id),
            'borehole_no': self.borehole.borehole_no if self.borehole else None,
            'test_date': self.test_date.isoformat() if self.test_date else None,
            'depth': float(self.depth) if self.depth is not None else 0.0,
            'seating_blow': self.seating_blow,
            'blow_1': self.blow_1,
            'blow_2': self.blow_2,
            'blow_3': self.blow_3,
            'n_value': self.n_value,
            'correction_factor': float(self.correction_factor) if self.correction_factor is not None else 1.0,
            'n60': float(self.n60) if self.n60 is not None else self.n_value,
            'remarks': self.remarks,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
