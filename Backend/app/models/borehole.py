import uuid
from datetime import date, datetime, timezone
from sqlalchemy.dialects.postgresql import UUID
from ..extensions import db


def _coerce_to_date(val):
    if val is None or val == '':
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    try:
        return datetime.strptime(str(val)[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return None


def resolve_borehole_status(start_date, end_date, current_status=None):
    """
    Determine borehole status from Start Date and End Date (not drilling depth):
    - Preserve manual DELAYED / ON_HOLD flags when explicitly set.
    - If End Date < today => COMPLETED.
    - Else if Start Date is set:
        - Start Date > today => NOT_STARTED
        - Start Date <= today => IN_PROGRESS
    - Else fallback to valid current_status or NOT_STARTED.
    """
    norm = (current_status or 'NOT_STARTED').strip().upper().replace(' ', '_')
    if norm in ('DELAYED', 'ON_HOLD'):
        return norm

    s_date = _coerce_to_date(start_date)
    e_date = _coerce_to_date(end_date)
    today = date.today()

    if e_date is not None and e_date < today:
        return 'COMPLETED'
    if s_date is not None:
        if s_date > today:
            return 'NOT_STARTED'
        return 'IN_PROGRESS'

    return norm if norm in ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED') else 'NOT_STARTED'

class Borehole(db.Model):
    __tablename__ = 'boreholes'

    id = db.Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    project_id = db.Column(UUID(as_uuid=True), db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False)
    borehole_no = db.Column(db.String(100), nullable=False)
    chainage_text = db.Column(db.String(50))
    chainage_value = db.Column(db.Numeric(12, 3))
    latitude = db.Column(db.Numeric(10, 7))
    longitude = db.Column(db.Numeric(10, 7))
    rl = db.Column(db.Numeric(10, 3))
    location_type = db.Column(db.String(100))
    planned_depth = db.Column(db.Numeric(10, 3))
    actual_depth = db.Column(db.Numeric(10, 3), default=0)
    status = db.Column(db.String(30), nullable=False, default='NOT_STARTED')
    drilling_contractor = db.Column(db.String(255))
    remarks = db.Column(db.Text)

    # PDF & RFI Generation Metadata (Matching Python Software schema)
    structure_location = db.Column(db.String(255))
    borehole_dia = db.Column(db.String(50))
    drilling_method = db.Column(db.String(100))
    drilling_date = db.Column(db.String(100))
    operator_name = db.Column(db.String(100))
    rig_and_operator = db.Column(db.String(150))
    water_level_depth = db.Column(db.String(50))
    gw_initial = db.Column(db.String(50))
    gw_during = db.Column(db.String(50))
    gw_final = db.Column(db.String(50))
    logged_by = db.Column(db.String(100))
    logged_by_desig = db.Column(db.String(100))
    logged_by_date = db.Column(db.String(50))
    checked_by = db.Column(db.String(100))
    checked_by_desig = db.Column(db.String(100))
    checked_by_date = db.Column(db.String(50))
    rfi_date = db.Column(db.String(50))
    inspection_date_time = db.Column(db.String(100))
    rfi_prepared_by = db.Column(db.String(100))
    rfi_designation = db.Column(db.String(100))
    general_remarks_1 = db.Column(db.Text)
    general_remarks_2 = db.Column(db.Text)
    general_remarks_3 = db.Column(db.Text)
    general_remarks_4 = db.Column(db.Text)

    start_date = db.Column(db.Date)
    end_date = db.Column(db.Date)

    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
    deleted_at = db.Column(db.DateTime(timezone=True))

    __table_args__ = (db.UniqueConstraint('project_id', 'borehole_no', name='uq_project_borehole_no'),)

    # Relationships
    drilling_layers = db.relationship('DrillingLayer', backref='borehole', lazy='dynamic', cascade='all, delete-orphan')
    groundwater_records = db.relationship('GroundwaterRecord', backref='borehole', lazy='dynamic', cascade='all, delete-orphan')
    spt_records = db.relationship('SPTRecord', backref='borehole', lazy='dynamic', cascade='all, delete-orphan')
    samples = db.relationship('Sample', backref='borehole', lazy='dynamic', cascade='all, delete-orphan')
    photos = db.relationship('Photo', backref='borehole', lazy='dynamic')
    documents = db.relationship('Document', backref='borehole', lazy='dynamic')

    def recalculate_actual_depth(self):
        """
        Recalculates the borehole's actual depth based on the last entry
        of SPT and UDS samples, SPT records, and drilling logs.
        Whatever the last entry is, that much drilling has taken place.
        """
        depths = []
        last_sample_type = None
        max_sample_depth = -1.0

        # 1. Samples (SPT, UDS, Rock Core, etc.) - Only active (non-deleted) samples!
        for s in self.samples.filter_by(deleted_at=None).all():
            d = None
            if s.depth_to is not None:
                try:
                    d = float(s.depth_to)
                except (ValueError, TypeError):
                    pass
            elif s.depth_from is not None:
                try:
                    d = float(s.depth_from)
                except (ValueError, TypeError):
                    pass

            if d is not None and d > 0:
                depths.append(d)
                if d > max_sample_depth:
                    max_sample_depth = d
                    last_sample_type = (s.sample_type or 'SPT').upper()

        # 2. SPT records
        for spt in self.spt_records.all():
            if spt.depth is not None:
                try:
                    d = float(spt.depth)
                    if d > 0:
                        depths.append(d)
                        if d > max_sample_depth:
                            max_sample_depth = d
                            last_sample_type = 'SPT'
                except (ValueError, TypeError):
                    pass

        # Calculate depth from the latest/deepest entry
        if depths:
            max_depth = max(depths)
            self.actual_depth = round(max_depth, 3)
        else:
            self.actual_depth = 0.0

        # Keep status synchronized strictly with Start Date / End Date (not depth)
        self.sync_status_from_dates()

        return self.actual_depth

    def sync_status_from_dates(self):
        self.status = resolve_borehole_status(self.start_date, self.end_date, self.status)
        return self.status

    def to_dict(self, detailed=False):
        planned = float(self.planned_depth) if self.planned_depth is not None else 0.0
        actual = float(self.actual_depth) if self.actual_depth is not None else 0.0
        progress_pct = round((actual / planned * 100), 1) if planned > 0 else 0.0

        data = {
            'id': str(self.id),
            'project_id': str(self.project_id),
            'project_name': self.project.project_name if self.project else None,
            'project_code': self.project.project_code if self.project else None,
            'borehole_no': self.borehole_no,
            'bh_no': self.borehole_no,
            'chainage_text': self.chainage_text,
            'chainage': self.chainage_text or (f"Ch {self.chainage_value}" if self.chainage_value else "-"),
            'chainage_value': float(self.chainage_value) if self.chainage_value is not None else None,
            'latitude': float(self.latitude) if self.latitude is not None else None,
            'longitude': float(self.longitude) if self.longitude is not None else None,
            'rl': float(self.rl) if self.rl is not None else None,
            'location_type': self.location_type,
            'planned_depth': planned,
            'actual_depth': actual,
            'progress_percent': min(100.0, progress_pct),
            'progress': min(100.0, progress_pct),
            'status': resolve_borehole_status(self.start_date, self.end_date, self.status),
            'drilling_contractor': self.drilling_contractor,
            'driller_name': self.drilling_contractor,
            'remarks': self.remarks,
            'structure_location': self.structure_location or '',
            'borehole_dia': self.borehole_dia or '',
            'drilling_method': self.drilling_method or '',
            'drilling_date': self.drilling_date or '',
            'operator_name': self.operator_name or '',
            'rig_and_operator': self.rig_and_operator or self.operator_name or '',
            'water_level_depth': self.water_level_depth or '',
            'gw_initial': self.gw_initial or '',
            'gw_during': self.gw_during or '',
            'gw_final': self.gw_final or '',
            'logged_by': self.logged_by or '',
            'logged_by_desig': self.logged_by_desig or '',
            'logged_by_date': self.logged_by_date or '',
            'checked_by': self.checked_by or '',
            'checked_by_desig': self.checked_by_desig or '',
            'checked_by_date': self.checked_by_date or '',
            'rfi_date': self.rfi_date or '',
            'inspection_date_time': self.inspection_date_time or '',
            'rfi_prepared_by': self.rfi_prepared_by or '',
            'rfi_designation': self.rfi_designation or '',
            'general_remarks_1': self.general_remarks_1 or '',
            'general_remarks_2': self.general_remarks_2 or '',
            'general_remarks_3': self.general_remarks_3 or '',
            'general_remarks_4': self.general_remarks_4 or '',
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'end_date': self.end_date.isoformat() if self.end_date else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

        if detailed:
            data['spt_count'] = self.spt_records.count()
            data['samples_count'] = self.samples.count()
            data['layers_count'] = self.drilling_layers.count()
            data['photos_count'] = self.photos.count()

        return data
