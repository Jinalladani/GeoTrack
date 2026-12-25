import React, { useState, useMemo } from 'react';
import {
  X,
  Upload,
  Camera,
  FileText
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';

// 1. Quick Take Photo Modal
export const QuickTakePhotoModal = ({ isOpen, onClose }) => {
  const { uploadPhoto, projects, boreholes, currentProjectId, addToast } = useApp();
  const [selectedFile, setSelectedFile] = useState(null);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState('Core Box');
  const [projectId, setProjectId] = useState(currentProjectId !== 'ALL' ? currentProjectId : '');
  const [boreholeId, setBoreholeId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const projectBoreholes = useMemo(() => {
    const activeProj = projectId || (currentProjectId !== 'ALL' ? currentProjectId : '');
    return (boreholes || []).filter((b) => !activeProj || b.project_id === activeProj);
  }, [boreholes, projectId, currentProjectId]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(reader.result || '');
    reader.readAsDataURL(file);
  };

  const resetAndClose = () => {
    setSelectedFile(null);
    setPhotoDataUrl('');
    setCaption('');
    setBoreholeId('');
    onClose();
  };

  const handleSave = async () => {
    if (!photoDataUrl) {
      addToast('Please select or capture a photo first.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await uploadPhoto({
        project_id: projectId || undefined,
        borehole_id: boreholeId || null,
        category,
        file_name: selectedFile?.name || `site_photo_${Date.now()}.jpg`,
        file_url: photoDataUrl,
        description: caption || selectedFile?.name || 'Site Photo',
        title: caption || selectedFile?.name || 'Site Photo'
      });
      resetAndClose();
    } catch {
      // handled in AppContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-fade-in">
        <div className="bg-blue-600 px-4 py-3.5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5" />
            <h2 className="font-bold text-base">Take Site Photo</h2>
          </div>
          <button type="button" onClick={resetAndClose} className="text-white/80 hover:text-white p-1 rounded-full">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-xs">
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 text-center hover:bg-slate-50 transition cursor-pointer relative">
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            {photoDataUrl ? (
              <img src={photoDataUrl} alt="Preview" className="max-h-48 mx-auto rounded-lg object-contain shadow-xs" />
            ) : (
              <div className="py-6 flex flex-col items-center gap-2 text-slate-500">
                <Camera className="w-8 h-8 text-blue-600" />
                <span className="font-semibold text-slate-700">Tap to capture or upload photo</span>
                <span className="text-[10px] text-slate-400">Core box, sampler, rig setup, stratum</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Select
              label="Project"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setBoreholeId('');
              }}
              options={[
                { value: '', label: 'Active / Default' },
                ...(projects || []).map((p) => ({ value: p.id, label: p.project_code || p.name || p.project_name }))
              ]}
            />
            <Select
              label="Borehole (Optional)"
              value={boreholeId}
              onChange={(e) => setBoreholeId(e.target.value)}
              options={[
                { value: '', label: 'General Site' },
                ...projectBoreholes.map((b) => ({ value: b.id, label: b.borehole_no || b.bhNo }))
              ]}
            />
          </div>

          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={['Core Box', 'SPT Sampler', 'Rig Setup', 'Soil Sample', 'Strata Inspection', 'Safety']}
          />

          <Input
            label="Caption / Tag"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="e.g. BH-034 Core Box Run 18.5 - 21.0m"
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={resetAndClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSave} loading={submitting}>
              Upload Photo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 3. Quick Add Document Modal
export const QuickAddDocModal = ({ isOpen, onClose }) => {
  const { uploadDocument, projects, boreholes, currentProjectId, addToast } = useApp();
  const [selectedFile, setSelectedFile] = useState(null);
  const [docDataUrl, setDocDataUrl] = useState('');
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('Field Log Sheet');
  const [projectId, setProjectId] = useState(currentProjectId !== 'ALL' ? currentProjectId : '');
  const [boreholeId, setBoreholeId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const projectBoreholes = useMemo(() => {
    const activeProj = projectId || (currentProjectId !== 'ALL' ? currentProjectId : '');
    return (boreholes || []).filter((b) => !activeProj || b.project_id === activeProj);
  }, [boreholes, projectId, currentProjectId]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      addToast('Document exceeds 25 MB limit.', 'error');
      return;
    }
    setSelectedFile(file);
    if (!docName.trim()) {
      setDocName(file.name.replace(/\.[^.]+$/, ''));
    }
    const reader = new FileReader();
    reader.onload = () => setDocDataUrl(reader.result || '');
    reader.readAsDataURL(file);
  };

  const resetAndClose = () => {
    setSelectedFile(null);
    setDocDataUrl('');
    setDocName('');
    setBoreholeId('');
    onClose();
  };

  const handleSave = async () => {
    if (!docDataUrl || !selectedFile) {
      addToast('Please choose a document file first.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await uploadDocument({
        project_id: projectId || undefined,
        borehole_id: boreholeId || null,
        category: docType,
        title: docName.trim() || selectedFile.name,
        file_name: selectedFile.name,
        file_url: docDataUrl,
        file_type: selectedFile.type,
        file_size: selectedFile.size
      });
      resetAndClose();
    } catch {
      // handled in AppContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-fade-in">
        <div className="bg-amber-600 px-4 py-3.5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            <h2 className="font-bold text-base">Add Site Document</h2>
          </div>
          <button type="button" onClick={resetAndClose} className="text-white/80 hover:text-white p-1 rounded-full">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-xs">
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:bg-slate-50 transition cursor-pointer relative">
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="flex flex-col items-center gap-2 text-slate-500">
              <Upload className="w-8 h-8 text-amber-600" />
              <span className="font-semibold text-slate-700">
                {selectedFile ? selectedFile.name : 'Choose PDF / Image / Sheet'}
              </span>
              <span className="text-[10px] text-slate-400">PDF, JPG, PNG, DOC, XLS up to 25MB</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Select
              label="Project"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setBoreholeId('');
              }}
              options={[
                { value: '', label: 'Active / Default' },
                ...(projects || []).map((p) => ({ value: p.id, label: p.project_code || p.name || p.project_name }))
              ]}
            />
            <Select
              label="Borehole (Optional)"
              value={boreholeId}
              onChange={(e) => setBoreholeId(e.target.value)}
              options={[
                { value: '', label: 'Project Level' },
                ...projectBoreholes.map((b) => ({ value: b.id, label: b.borehole_no || b.bhNo }))
              ]}
            />
          </div>

          <Select
            label="Document Category"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            options={['Field Log Sheet', 'Calibration Certificate', 'Client Handover Slip', 'Daily Report Scan', 'Safety Permit']}
          />

          <Input
            label="Document Title"
            value={docName}
            onChange={(e) => setDocName(e.target.value)}
            placeholder="e.g. Daily Drilling Sheet BH-034 Signed"
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={resetAndClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSave} loading={submitting}>
              Save Document
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
