import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Drawer } from '../../components/ui/Drawer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { DatePicker } from '../../components/ui/DatePicker';
import { useApp } from '../../context/AppContext';
import {
  User,
  Upload,
  FileText,
  FileSpreadsheet,
  Trash2,
  Paperclip
} from 'lucide-react';

export const CreateProjectDrawer = ({ isOpen, onClose }) => {
  const { createProject, clients, users, siteManagers, projectManagers } = useApp();

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    loi_no: '',
    stretch: '',
    client_id: '',
    client: '',
    status: '',
    location: '',
    startDate: '',
    endDate: '',
    targetBoreholes: '',
    description: '',
    project_manager_id: '',
    site_manager_ids: []
  });

  const [documents, setDocuments] = useState([]);
  const [isReadingFiles, setIsReadingFiles] = useState(false);
  const fileInputRef = useRef(null);

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // Reset form when drawer opens
  useEffect(() => {
    if (isOpen) {
      setFormData({
        code: '',
        name: '',
        loi_no: '',
        stretch: '',
        client_id: '',
        client: '',
        status: '',
        location: '',
        startDate: '',
        endDate: '',
        targetBoreholes: '',
        description: '',
        project_manager_id: '',
        site_manager_ids: []
      });
      setDocuments([]);
      setErrors({});
    }
  }, [isOpen]);

  // Client Options for dropdown
  const clientDropdownOptions = useMemo(() => {
    if (!clients || clients.length === 0) return [];
    return clients.map((c) => ({
      value: c.id,
      label: c.code ? `${c.name} [${c.code}]` : c.name
    }));
  }, [clients]);

  // Project Manager options: strictly Admin and Manager roles only
  const pmOptions = useMemo(() => {
    const allowedCodes = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'];
    const source = (projectManagers && projectManagers.length > 0)
      ? projectManagers
      : (users || []).filter((u) => {
          const codes = Array.isArray(u.roles) && u.roles.length > 0
            ? u.roles.map((r) => String(typeof r === 'string' ? r : (r.code || r.name || '')).toUpperCase().replace(/\s+/g, '_'))
            : [String(u.role || '').toUpperCase().replace(/\s+/g, '_')];
          return codes.some((c) => allowedCodes.includes(c));
        });

    return source.map((u) => ({
      value: u.id,
      label: u.full_name || u.name
    }));
  }, [projectManagers, users]);

  const handleClientChange = (e) => {
    const selectedId = e.target.value;
    const selectedObj = (clients || []).find((c) => c.id === selectedId);
    setFormData((prev) => ({
      ...prev,
      client_id: selectedId,
      client: selectedObj ? selectedObj.name : ''
    }));
  };

  // Multiple File Selection & Base64 Reader
  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsReadingFiles(true);

    const readPromises = files.map((file) => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const lower = file.name.toLowerCase();
          let defaultType = 'BOQ Document';
          if (lower.includes('client') || lower.includes('request') || lower.includes('req')) {
            defaultType = 'Client Request Document';
          } else if (lower.includes('loi') || lower.includes('order') || lower.includes('letter')) {
            defaultType = 'LOI / Work Order';
          } else if (lower.includes('boq') || lower.includes('bill') || lower.includes('rate')) {
            defaultType = 'BOQ Document';
          } else if (lower.includes('tech') || lower.includes('spec')) {
            defaultType = 'Technical Specification';
          } else if (lower.includes('drawing') || lower.includes('plan') || lower.includes('map')) {
            defaultType = 'Site Plan / Alignment';
          }

          resolve({
            id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
            file_name: file.name,
            file_size: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
            document_type: defaultType,
            file_url: event.target.result
          });
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    });

    Promise.all(readPromises).then((results) => {
      const valid = results.filter(Boolean);
      setDocuments((prev) => [...prev, ...valid]);
      setIsReadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    });
  };

  const handleUpdateDocType = (docId, newType) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, document_type: newType } : d))
    );
  };

  const handleRemoveDoc = (docId) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  const validate = () => {
    const errs = {};
    if (!formData.code.trim()) errs.code = 'Project Code is required (e.g. AHR-HSR-001)';
    if (!formData.name.trim()) errs.name = 'Project Name is required';
    if (!formData.client_id && !formData.client.trim()) errs.client_id = 'Please select a Client';
    if (!formData.status) errs.status = 'Please select project status';
    if (!formData.location.trim()) errs.location = 'Project Location is required';
    if (!formData.startDate) errs.startDate = 'Start Date is required';
    if (!formData.endDate) errs.endDate = 'End Date is required';
    if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
      errs.endDate = 'End Date cannot be earlier than Start Date';
    }
    const bhNum = parseInt(formData.targetBoreholes, 10);
    if (isNaN(bhNum) || bhNum <= 0) {
      errs.targetBoreholes = 'Target Boreholes must be a positive number';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      await createProject({
        ...formData,
        code: formData.code.trim().toUpperCase(),
        name: formData.name.trim(),
        loi_no: formData.loi_no.trim(),
        stretch: formData.stretch.trim(),
        client_id: formData.client_id || null,
        documents: documents.map((d) => ({
          document_type: d.document_type,
          file_name: d.file_name,
          file_url: d.file_url
        }))
      });
      setFormData({
        code: '',
        name: '',
        loi_no: '',
        stretch: '',
        client_id: '',
        client: '',
        status: '',
        location: '',
        startDate: '',
        endDate: '',
        targetBoreholes: '',
        description: '',
        project_manager_id: '',
        site_manager_ids: []
      });
      setDocuments([]);
      setErrors({});
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Create New Project"
      subtitle="Initiate a new geotechnical site investigation package"
      width="w-full max-w-[560px]"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            disabled={loading || isReadingFiles}
          >
            {loading ? 'Creating...' : 'Create Project'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Project Code"
            required
            placeholder="e.g. GMRC-PH2-01"
            value={formData.code}
            onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
            error={errors.code}
          />

          <Input
            label="LOI No. / Work Order No."
            placeholder="e.g. LOI/2026/GOMA/01"
            value={formData.loi_no}
            onChange={(e) => setFormData({ ...formData, loi_no: e.target.value })}
          />
        </div>

        <Input
          label="Stretch / Alignment Section"
          placeholder="e.g. Package-1: Motera to Mahatma Mandir"
          value={formData.stretch}
          onChange={(e) => setFormData({ ...formData, stretch: e.target.value })}
        />

        <Input
          label="Project Name"
          required
          placeholder="e.g. Ahmedabad - Rajkot High Speed Rail"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          error={errors.name}
        />

        {/* Client Selection Dropdown */}
        <div className="flex flex-col gap-1">
          <Select
            label="Client Organization"
            required
            placeholder="-- Select Client Organization --"
            value={formData.client_id}
            onChange={handleClientChange}
            options={clientDropdownOptions}
            error={errors.client_id}
            helperText={clientDropdownOptions.length === 0 ? "No clients registered yet. Add a client in the Clients section first." : undefined}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Project Status"
            required
            placeholder="Select Status"
            value={formData.status}
            onChange={(e) => {
              setFormData({ ...formData, status: e.target.value });
              if (errors.status) {
                setErrors((prev) => ({ ...prev, status: undefined }));
              }
            }}
            error={errors.status}
            options={[
              { value: 'NOT_STARTED', label: 'Not Started' },
              { value: 'ONGOING', label: 'Ongoing' },
              { value: 'ON_HOLD', label: 'On Hold' },
              { value: 'COMPLETED', label: 'Completed' },
              { value: 'CANCELLED', label: 'Cancelled' }
            ]}
          />

          <Input
            label="Target Boreholes"
            type="number"
            required
            placeholder="e.g. 100"
            value={formData.targetBoreholes}
            onChange={(e) => setFormData({ ...formData, targetBoreholes: e.target.value })}
            error={errors.targetBoreholes}
          />
        </div>

        <Input
          label="Location / Alignment"
          required
          placeholder="e.g. Gujarat State Highway 17 & Railway Corridor"
          value={formData.location}
          onChange={(e) => setFormData({ ...formData, location: e.target.value })}
          error={errors.location}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DatePicker
            label="Start Date"
            required
            value={formData.startDate}
            onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
            error={errors.startDate}
          />

          <DatePicker
            label="End Date"
            required
            value={formData.endDate}
            onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
            error={errors.endDate}
          />
        </div>

        <Select
          label="Assigned Project Manager"
          placeholder="-- Select Admin or Manager --"
          value={formData.project_manager_id}
          onChange={(e) => setFormData({ ...formData, project_manager_id: e.target.value })}
          options={pmOptions}
        />

        {/* Assign Multiple Site Managers (Optional) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-amber-600" />
              <span>Assign Site Managers <span className="text-[11px] font-normal text-slate-400">(Optional)</span></span>
            </label>
            <span className="text-[11px] font-mono font-semibold text-blue-600">
              {formData.site_manager_ids.length} selected
            </span>
          </div>
          <p className="text-[11px] text-slate-500 -mt-0.5">
            Not required at creation — you can assign or update multiple Site Managers later from Edit Project.
          </p>
          {(!siteManagers || siteManagers.length === 0) ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
              No Site Manager users available yet. Create a user with the <span className="font-semibold">Site Manager</span> role under Users &amp; Roles.
            </div>
          ) : (
            <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 divide-y divide-slate-200/70">
              {siteManagers.map((sm) => {
                const checked = formData.site_manager_ids.includes(sm.id);
                return (
                  <label
                    key={sm.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition ${
                      checked ? 'bg-blue-50 text-blue-700 font-semibold' : 'hover:bg-white text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setFormData((prev) => {
                            const exists = prev.site_manager_ids.includes(sm.id);
                            return {
                              ...prev,
                              site_manager_ids: exists
                                ? prev.site_manager_ids.filter((id) => id !== sm.id)
                                : [...prev.site_manager_ids, sm.id]
                            };
                          });
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="truncate">{sm.full_name || sm.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 truncate">{sm.email}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-700">Name of Work</label>
          <textarea
            rows={2}
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Enter name of work, geotechnical investigation details, structures..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {/* MULTIPLE DOCUMENTS UPLOAD SECTION (BOQ, CLIENT REQUEST, LOI, ETC.) */}
        <div className="pt-2 border-t border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <div>
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                <span>Project Documents & Attachments</span>
              </label>
              <p className="text-[11px] text-slate-500">
                Upload BOQ Document, Client Request Document, LOI, etc.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>+ Add Files</span>
            </button>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg"
            onChange={handleFilesSelected}
            className="hidden"
          />

          {/* Upload Drop Area */}
          {documents.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50 hover:bg-blue-50/30 rounded-xl p-4 text-center cursor-pointer transition"
            >
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs font-semibold text-slate-700">
                Click to browse or drop project documents here
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Supports multiple files: BOQ (Excel/PDF), Client Requests, Technical Specs, LOI
              </p>
            </div>
          ) : (
            <div className="space-y-2 mt-2">
              {documents.map((doc) => {
                const isExcel = doc.file_name.endsWith('.xlsx') || doc.file_name.endsWith('.xls') || doc.file_name.endsWith('.csv');
                return (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 hover:border-slate-300 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {isExcel ? (
                        <FileSpreadsheet className="w-5 h-5 text-blue-600 shrink-0" />
                      ) : (
                        <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 truncate" title={doc.file_name}>
                          {doc.file_name}
                        </p>
                        <span className="text-[10px] text-slate-400 font-mono">{doc.file_size}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={doc.document_type}
                        onChange={(e) => handleUpdateDocType(doc.id, e.target.value)}
                        className="text-[11px] font-medium bg-white border border-slate-300 rounded px-2 py-1 text-slate-700 focus:outline-none focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="BOQ Document">BOQ Document</option>
                        <option value="Client Request Document">Client Request Document</option>
                        <option value="LOI / Work Order">LOI / Work Order</option>
                        <option value="Technical Specification">Technical Specification</option>
                        <option value="Site Plan / Alignment">Site Plan / Alignment</option>
                        <option value="General Document">General Document</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveDoc(doc.id)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                        title="Remove file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-1.5 border border-dashed border-slate-300 hover:border-blue-400 rounded-lg text-xs font-semibold text-slate-600 hover:text-blue-700 text-center transition cursor-pointer"
              >
                + Add another document
              </button>
            </div>
          )}
        </div>
      </form>
    </Drawer>
  );
};
