import React, { useState, useEffect } from 'react';
import { Drawer } from '../../components/ui/Drawer';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useApp } from '../../context/AppContext';
import { UploadCloud, FileSpreadsheet, Download, CheckCircle2 } from 'lucide-react';
import { isSiteManagerOnly } from '../../utils/rbac';
import { getBoreholeStatusFromDates } from '../../utils/boreholeProgress';

export const AddBoreholeDrawer = ({
  isOpen,
  onClose,
  defaultProjectId = '',
  isProjectLocked = false
}) => {
  const { addBorehole, projects } = useApp();

  const [formData, setFormData] = useState({
    bhNo: '',
    projectId: defaultProjectId || '',
    chainage: '',
    startDate: '',
    endDate: '',
    latitude: '',
    longitude: '',
    rl: '',
    locationType: '',
    plannedDepth: '',
    status: 'NOT_STARTED',
    remarks: ''
  });

  const [errors, setErrors] = useState({});

  // Reset form when drawer opens
  useEffect(() => {
    if (isOpen) {
      setFormData({
        bhNo: '',
        projectId: defaultProjectId || '',
        chainage: '',
        startDate: '',
        endDate: '',
        latitude: '',
        longitude: '',
        rl: '',
        locationType: '',
        plannedDepth: '',
        status: 'NOT_STARTED',
        remarks: ''
      });
      setErrors({});
    }
  }, [isOpen, defaultProjectId]);

  const validate = () => {
    const errs = {};
    if (!formData.bhNo.trim()) errs.bhNo = 'Borehole Number is required (e.g. BH-004)';
    if (!formData.projectId) errs.projectId = 'Please select a Project';
    if (!formData.chainage.trim()) errs.chainage = 'Chainage is required (e.g. 0+450)';
    if (!formData.plannedDepth || parseFloat(formData.plannedDepth) <= 0) {
      errs.plannedDepth = 'Planned depth must be greater than 0';
    }
    if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
      errs.endDate = 'End date cannot be earlier than start date';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    try {
      await addBorehole({
        ...formData,
        status: getBoreholeStatusFromDates({
          start_date: formData.startDate,
          end_date: formData.endDate,
          status: formData.status
        })
      });
      onClose();
    } catch {
      // Error toast is handled by addBorehole in AppContext
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Add New Borehole"
      subtitle={isProjectLocked ? "Add borehole to current project" : "Define coordinates, schedule and planned depth"}
      width="w-full max-w-[520px]"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} loading={isSubmitting}>
            Save Borehole
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Project Selection Dropdown */}
        <Select
          label="Project"
          required
          placeholder="-- Select Project --"
          value={formData.projectId}
          disabled={isProjectLocked}
          onChange={(e) => {
            if (!isProjectLocked) {
              setFormData({ ...formData, projectId: e.target.value });
            }
          }}
          options={(projects || []).map((p) => ({
            value: p.id,
            label: p.project_name || p.name || p.project_code || 'Project'
          }))}
          error={errors.projectId}
          helperText={isProjectLocked ? "Project is fixed to this project details view" : undefined}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Borehole Number"
            required
            placeholder="e.g. BH-021"
            value={formData.bhNo}
            onChange={(e) => setFormData({ ...formData, bhNo: e.target.value.toUpperCase() })}
            error={errors.bhNo}
          />

          <Input
            label="Chainage Station"
            required
            placeholder="e.g. 0+750"
            value={formData.chainage}
            onChange={(e) => setFormData({ ...formData, chainage: e.target.value })}
            error={errors.chainage}
          />
        </div>

        {/* Start Date and End Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Borehole Start Date"
            type="date"
            value={formData.startDate}
            onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
            error={errors.startDate}
          />

          <Input
            label="Borehole End Date"
            type="date"
            value={formData.endDate}
            onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
            error={errors.endDate}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Latitude"
            placeholder="e.g. 23.0270"
            value={formData.latitude}
            onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
          />

          <Input
            label="Longitude"
            placeholder="e.g. 72.5660"
            value={formData.longitude}
            onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Ground RL (Reduced Level)"
            suffix="m"
            placeholder="e.g. 55.50"
            value={formData.rl}
            onChange={(e) => setFormData({ ...formData, rl: e.target.value })}
          />

          <Input
            label="Planned Termination Depth"
            type="number"
            required
            suffix="m"
            placeholder="e.g. 25.0"
            value={formData.plannedDepth}
            onChange={(e) => setFormData({ ...formData, plannedDepth: e.target.value })}
            error={errors.plannedDepth}
          />
        </div>

        <Select
          label="Location / Structure Type"
          placeholder="Select Location Type"
          value={formData.locationType}
          onChange={(e) => setFormData({ ...formData, locationType: e.target.value })}
          options={[
            'Pier Location',
            'Bridge Abutment',
            'Embankment Section',
            'Culvert Location',
            'Underground Station Box',
            'Retaining Wall',
            'Ground'
          ]}
        />

        <Select
          label="Initial Status"
          value={formData.status}
          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          options={['NOT_STARTED', 'IN_PROGRESS', 'DELAYED', 'ON_HOLD', 'COMPLETED']}
        />

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Remarks (Optional)</label>
          <textarea
            rows={2}
            placeholder="Additional notes or specifications..."
            value={formData.remarks}
            onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>
      </form>
    </Drawer>
  );
};

export const EditBoreholeDrawer = ({
  isOpen,
  onClose,
  borehole = null,
  isProjectLocked = false,
  defaultProjectId = '',
  onSuccess
}) => {
  const { updateBorehole, projects, currentUser } = useApp();
  const siteManagerOnly = isSiteManagerOnly(currentUser);

  const [formData, setFormData] = useState({
    bhNo: '',
    projectId: '',
    chainage: '',
    startDate: '',
    endDate: '',
    latitude: '',
    longitude: '',
    rl: '',
    locationType: '',
    plannedDepth: '',
    actualDepth: '',
    status: 'NOT_STARTED',
    siteManager: '',
    remarks: ''
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && borehole) {
      setFormData({
        bhNo: borehole.borehole_no || borehole.bhNo || borehole.bh_no || '',
        projectId: borehole.project_id || borehole.projectId || defaultProjectId || '',
        chainage: borehole.chainage_text || borehole.chainage || '',
        startDate: borehole.start_date ? String(borehole.start_date).slice(0, 10) : '',
        endDate: borehole.end_date ? String(borehole.end_date).slice(0, 10) : '',
        latitude: borehole.latitude !== null && borehole.latitude !== undefined ? String(borehole.latitude) : '',
        longitude: borehole.longitude !== null && borehole.longitude !== undefined ? String(borehole.longitude) : '',
        rl: borehole.rl !== null && borehole.rl !== undefined ? String(borehole.rl) : '',
        locationType: borehole.location_type || borehole.locationType || 'Ground',
        plannedDepth: borehole.planned_depth !== null && borehole.planned_depth !== undefined
          ? String(borehole.planned_depth)
          : (borehole.plannedDepth !== null && borehole.plannedDepth !== undefined ? String(borehole.plannedDepth) : ''),
        actualDepth: borehole.actual_depth !== null && borehole.actual_depth !== undefined
          ? String(borehole.actual_depth)
          : (borehole.actualDepth !== null && borehole.actualDepth !== undefined ? String(borehole.actualDepth) : '0'),
        status: (borehole.status || 'NOT_STARTED').toUpperCase(),
        siteManager: borehole.drilling_contractor || borehole.drillingContractor || borehole.site_manager || borehole.siteManager || '',
        remarks: borehole.remarks || ''
      });
      setErrors({});
    }
  }, [isOpen, borehole, defaultProjectId]);

  const validate = () => {
    const errs = {};
    if (!formData.bhNo.trim()) errs.bhNo = 'Borehole Number is required';
    if (!formData.projectId) errs.projectId = 'Please select a Project';
    if (!formData.chainage.trim()) errs.chainage = 'Chainage is required';
    if (!formData.plannedDepth || parseFloat(formData.plannedDepth) <= 0) {
      errs.plannedDepth = 'Planned depth must be greater than 0';
    }
    if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
      errs.endDate = 'End date cannot be earlier than start date';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate() || !borehole?.id) return;
    setIsSubmitting(true);
    try {
      const updated = await updateBorehole(borehole.id, {
        bhNo: formData.bhNo,
        projectId: formData.projectId,
        chainage: formData.chainage,
        startDate: formData.startDate || null,
        endDate: formData.endDate || null,
        latitude: formData.latitude,
        longitude: formData.longitude,
        rl: formData.rl,
        locationType: formData.locationType,
        plannedDepth: formData.plannedDepth,
        actualDepth: formData.actualDepth,
        status: getBoreholeStatusFromDates({
          start_date: formData.startDate,
          end_date: formData.endDate,
          status: formData.status
        }),
        siteManager: formData.siteManager,
        remarks: formData.remarks
      });
      if (onSuccess) {
        onSuccess(updated);
      }
      onClose();
    } catch {
      // Error toast is handled by updateBorehole in AppContext
    } finally {
      setIsSubmitting(false);
    }
  };

  const bhTitle = borehole?.borehole_no || borehole?.bhNo || borehole?.bh_no || 'Borehole';

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit Borehole (${bhTitle})`}
      subtitle="Modify borehole details, coordinates, schedule and depth"
      width="w-full max-w-[520px]"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} loading={isSubmitting}>
            Update Borehole
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Project Selection Dropdown */}
        <Select
          label="Project"
          required
          placeholder="-- Select Project --"
          value={formData.projectId}
          disabled={isProjectLocked}
          onChange={(e) => {
            if (!isProjectLocked) {
              setFormData({ ...formData, projectId: e.target.value });
            }
          }}
          options={(projects || []).map((p) => ({
            value: p.id,
            label: p.project_name || p.name || p.project_code || 'Project'
          }))}
          error={errors.projectId}
          helperText={isProjectLocked ? "Project is locked for this view" : undefined}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Borehole Number"
            required
            placeholder="e.g. BH-021"
            value={formData.bhNo}
            onChange={(e) => setFormData({ ...formData, bhNo: e.target.value.toUpperCase() })}
            error={errors.bhNo}
          />

          <Input
            label="Chainage Station"
            required
            placeholder="e.g. 0+750"
            value={formData.chainage}
            onChange={(e) => setFormData({ ...formData, chainage: e.target.value })}
            error={errors.chainage}
          />
        </div>

        {/* Start Date and End Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Borehole Start Date"
            type="date"
            value={formData.startDate}
            onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
            error={errors.startDate}
          />

          <Input
            label="Borehole End Date"
            type="date"
            value={formData.endDate}
            onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
            error={errors.endDate}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Latitude"
            placeholder="e.g. 23.0270"
            value={formData.latitude}
            onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
          />

          <Input
            label="Longitude"
            placeholder="e.g. 72.5660"
            value={formData.longitude}
            onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Ground RL (Reduced Level)"
            suffix="m"
            placeholder="e.g. 55.50"
            value={formData.rl}
            onChange={(e) => setFormData({ ...formData, rl: e.target.value })}
          />

          <Input
            label="Planned Termination Depth"
            type="number"
            required
            suffix="m"
            placeholder="e.g. 25.0"
            value={formData.plannedDepth}
            onChange={(e) => setFormData({ ...formData, plannedDepth: e.target.value })}
            error={errors.plannedDepth}
          />
        </div>

        <Select
          label="Location / Structure Type"
          placeholder="Select Location Type"
          value={formData.locationType}
          onChange={(e) => setFormData({ ...formData, locationType: e.target.value })}
          options={[
            'Pier Location',
            'Bridge Abutment',
            'Embankment Section',
            'Culvert Location',
            'Underground Station Box',
            'Retaining Wall',
            'Ground'
          ]}
        />

        <div className={siteManagerOnly ? '' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
          <Select
            label="Borehole Status"
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            options={['NOT_STARTED', 'IN_PROGRESS', 'DELAYED', 'ON_HOLD', 'COMPLETED']}
          />

          {!siteManagerOnly && (
            <Input
              label="Site Engineer / Contractor"
              placeholder="Enter engineer name"
              value={formData.siteManager}
              onChange={(e) => setFormData({ ...formData, siteManager: e.target.value })}
            />
          )}
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Remarks</label>
          <textarea
            rows={2}
            placeholder="Additional notes or specifications..."
            value={formData.remarks}
            onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>
      </form>
    </Drawer>
  );
};

export const ImportExcelModal = ({ isOpen, onClose }) => {
  const { addToast } = useApp();
  const [fileUploaded, setFileUploaded] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleSimulateImport = () => {
    setImporting(true);
    setTimeout(() => {
      setImporting(false);
      setFileUploaded(false);
      addToast('Imported 25 Boreholes successfully from Excel template.', 'success');
      onClose();
    }, 600);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Import Boreholes from Excel"
      subtitle="Bulk upload borehole coordinates, RL, and planned depths via XLSX / CSV"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={importing}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSimulateImport}
            disabled={!fileUploaded || importing}
            loading={importing}
          >
            Import 25 Boreholes
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Template Download Prompt */}
        <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-blue-600 shrink-0" />
            <div>
              <span className="font-bold text-slate-900 block">Download Excel Master Template</span>
              <span className="text-slate-500 text-[11px]">Includes columns: BH No, Chainage, Lat, Long, RL, Target Depth</span>
            </div>
          </div>
          <Button
            variant="outline"
            size="xs"
            icon={Download}
            onClick={() => addToast('Downloaded GeoTrack_Borehole_Template.xlsx', 'info')}
          >
            Download .XLSX
          </Button>
        </div>

        {/* Upload Dropzone */}
        <div
          onClick={() => setFileUploaded(true)}
          className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition ${fileUploaded ? 'border-blue-500 bg-blue-50/30' : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'
            }`}
        >
          {fileUploaded ? (
            <div className="flex flex-col items-center">
              <CheckCircle2 className="w-8 h-8 text-blue-600 mb-1" />
              <span className="font-bold text-slate-900">Borehole_Schedule_Package1.xlsx selected</span>
              <span className="text-blue-700 text-[11px] mt-0.5">25 valid borehole rows parsed • 0 errors</span>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <UploadCloud className="w-8 h-8 text-slate-400 mb-1" />
              <span className="font-bold text-slate-800">Click to upload borehole spreadsheet</span>
              <span className="text-slate-400 text-[11px] mt-0.5">Supports .xlsx, .xls, .csv up to 15MB</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

