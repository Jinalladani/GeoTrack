import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Save,
  Printer,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Download,
  Upload,
  Camera,
  FileText,
  ChevronLeft,
  Loader2,
  FolderOpen,
  RefreshCw,
  Layers,
  Droplets,
  CheckSquare,
  Gauge,
  Calendar,
  MapPin,
  Target,
  ArrowDown,
  Compass,
  User,
  ExternalLink
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { boreholeApi } from '../../api/boreholeApi';
import { sampleApi } from '../../api/sampleApi';
import { downloadAuthFile } from '../../api/apiClient';
import AuthImage from '../../components/ui/AuthImage';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SoilStratificationTable } from '../../components/strata/SoilStratificationTable';
import { FieldPermeabilityTab } from '../../components/borehole/FieldPermeabilityTab';
import { EditBoreholeDrawer } from '../Boreholes/BoreholeModals';
import { calculateBoreholeProgress } from '../../utils/boreholeProgress';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { isSiteManagerOnly } from '../../utils/rbac';
import heroRigImg from '../../assets/geotrack-banner-rig.jpg';

// Visual Soil & Rock Hatch Pattern Generator (Matches Screenshot "Symbol" column)
const SoilSymbol = ({ description = '', sampleType = '-' }) => {
  const d = (description || '').toLowerCase();
  const t = (sampleType || '').toUpperCase();

  let patternStyle = {};

  if (d.includes('filled') || d.includes('fill') || d.includes('gravel')) {
    // Diagonal orange stripes
    patternStyle = {
      backgroundImage: 'repeating-linear-gradient(45deg, #f97316, #f97316 2.5px, #ffedd5 2.5px, #ffedd5 7px)'
    };
  } else if (d.includes('silty clay')) {
    // Yellow with tiny dots
    patternStyle = {
      backgroundColor: '#fef08a',
      backgroundImage: 'radial-gradient(#ca8a04 1px, transparent 1px)',
      backgroundSize: '6px 6px'
    };
  } else if (d.includes('sandy clay')) {
    // Tan / Orange with dots and dashes
    patternStyle = {
      backgroundColor: '#fed7aa',
      backgroundImage: 'radial-gradient(#ea580c 1.2px, transparent 1.2px)',
      backgroundSize: '5px 5px'
    };
  } else if (d.includes('sandy silt')) {
    // Light orange dotted
    patternStyle = {
      backgroundColor: '#fdba74',
      backgroundImage: 'radial-gradient(#9a3412 1px, transparent 1px)',
      backgroundSize: '4px 4px'
    };
  } else if (d.includes('clayey sand')) {
    // Light blue with sand speckles
    patternStyle = {
      backgroundColor: '#bae6fd',
      backgroundImage: 'radial-gradient(#0369a1 1px, transparent 1px)',
      backgroundSize: '5px 5px'
    };
  } else if (d.includes('sand with silt') || (d.includes('sand') && !d.includes('stone'))) {
    // Pale cream with dark specks
    patternStyle = {
      backgroundColor: '#fef3c7',
      backgroundImage: 'radial-gradient(#b45309 1px, transparent 1px)',
      backgroundSize: '5px 5px'
    };
  } else if (d.includes('weathered rock') || (d.includes('sandstone') && d.includes('weathered'))) {
    // Light grey brick / stone pattern
    patternStyle = {
      backgroundColor: '#e2e8f0',
      backgroundImage: `linear-gradient(0deg, #94a3b8 1px, transparent 1px), linear-gradient(90deg, #94a3b8 1px, transparent 1px)`,
      backgroundSize: '12px 8px'
    };
  } else if (d.includes('fresh sandstone') || d.includes('sandstone') || t === 'RC') {
    // Dark stone / rock texture
    patternStyle = {
      backgroundColor: '#334155',
      backgroundImage: `linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)`,
      backgroundSize: '8px 8px'
    };
  } else {
    // Default neutral hatch
    patternStyle = {
      backgroundColor: '#f1f5f9',
      backgroundImage: 'repeating-linear-gradient(0deg, #cbd5e1, #cbd5e1 1px, transparent 1px, transparent 4px)'
    };
  }

  return (
    <div
      style={patternStyle}
      className="w-10 h-7 rounded border border-slate-300 shadow-2xs mx-auto"
      title={description || sampleType}
    />
  );
};

export const BoreholeDetailsPage = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    boreholes,
    projects,
    samples,
    photos,
    currentUser,
    addToast,
    refreshAll,
    isLoading
  } = useApp();

  const siteManagerOnly = isSiteManagerOnly(currentUser);

  // Target borehole resolution
  const queryBhId = searchParams.get('bh') || searchParams.get('id');
  const targetId = id || queryBhId;

  const borehole = useMemo(() => {
    if (targetId) {
      return (boreholes || []).find((b) => b.id === targetId) || null;
    }
    return boreholes && boreholes.length > 0 ? boreholes[0] : null;
  }, [boreholes, targetId]);

  // Active Project object (100% dynamic from DB)
  const project = useMemo(() => {
    if (!borehole?.project_id) return projects && projects.length > 0 ? projects[0] : null;
    return (projects || []).find((p) => p.id === borehole.project_id) || null;
  }, [projects, borehole]);

  // Live Sub-resources from database
  const [docList, setDocList] = useState([]);
  const [photoList, setPhotoList] = useState([]);
  const [boreholeDetail, setBoreholeDetail] = useState(null);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [rlModalOpen, setRlModalOpen] = useState(false);
  const [rlInput, setRlInput] = useState('');
  const [photoToDelete, setPhotoToDelete] = useState(null);
  const [previewPhotoItem, setPreviewPhotoItem] = useState(null);

  // UNIFIED BOREHOLE LOG ROWS (TABLE STATE - 100% PURE DATABASE DATA)
  const [logRows, setLogRows] = useState([]);

  // MAIN NAVIGATION TABS (Data Entry, Water & Signatures, Generate Borehole LOG PDF, Generate RFI PDF)
  const [activeMainTab, setActiveMainTab] = useState('data_entry'); // 'data_entry' | 'water_signatures' | 'borelog_pdf' | 'rfi_pdf'
  const [pdfMeta, setPdfMeta] = useState({
    stretch: '',
    structure_location: '',
    borehole_dia: '101 mm',
    drilling_method: 'Rotary Wash / Core',
    drilling_date: '',
    rig_and_operator: '',
    water_level_depth: '',
    gw_initial: '',
    gw_during: '',
    gw_final: '',
    logged_by: '',
    logged_by_desig: '',
    logged_by_date: '',
    checked_by: '',
    checked_by_desig: '',
    checked_by_date: '',
    rfi_date: '',
    inspection_date_time: '',
    rfi_prepared_by: '',
    rfi_designation: '',
    general_remarks: ['', '', '', '']
  });
  const [pdfMetaSaving, setPdfMetaSaving] = useState(false);
  const [pdfRefreshKey, setPdfRefreshKey] = useState(0);
  const [borelogPreviewUrl, setBorelogPreviewUrl] = useState('');
  const [borelogPreviewLoading, setBorelogPreviewLoading] = useState(false);
  const [borelogPreviewError, setBorelogPreviewError] = useState('');
  const [rfiPreviewUrl, setRfiPreviewUrl] = useState('');
  const [rfiPreviewLoading, setRfiPreviewLoading] = useState(false);
  const [rfiPreviewError, setRfiPreviewError] = useState('');

  // Fetch sub-resources for active borehole strictly from database
  const fetchSubResources = async () => {
    if (!borehole?.id) return;
    try {
      const [layersRes, sptRes, docsRes, photosRes, bhDetailRes, samplesRes] = await Promise.allSettled([
        boreholeApi.getDrillingLayers(borehole.id),
        boreholeApi.getSPT(borehole.id),
        boreholeApi.getDocuments(borehole.id),
        boreholeApi.getPhotos(borehole.id),
        boreholeApi.getBorehole(borehole.id),
        sampleApi.getSamples({ borehole_id: borehole.id })
      ]);

      let layers = [];
      let spts = [];
      let liveSamples = [];

      if (bhDetailRes.status === 'fulfilled' && bhDetailRes.value?.data) {
        setBoreholeDetail(bhDetailRes.value.data);
      }

      // 1. Layers from dedicated endpoint or borehole detail
      if (layersRes.status === 'fulfilled' && Array.isArray(layersRes.value?.data)) {
        layers = layersRes.value.data;
      } else if (bhDetailRes.status === 'fulfilled' && bhDetailRes.value?.data?.drilling_logs) {
        layers = bhDetailRes.value.data.drilling_logs;
      }

      // 2. SPTs from dedicated endpoint or borehole detail
      if (sptRes.status === 'fulfilled' && Array.isArray(sptRes.value?.data)) {
        spts = sptRes.value.data;
      } else if (bhDetailRes.status === 'fulfilled' && bhDetailRes.value?.data?.spt_records) {
        spts = bhDetailRes.value.data.spt_records;
      }

      // 3. Samples from dedicated endpoint or borehole detail or context
      if (samplesRes.status === 'fulfilled' && Array.isArray(samplesRes.value?.data)) {
        liveSamples = samplesRes.value.data;
      } else if (bhDetailRes.status === 'fulfilled' && bhDetailRes.value?.data?.samples) {
        liveSamples = bhDetailRes.value.data.samples;
      } else if (samples && samples.length > 0) {
        const targetBhNo = borehole?.borehole_no || borehole?.bh_no;
        liveSamples = samples.filter((s) => s.borehole_id === borehole.id || (targetBhNo && s.bh_no === targetBhNo));
      }

      // 4. Documents & Photos
      if (docsRes.status === 'fulfilled' && Array.isArray(docsRes.value?.data)) {
        setDocList(docsRes.value.data);
      }
      if (photosRes.status === 'fulfilled' && Array.isArray(photosRes.value?.data)) {
        setPhotoList(photosRes.value.data);
      } else if (bhDetailRes.status === 'fulfilled' && bhDetailRes.value?.data?.photos) {
        setPhotoList(bhDetailRes.value.data.photos);
      }

      // Synthesize Unified Borehole Log Rows ONLY from Live DB Records (NO STATIC FALLBACK)
      buildUnifiedLogRows(layers, spts, liveSamples);
    } catch (err) {
      console.error('Error fetching borehole sub-resources:', err);
      setLogRows([]);
    }
  };

  const effectiveBorehole = boreholeDetail || borehole;
  const rawRL = effectiveBorehole?.rl;
  const hasGroundRL = rawRL !== null && rawRL !== undefined && rawRL !== '' && !isNaN(parseFloat(rawRL));
  const baseRL = hasGroundRL ? parseFloat(rawRL) : 0.00;

  // Build rows strictly from database records (100% 1:1 with DB samples table, ZERO duplicates)
  const buildUnifiedLogRows = (layers = [], spts = [], liveSamples = []) => {
    if (liveSamples && liveSamples.length > 0) {
      const rows = liveSamples.map((samp) => {
        const fromD = parseFloat(samp.depth_from ?? 0).toFixed(2);
        const toD = parseFloat(samp.depth_to ?? (parseFloat(samp.depth_from ?? 0) + 1.5)).toFixed(2);
        const sType = (samp.sample_type || samp.type || 'SPT').toUpperCase();

        return {
          id: samp.id,
          sampleId: samp.id,
          from: fromD,
          to: toD,
          sampleType: sType,
          description: samp.soil_description || samp.description || samp.remarks || '',
          n1: samp.n1 || '-',
          n2: samp.n2 || '-',
          n3: samp.n3 || '-',
          n: samp.n_value || '-',
          tcr: samp.tcr || (samp.rock_core?.recovery_percent != null ? String(samp.rock_core.recovery_percent) : '-'),
          scr: samp.scr || (samp.rock_core?.core_length != null ? String(samp.rock_core.core_length) : '-'),
          rqd: samp.rqd || (samp.rock_core?.rqd_percent != null ? String(samp.rock_core.rqd_percent) : '-'),
          remarks: samp.remarks || '',
          isEditing: false
        };
      }).sort((a, b) => parseFloat(a.from) - parseFloat(b.from));

      setLogRows(rows);
    } else {
      // ZERO static data: empty state when database has no records
      setLogRows([]);
    }
  };

  const loadPdfMetadata = async (bhId) => {
    if (!bhId) return;
    try {
      const res = await boreholeApi.getPdfData(bhId);
      if (res?.data) {
        const d = res.data;
        setPdfMeta({
          stretch: d.stretch || '',
          structure_location: d.structure_location || '',
          borehole_dia: d.borehole_dia || '101 mm',
          drilling_method: d.drilling_method || 'Rotary Wash / Core',
          drilling_date: d.drilling_date || '',
          rig_and_operator: d.rig_and_operator || '',
          water_level_depth: d.water_level_depth || '',
          gw_initial: d.gw_initial || '',
          gw_during: d.gw_during || '',
          gw_final: d.gw_final || '',
          logged_by: d.logged_by || '',
          logged_by_desig: d.logged_by_desig || '',
          logged_by_date: d.logged_by_date || '',
          checked_by: d.checked_by || '',
          checked_by_desig: d.checked_by_desig || '',
          checked_by_date: d.checked_by_date || '',
          rfi_date: d.rfi_date || '',
          inspection_date_time: d.inspection_date_time || '',
          rfi_prepared_by: d.rfi_prepared_by || '',
          rfi_designation: d.rfi_designation || '',
          general_remarks: Array.isArray(d.general_remarks) && d.general_remarks.length === 4
            ? d.general_remarks
            : [
              "1.  Borehole logged based on field observation and recovered samples.",
              "2.  SPT carried out at 1.5 m interval or as specified.",
              "3.  Samples preserved and transported to laboratory.",
              "4.  Groundwater level measured after 24 hours of completion of drilling."
            ]
        });
      }
    } catch (err) {
      console.error('Failed to load PDF metadata:', err);
    }
  };

  const handleSavePdfMeta = async (customPayload = null) => {
    if (!borehole?.id) return;
    setPdfMetaSaving(true);
    try {
      const payload = customPayload || pdfMeta;
      const res = await boreholeApi.updatePdfMetadata(borehole.id, payload);
      if (res?.data) {
        addToast('Settings & PDF details saved successfully!', 'success');
        setPdfRefreshKey((prev) => prev + 1);
        if (typeof refreshAll === 'function') refreshAll();
      }
    } catch (err) {
      addToast('Failed to save settings: ' + (err.message || 'Error'), 'error');
    } finally {
      setPdfMetaSaving(false);
    }
  };

  const handleInsertStandardNotes = () => {
    setPdfMeta((prev) => ({
      ...prev,
      general_remarks: [
        "1.  Borehole logged based on field observation and recovered samples.",
        "2.  SPT carried out at 1.5 m interval or as specified.",
        "3.  Samples preserved and transported to laboratory.",
        "4.  Groundwater level measured after 24 hours of completion of drilling."
      ]
    }));
    addToast('Standard footer notes populated!', 'info');
  };

  // Load Borehole Log PDF as same-origin Blob URL for reliable iframe preview
  useEffect(() => {
    if (activeMainTab !== 'borelog_pdf' || !borehole?.id) return;
    let active = true;
    let createdUrl = '';

    setBorelogPreviewLoading(true);
    setBorelogPreviewError('');
    boreholeApi
      .fetchBorelogPdfBlobUrl(borehole.id)
      .then((blobUrl) => {
        if (!active) {
          window.URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setBorelogPreviewUrl((prev) => {
          if (prev && prev.startsWith('blob:')) window.URL.revokeObjectURL(prev);
          return blobUrl;
        });
      })
      .catch((err) => {
        if (active) {
          setBorelogPreviewError(err?.message || 'Unable to render Borehole Log PDF preview.');
        }
      })
      .finally(() => {
        if (active) setBorelogPreviewLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        window.URL.revokeObjectURL(createdUrl);
      }
    };
  }, [activeMainTab, borehole?.id, pdfRefreshKey]);

  // Load RFI PDF as same-origin Blob URL and auto-refresh cleanly on RFI field edits (matching Python Software Tab 6)
  useEffect(() => {
    if (activeMainTab !== 'rfi_pdf' || !borehole?.id) return;
    let active = true;
    let createdUrl = '';

    const timer = setTimeout(() => {
      setRfiPreviewLoading(true);
      setRfiPreviewError('');
      boreholeApi
        .fetchRfiPdfBlobUrl(borehole.id, {
          rfi_date: pdfMeta.rfi_date,
          inspection_date_time: pdfMeta.inspection_date_time,
          rfi_prepared_by: pdfMeta.rfi_prepared_by,
          rfi_designation: pdfMeta.rfi_designation
        })
        .then((blobUrl) => {
          if (!active) {
            window.URL.revokeObjectURL(blobUrl);
            return;
          }
          createdUrl = blobUrl;
          setRfiPreviewUrl((prev) => {
            if (prev && prev.startsWith('blob:')) window.URL.revokeObjectURL(prev);
            return blobUrl;
          });
        })
        .catch((err) => {
          if (active) {
            setRfiPreviewError(err?.message || 'Unable to render RFI PDF preview.');
          }
        })
        .finally(() => {
          if (active) setRfiPreviewLoading(false);
        });
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
      if (createdUrl) {
        window.URL.revokeObjectURL(createdUrl);
      }
    };
  }, [
    activeMainTab,
    borehole?.id,
    pdfRefreshKey,
    pdfMeta.rfi_date,
    pdfMeta.inspection_date_time,
    pdfMeta.rfi_prepared_by,
    pdfMeta.rfi_designation
  ]);

  useEffect(() => {
    fetchSubResources();
    if (borehole?.id) {
      loadPdfMetadata(borehole.id);
    }
  }, [borehole?.id]);

  // Derived values from live borehole
  const bhNo = effectiveBorehole?.borehole_no || effectiveBorehole?.bhNo || effectiveBorehole?.bh_no || 'BH';
  const projectName = project?.project_name || project?.name || 'Project';
  const chainageText = effectiveBorehole?.chainage_text || effectiveBorehole?.chainage || '-';
  const locationText = effectiveBorehole?.location_type || effectiveBorehole?.location || 'Ground';
  const drillerName =
    effectiveBorehole?.drilling_contractor ||
    effectiveBorehole?.drillingContractor ||
    effectiveBorehole?.site_manager ||
    effectiveBorehole?.siteManager ||
    effectiveBorehole?.driller_name ||
    '-';
  const rfiNumStr = useMemo(() => {
    const digits = String(bhNo || '').match(/\d+/);
    if (digits && digits[0]) {
      return String(parseInt(digits[0], 10)).padStart(3, '0');
    }
    return '013';
  }, [bhNo]);

  // Dynamically calculate drilling progress synchronized with Borehole List & DB
  const { plannedDepth, actualDepth, progressPct, status: autoStatus } = useMemo(() => {
    return calculateBoreholeProgress(effectiveBorehole, logRows);
  }, [effectiveBorehole, logRows]);

  const startDateText = effectiveBorehole?.start_date ? String(effectiveBorehole.start_date).slice(0, 10) : '-';
  const endDateText = effectiveBorehole?.end_date ? String(effectiveBorehole.end_date).slice(0, 10) : '-';
  const statusLabel = autoStatus;

  // Quick Inline Edit for Borehole Ground / Water RL
  const handleEditGroundRL = () => {
    setRlInput(hasGroundRL ? baseRL.toFixed(2) : '');
    setRlModalOpen(true);
  };

  const submitGroundRL = async (e) => {
    if (e) e.preventDefault();
    const trimmed = rlInput.trim();
    if (trimmed === '') {
      try {
        await boreholeApi.updateBorehole(borehole.id, { rl: null });
        setBoreholeDetail((prev) => (prev ? { ...prev, rl: null } : { ...borehole, rl: null }));
        setRlModalOpen(false);
        addToast('Ground RL cleared', 'info');
        await fetchSubResources();
        if (typeof refreshAll === 'function') refreshAll();
      } catch (err) {
        addToast('Failed to update Ground RL: ' + (err.message || 'Error'), 'error');
      }
      return;
    }
    const parsed = parseFloat(trimmed);
    if (isNaN(parsed)) {
      addToast('Please enter a valid numeric value for RL', 'error');
      return;
    }
    try {
      await boreholeApi.updateBorehole(borehole.id, { rl: parsed });
      setBoreholeDetail((prev) => (prev ? { ...prev, rl: parsed } : { ...borehole, rl: parsed }));
      setRlModalOpen(false);
      addToast(`Ground / Water Level (RL) updated to ${parsed.toFixed(2)} m`, 'success');
      await fetchSubResources();
      if (typeof refreshAll === 'function') refreshAll();
    } catch (err) {
      addToast('Failed to update Ground RL: ' + (err.message || 'Error'), 'error');
    }
  };

  // Live Photos
  const allPhotos = useMemo(() => {
    if (photoList.length > 0) return photoList;
    return (photos || []).filter(
      (p) => p.borehole_id === borehole?.id || p.bhNo === bhNo || p.borehole_no === bhNo
    );
  }, [photoList, photos, borehole?.id, bhNo]);

  // Upload States for Right Column
  const fileInputRef = useRef(null);
  const docInputRef = useRef(null);

  // ====================================================================
  // + ADD ROW INLINE DIRECTLY INTO THE TABLE (PRESET SPT / UDS SEQUENCE)
  // ====================================================================
  const getNextPresetLogInterval = (rows) => {
    // Repeating 3.0m cycle matching standard borehole sampling schedule:
    // +0.50 (SPT, 0.45m) -> +2.00 (SPT, 0.45m) -> +3.00 (UDS, 0.45m)
    const offsets = [
      { offset: 0.5, sampleType: 'SPT' },
      { offset: 2.0, sampleType: 'SPT' },
      { offset: 3.0, sampleType: 'UDS' }
    ];

    if (!rows || rows.length === 0) {
      return { from: '0.50', to: '0.95', sampleType: 'SPT' };
    }

    const lastRow = rows[rows.length - 1];
    const lastFrom = parseFloat(lastRow?.from);
    const lastTo = parseFloat(lastRow?.to);
    const threshold = Math.max(
      isNaN(lastFrom) ? 0 : lastFrom + 0.05,
      isNaN(lastTo) ? 0 : lastTo - 0.001
    );

    const startCycle = Math.max(0, Math.floor(threshold / 3) - 1);
    for (let cycle = startCycle; cycle < startCycle + 100; cycle++) {
      const base = cycle * 3;
      for (const step of offsets) {
        const candidateFrom = Number((base + step.offset).toFixed(2));
        if (candidateFrom >= threshold) {
          return {
            from: candidateFrom.toFixed(2),
            to: (candidateFrom + 0.45).toFixed(2),
            sampleType: step.sampleType
          };
        }
      }
    }

    const fallbackFrom = isNaN(lastTo) ? 0.5 : lastTo;
    return {
      from: fallbackFrom.toFixed(2),
      to: (fallbackFrom + 0.45).toFixed(2),
      sampleType: 'SPT'
    };
  };

  const handleAddRow = () => {
    const { from: nextFrom, to: nextTo, sampleType: nextType } = getNextPresetLogInterval(logRows);
    const isSpt = nextType === 'SPT';

    const newId = `row-temp-${Date.now()}`;

    const newRow = {
      id: newId,
      from: nextFrom,
      to: nextTo,
      sampleType: nextType,
      description: '',
      n1: isSpt ? '' : '-',
      n2: isSpt ? '' : '-',
      n3: isSpt ? '' : '-',
      n: isSpt ? '' : '-',
      tcr: '-',
      scr: '-',
      rqd: '-',
      remarks: '',
      isEditing: true,
      isNew: true
    };

    setLogRows((prev) => [...prev, newRow]);
    addToast(`Added ${nextType} (${nextFrom}m - ${nextTo}m). Enter N value & details, then click Save (✓).`, 'info');
  };

  // SPT Refusal helpers (e.g. "50/3cm")
  const isRefusalValue = (val) => /^50\s*\//i.test(String(val ?? '').trim());
  const getRefusalPenetration = (val) => {
    const m = String(val ?? '').trim().match(/^50\s*\/\s*([\d.]*)/i);
    return m ? m[1] : '';
  };
  const formatRefusalValue = (pen) => {
    const clean = String(pen ?? '').replace(/cm/gi, '').trim();
    return clean ? `50/${clean}cm` : '50/';
  };

  const computeTotalNWithRefusal = (updatedRow) => {
    if (['n1', 'n2', 'n3'].some((f) => isRefusalValue(updatedRow[f]))) {
      return '100';
    }
    const n2Val = parseInt(updatedRow.n2, 10) || 0;
    const n3Val = parseInt(updatedRow.n3, 10) || 0;
    const total = n2Val + n3Val;
    return total > 0 ? String(total) : '';
  };

  const handleToggleRefusal = (rowId, field, checked) => {
    setLogRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const updated = {
          ...row,
          [field]: checked ? '50/' : ''
        };
        updated.n = computeTotalNWithRefusal(updated);
        return updated;
      })
    );
  };

  const handleUpdateRefusalPenetration = (rowId, field, penVal) => {
    setLogRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const updated = {
          ...row,
          [field]: formatRefusalValue(penVal)
        };
        updated.n = computeTotalNWithRefusal(updated);
        return updated;
      })
    );
  };

  // Update cell during editing
  const handleUpdateRowCell = (rowId, field, val) => {
    setLogRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const updated = { ...row, [field]: val };

        // Auto-recalculate Total N if N1/N2/N3 changes (handling refusal values too)
        if (field === 'n1' || field === 'n2' || field === 'n3') {
          updated.n = computeTotalNWithRefusal(updated);
        }

        // Adjust defaults when Sample Type changes
        if (field === 'sampleType') {
          if (val === 'RC') {
            updated.n1 = '-';
            updated.n2 = '-';
            updated.n3 = '-';
            updated.n = '-';
            if (updated.tcr === '-') updated.tcr = '';
            if (updated.scr === '-') updated.scr = '';
            if (updated.rqd === '-') updated.rqd = '';
          } else if (val === 'SPT') {
            if (updated.n1 === '-') updated.n1 = '';
            if (updated.n2 === '-') updated.n2 = '';
            if (updated.n3 === '-') updated.n3 = '';
            updated.tcr = '-';
            updated.scr = '-';
            updated.rqd = '-';
          } else if (val === 'UDS' || val === 'DS') {
            updated.n1 = '-';
            updated.n2 = '-';
            updated.n3 = '-';
            updated.n = '-';
            updated.tcr = '-';
            updated.scr = '-';
            updated.rqd = '-';
          }
        }

        return updated;
      })
    );
  };

  // Save row directly into database 'samples' table
  const handleSaveRow = async (rowId) => {
    const row = logRows.find((r) => r.id === rowId);
    if (!row || !borehole?.id) return;

    try {
      const parsedFrom = parseFloat(row.from);
      const parsedTo = parseFloat(row.to);
      const fromDepth = isNaN(parsedFrom) ? 0 : parsedFrom;
      const toDepth = isNaN(parsedTo) ? (fromDepth + 0.45) : parsedTo;
      const n2Val = parseInt(row.n2) || 0;
      const n3Val = parseInt(row.n3) || 0;
      const totalN = parseInt(row.n) || (n2Val + n3Val) || 0;

      // 1. Prepare payload for DB 'samples' table
      const samplePayload = {
        sample_code: `${bhNo}-${row.sampleType || 'SPT'}-${fromDepth.toFixed(2)}`,
        borehole_id: borehole.id,
        project_id: borehole.project_id,
        sample_type: row.sampleType || 'SPT',
        depth_from: fromDepth,
        depth_to: toDepth,
        n1: row.sampleType === 'SPT' ? row.n1 : '-',
        n2: row.sampleType === 'SPT' ? row.n2 : '-',
        n3: row.sampleType === 'SPT' ? row.n3 : '-',
        n_value: row.sampleType === 'SPT' ? (row.n || String(totalN)) : '-',
        tcr: row.sampleType === 'RC' ? row.tcr : '-',
        scr: row.sampleType === 'RC' ? row.scr : '-',
        rqd: row.sampleType === 'RC' ? row.rqd : '-',
        soil_description: row.description || '',
        remarks: row.remarks !== '-' ? (row.remarks || '') : '',
        status: 'COLLECTED'
      };

      if (row.sampleType === 'UDS') {
        samplePayload.uds = {
          length_mm: 450,
          recovery_percent: 90,
          sample_condition: 'Undisturbed'
        };
      }

      if (row.sampleType === 'RC') {
        samplePayload.rock_core = {
          recovery_percent: parseFloat(row.tcr) || null,
          core_length: parseFloat(row.scr) || null,
          rqd_percent: parseFloat(row.rqd) || null,
          rock_type: row.description || 'Rock'
        };
      }

      // 2. Save directly to DB samples table (1:1 record, NO duplicate secondary tables)
      if (row.sampleId && !row.isNew && !row.id.startsWith('row-temp-')) {
        await sampleApi.updateSample(row.sampleId, samplePayload);
      } else {
        await sampleApi.createSample(samplePayload);
      }

      // 3. Auto-sync borehole status & actual depth dynamically based on all rows
      const updatedRows = logRows.map(r => r.id === rowId ? { ...r, to: toDepth, from: fromDepth } : r);
      let calculatedMaxDepth = 0;
      for (const r of updatedRows) {
        const tD = parseFloat(r.to);
        const fD = parseFloat(r.from);
        if (!isNaN(tD) && tD > calculatedMaxDepth) calculatedMaxDepth = tD;
        if (!isNaN(fD) && fD > calculatedMaxDepth) calculatedMaxDepth = fD;
      }

      const autoStatus = (plannedDepth > 0 && calculatedMaxDepth >= plannedDepth)
        ? 'COMPLETED'
        : (calculatedMaxDepth > 0 ? 'IN_PROGRESS' : 'NOT_STARTED');

      try {
        await boreholeApi.updateBorehole(borehole.id, { actual_depth: calculatedMaxDepth, status: autoStatus });
        setBoreholeDetail((prev) => (prev ? { ...prev, actual_depth: calculatedMaxDepth, status: autoStatus } : null));
      } catch (errSync) {
        console.warn('Auto status sync:', errSync);
      }

      // Refresh data strictly from database
      const pctDisplay = plannedDepth > 0 ? `${Math.min(100, Math.round((calculatedMaxDepth / plannedDepth) * 100))}%` : '';
      addToast(`Sample saved! Status: ${autoStatus.replace('_', ' ')} (${calculatedMaxDepth.toFixed(2)} m ${pctDisplay ? `• ${pctDisplay}` : ''})`, 'success');
      await fetchSubResources();
      if (refreshAll) refreshAll();
    } catch (err) {
      console.error('Failed to save row to backend samples table:', err);
      // Still set isEditing to false for smooth UX
      setLogRows((prev) =>
        prev.map((r) => (r.id === rowId ? { ...r, isEditing: false, isNew: false } : r))
      );
      addToast('Row saved locally (network error saving to DB)', 'info');
    }
  };

  // Cancel editing
  const handleCancelRow = (rowId) => {
    setLogRows((prev) => {
      const row = prev.find((r) => r.id === rowId);
      if (row?.isNew || row?.id.startsWith('row-temp-')) {
        return prev.filter((r) => r.id !== rowId);
      }
      return prev.map((r) => (r.id === rowId ? { ...r, isEditing: false } : r));
    });
  };

  // Delete row directly from database samples table & auto-recalculate status and depth
  const handleDeleteRow = async (rowId) => {
    const row = logRows.find((r) => r.id === rowId);
    try {
      if (row?.sampleId) {
        await sampleApi.deleteSample(row.sampleId);
      }
      if (row?.sptId) {
        await boreholeApi.deleteSPT(borehole.id, row.sptId);
      }

      // 1. Calculate remaining rows depth and new status immediately
      const remainingRows = logRows.filter((r) => r.id !== rowId);
      setLogRows(remainingRows);

      let newDepth = 0;
      for (const r of remainingRows) {
        const toD = parseFloat(r.to);
        const fromD = parseFloat(r.from);
        if (!isNaN(toD) && toD > newDepth) newDepth = toD;
        if (!isNaN(fromD) && fromD > newDepth) newDepth = fromD;
      }

      const newStatus = (plannedDepth > 0 && newDepth >= plannedDepth)
        ? 'COMPLETED'
        : (newDepth > 0 ? 'IN_PROGRESS' : 'NOT_STARTED');

      // 2. Sync backend & local state
      try {
        await boreholeApi.updateBorehole(borehole.id, { actual_depth: newDepth, status: newStatus });
        setBoreholeDetail((prev) => (prev ? { ...prev, actual_depth: newDepth, status: newStatus } : null));
      } catch (errSync) {
        console.warn('Sync on delete error:', errSync);
      }

      addToast(
        newDepth === 0
          ? 'All depths deleted — Borehole reset to Not Started (0.00 m / 0%)'
          : `Sample deleted — Status reverted to ${newStatus.replace('_', ' ')} (${newDepth.toFixed(2)} m)`,
        'info'
      );

      await fetchSubResources();
      if (refreshAll) refreshAll();
    } catch (err) {
      console.error('Failed to delete sample:', err);
      setLogRows((prev) => prev.filter((r) => r.id !== rowId));
      addToast('Row removed', 'info');
    }
  };

  const borelogFileInputRef = useRef(null);

  // Download Excel Template for Borehole Log (Matching Samples_template_BH-67.xlsx)
  const handleDownloadBorelogTemplate = async () => {
    try {
      if (borehole?.id) {
        await boreholeApi.downloadSamplesTemplate(borehole.id, `Samples_template_${bhNo}.xlsx`);
        addToast(`Downloading Samples_template_${bhNo}.xlsx...`, 'info');
        return;
      }
    } catch (e) {
      console.warn('Backend template download failed, using client fallback', e);
    }

    // Client-side fallback template
    const csvContent =
      '\uFEFF' +
      'From Depth (m),To Depth (m),Sample Type,Sample ID,N1 (0-15cm),N2 (15-30cm),N3 (30-45cm),N (N2+N3),TCR (%),SCR (%),RQD (%),Sample Remarks\n' +
      `0.50,0.95,UDS,UDS/${bhNo}/01,,,,,,,,Undisturbed soil sample\n` +
      '1.50,1.95,SPT,SPT-01,4,7,9,16,,,,Medium dense sand\n' +
      `3.00,3.45,UDS,UDS/${bhNo}/02,,,,,,,,Undisturbed sample\n` +
      '4.50,4.95,SPT,SPT-02,6,11,14,25,,,,Dense silty sand\n' +
      '6.00,6.45,DS,DS-01,,,,,,,,Disturbed sample\n' +
      '28.00,30.00,CORE,CR-01,,,,,85,60,45,Jointed core fragments\n' +
      '30.00,31.50,CORE,CR-02,,,,,92,75,65,Sound core recovered\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Samples_template_${bhNo}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Samples Excel Template downloaded!', 'success');
  };

  // Upload Excel / CSV file for Borehole Log (Data Entry)
  const handleUploadBorelogExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !borehole?.id) return;

    try {
      // 1. Try uploading to backend Excel parser (supports .xlsx, .xls, .csv matching Python Software)
      try {
        const res = await boreholeApi.uploadSamplesExcel(borehole.id, file);
        if (res && (res.data?.imported_count !== undefined || res.success)) {
          const count = res.data?.imported_count || 0;
          addToast(res.message || `Successfully imported ${count} sample records from ${file.name}!`, 'success');
          await fetchSubResources();
          if (refreshAll) refreshAll();
          return;
        }
      } catch (backendErr) {
        console.warn('Backend Excel upload failed:', backendErr);
        const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
        if (isExcel) {
          addToast(backendErr?.message || 'Failed to import Excel file. Please verify column headers.', 'error');
          return;
        }
      }

      // 2. Client-side fallback parser for CSV files
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        addToast('Uploaded file does not have enough data rows.', 'error');
        return;
      }

      const startIndex = lines[0].toLowerCase().includes('from') ? 1 : 0;
      let importedCount = 0;

      for (let i = startIndex; i < lines.length; i++) {
        const rawLine = lines[i];
        const cols = rawLine
          .split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/)
          .map((c) => c.replace(/^["']|["']$/g, '').trim());

        if (cols.length >= 2) {
          const fromDepth = parseFloat(cols[0]);
          const toDepth = parseFloat(cols[1]);
          if (!isNaN(fromDepth) && !isNaN(toDepth)) {
            const rawType = (cols[2] || 'SPT').toUpperCase();
            const sType = (rawType.includes('CORE') || rawType.includes('ROCK') || rawType === 'RC') ? 'RC' : (rawType.includes('UDS') ? 'UDS' : (rawType.includes('DS') ? 'DS' : 'SPT'));
            const sId = cols[3] || `${bhNo}-${sType}-${String(Math.floor(fromDepth)).padStart(2, '0')}`;
            const n1Val = cols[4] || '-';
            const n2Val = cols[5] || '-';
            const n3Val = cols[6] || '-';
            let nVal = cols[7] || '-';
            if ((!nVal || nVal === '-') && n2Val !== '-' && n3Val !== '-') {
              const sum = (parseInt(n2Val) || 0) + (parseInt(n3Val) || 0);
              if (sum > 0) nVal = String(sum);
            }
            const tcrVal = cols[8] || '-';
            const scrVal = cols[9] || '-';
            const rqdVal = cols[10] || '-';
            const remVal = cols[11] || '';

            const samplePayload = {
              sample_code: sId,
              borehole_id: borehole.id,
              project_id: borehole.project_id,
              sample_type: sType,
              depth_from: fromDepth,
              depth_to: toDepth,
              n1: sType === 'SPT' ? n1Val : '-',
              n2: sType === 'SPT' ? n2Val : '-',
              n3: sType === 'SPT' ? n3Val : '-',
              n_value: sType === 'SPT' ? nVal : '-',
              tcr: sType === 'RC' ? tcrVal : '-',
              scr: sType === 'RC' ? scrVal : '-',
              rqd: sType === 'RC' ? rqdVal : '-',
              soil_description: remVal,
              remarks: remVal,
              status: 'COLLECTED'
            };

            if (sType === 'RC') {
              samplePayload.rock_core = {
                recovery_percent: parseFloat(tcrVal) || null,
                core_length: parseFloat(scrVal) || null,
                rqd_percent: parseFloat(rqdVal) || null,
                rock_type: remVal
              };
            }

            try {
              await sampleApi.createSample(samplePayload);
              importedCount++;
            } catch (err) {
              console.warn('Row create error:', err);
            }
          }
        }
      }

      if (importedCount > 0) {
        addToast(`Successfully imported ${importedCount} Borehole Log entries into database!`, 'success');
        await fetchSubResources();
        if (refreshAll) refreshAll();
      } else {
        addToast('No valid rows could be imported from the file.', 'error');
      }
    } catch (err) {
      console.error('Failed to parse Borehole Log Excel file:', err);
      addToast('Error processing file. Please use standard CSV/Excel format.', 'error');
    } finally {
      if (borelogFileInputRef.current) borelogFileInputRef.current.value = '';
    }
  };

  // Handle Photo Upload (Real user uploaded image file)
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !borehole?.id) return;

    // Reset input so user can re-upload if needed
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Data = reader.result;
        await boreholeApi.uploadPhoto(borehole.id, {
          category: 'Field Photo',
          description: file.name,
          file_name: file.name,
          file_url: base64Data,
          thumbnail_url: base64Data
        });
        addToast(`Photo "${file.name}" uploaded successfully!`, 'success');
        await fetchSubResources();
        if (typeof refreshAll === 'function') refreshAll();
      } catch (err) {
        addToast('Failed to upload photo: ' + (err.message || 'Error'), 'error');
      }
    };
    reader.onerror = () => {
      addToast('Failed to read image file', 'error');
    };
    reader.readAsDataURL(file);
  };

  // Handle Document Upload
  const handleDocUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !borehole?.id) return;
    if (file.size > 25 * 1024 * 1024) {
      addToast('Document exceeds 25 MB limit', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await boreholeApi.uploadDocument(borehole.id, {
          document_type: 'Field Log Sheet',
          file_name: file.name,
          file_url: reader.result,
          file_type: file.type,
          file_size: file.size
        });
        addToast('Document uploaded successfully!', 'success');
        fetchSubResources();
        if (typeof refreshAll === 'function') refreshAll();
      } catch (err) {
        addToast('Failed to upload document: ' + (err.message || 'Error'), 'error');
      }
    };
    reader.onerror = () => {
      addToast('Failed to read document file', 'error');
    };
    reader.readAsDataURL(file);
  };

  if (isLoading && !borehole) {
    return (
      <div className="flex flex-col items-center justify-center h-80 text-slate-500 bg-white rounded-2xl border border-slate-200 p-8 shadow-2xs">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-semibold text-slate-800">Loading Borehole Log...</p>
      </div>
    );
  }

  if (!borehole) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-slate-500 bg-white rounded-2xl border border-slate-200 p-8">
        <FolderOpen className="w-12 h-12 stroke-1 text-slate-300 mb-2" />
        <p className="text-sm font-semibold text-slate-700">No Borehole Selected</p>
        <button
          type="button"
          onClick={() => navigate('/boreholes')}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold text-blue-600"
        >
          View Boreholes List
        </button>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 pb-12 font-sans text-slate-800 animate-in fade-in duration-200">
      {/* 1. COMPACT BACK LINK */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      {/* 2. UNIFIED HERO HEADER + METADATA STRIP + TABS */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Top Hero Banner with Drilling Rig Backdrop */}
        <div className="relative bg-gradient-to-r from-white via-blue-50/35 to-blue-100/45 px-5 py-4 sm:py-5">
          <div
            className="hidden md:block absolute right-0 top-0 bottom-0 w-full md:w-[62%] lg:w-[54%] pointer-events-none opacity-95 brightness-95 contrast-105"
            style={{
              backgroundImage: `url(${heroRigImg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'right 68%',
              maskImage: 'linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0) 96%)',
              WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0) 96%)'
            }}
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Left: Icon Tile + Borehole Switcher + Status + Project Name */}
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
                <Layers className="w-5 h-5" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                    Borehole: <span className="text-blue-700 font-black">{bhNo}</span>
                  </h1>

                  <StatusBadge status={statusLabel} size="sm" />
                </div>

                <p className="text-xs text-slate-600 mt-1 truncate">
                  Project:{' '}
                  {project?.id ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${project.id}`)}
                      className="font-semibold text-slate-800 hover:text-blue-600 hover:underline cursor-pointer"
                    >
                      {projectName}
                    </button>
                  ) : (
                    <span className="font-semibold text-slate-800">{projectName}</span>
                  )}
                </p>
              </div>
            </div>

            {/* Right: Edit Borehole & More Actions */}
            <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
              <button
                type="button"
                onClick={() => setEditDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-white/95 hover:bg-blue-50 text-xs font-bold text-blue-700 shadow-xs backdrop-blur-xs transition cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Edit Borehole</span>
              </button>

              <div className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 shadow-xs">
                <ActionMenu
                  title="Borehole Actions"
                  items={[
                    {
                      label: 'Edit Borehole',
                      icon: Edit2,
                      onClick: () => setEditDrawerOpen(true)
                    },
                    {
                      label: 'Print Borelog Sheet',
                      icon: Printer,
                      onClick: () => window.print()
                    }
                  ]}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Metadata & Progress Summary Strip */}
        <div className="border-t border-slate-200/80 px-5 py-3.5 bg-white flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-x-4 gap-y-3 text-xs flex-1">
            <div className="flex items-start gap-2 min-w-0">
              <Compass className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Chainage</div>
                <div className="font-bold text-slate-900 font-mono truncate">{chainageText}</div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Location</div>
                <div className="font-bold text-slate-800 truncate" title={locationText}>{locationText}</div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0 group/rl">
              <Layers className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-semibold text-slate-400">Ground RL</span>
                  <button
                    type="button"
                    onClick={handleEditGroundRL}
                    className="opacity-70 hover:opacity-100 text-blue-600 hover:bg-blue-50 rounded p-0.5 cursor-pointer"
                    title="Edit Borehole Ground / Water RL"
                  >
                    <Edit2 className="w-2.5 h-2.5" />
                  </button>
                </div>
                <div className="font-bold text-slate-900 font-mono">
                  {hasGroundRL ? `${baseRL.toFixed(2)} m` : '-'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0">
              <Target className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Planned Depth</div>
                <div className="font-bold text-slate-900 font-mono">{plannedDepth.toFixed(2)} m</div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0">
              <ArrowDown className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Current Depth</div>
                <div className="font-extrabold text-blue-600 font-mono">{actualDepth.toFixed(2)} m</div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Start Date</div>
                <div className="font-semibold text-slate-800 font-mono truncate">{startDateText}</div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">End Date</div>
                <div className="font-semibold text-slate-800 font-mono truncate">{endDateText}</div>
              </div>
            </div>

            <div className="flex items-start gap-2 min-w-0">
              <User className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">Site Manager</div>
                <div className="font-semibold text-slate-800 truncate" title={drillerName}>{drillerName}</div>
              </div>
            </div>
          </div>

          {/* Right: Circular Progress Donut */}
          <div className="flex items-center pt-3 xl:pt-0 border-t xl:border-t-0 xl:border-l border-slate-200 xl:pl-5 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 48 48">
                  <circle cx="24" cy="24" r="19" stroke="#E2E8F0" strokeWidth="4.5" fill="transparent" />
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    stroke={progressPct >= 100 ? '#10B981' : '#2563EB'}
                    strokeWidth="4.5"
                    fill="transparent"
                    strokeDasharray={`${((Math.min(100, progressPct) / 100) * 119.4).toFixed(1)} 119.4`}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-[11px] font-extrabold text-slate-900 tabular-nums">
                  {progressPct}%
                </span>
              </div>
              <div className="text-[11px] leading-tight">
                <div className="font-bold text-slate-800">Drilling</div>
                <div className="text-slate-500 font-medium">Progress</div>
              </div>
            </div>
          </div>
        </div>

        {/* 2.5 MAIN NAVIGATION TABS */}
        <div className="border-t border-slate-200/80 bg-slate-50/50 px-4 py-2.5 flex items-center gap-2 overflow-x-auto scrollbar-none touch-pan-x overscroll-x-contain">
          <button
            type="button"
            onClick={() => setActiveMainTab('data_entry')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap ${
              activeMainTab === 'data_entry'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{siteManagerOnly ? '1. Borehole Log (Data Entry)' : '1. Borehole Log & Strata (Data Entry)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('field_permeability')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap ${
              activeMainTab === 'field_permeability'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Gauge className="w-4 h-4" />
            <span>2. Field Permeability Test</span>
          </button>

          {!siteManagerOnly && (
            <>
              <button
                type="button"
                onClick={() => setActiveMainTab('water_signatures')}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap ${
                  activeMainTab === 'water_signatures'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <Droplets className="w-4 h-4" />
                <span>3. Water Level, Remarks & Signatures</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMainTab('borelog_pdf')}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap ${
                  activeMainTab === 'borelog_pdf'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>4. Generate Borehole LOG PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMainTab('rfi_pdf')}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap ${
                  activeMainTab === 'rfi_pdf'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <CheckSquare className="w-4 h-4" />
                <span>5. Generate RFI PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. MAIN WORKSPACE: BOREHOLE LOG TABLE (LEFT) + PHOTOS & DOCS (RIGHT)      */}
      {/* ========================================================================= */}
      {activeMainTab === 'data_entry' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 animate-in fade-in duration-150">

          {/* LEFT COLUMN: BOREHOLE LOG (DATA ENTRY) TABLE + SOIL & ROCK STRATIFICATION */}
          <div className="xl:col-span-9 space-y-6">

            {/* TABLE 1: BOREHOLE LOG (DATA ENTRY) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-4">

              {/* Table Header Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                      Borehole Log <span className="text-xs sm:text-sm font-semibold text-slate-500">(Data Entry)</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Depth strata, SPT penetration blows, rock core recovery and visual lithology symbols
                    </p>
                  </div>
                </div>

                {/* Action Buttons: Excel Template, Upload Excel, + Add Row */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    ref={borelogFileInputRef}
                    accept=".csv,.xlsx,.xls,.tsv,.txt"
                    onChange={handleUploadBorelogExcel}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={handleDownloadBorelogTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl shadow-2xs transition cursor-pointer"
                    title="Download Excel/CSV Template with columns: From, To, Sample Type, Description, N1, N2, N3, N, TCR, SCR, RQD, Remarks"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    <span>Excel Template</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => borelogFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer"
                    title="Upload filled Excel / CSV file"
                  >
                    <Upload className="w-3.5 h-3.5 text-blue-600" />
                    <span>Upload Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition transform active:scale-97 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Add Row</span>
                  </button>
                </div>
              </div>

              {/* TABLE MATCHING USER SCREENSHOT COLUMNS EXACTLY */}
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto overflow-y-auto max-h-[480px] rounded-xl border border-slate-200 shadow-2xs touch-pan-x overscroll-x-contain">
                <table className="w-full text-left text-xs text-slate-800 border-collapse">

                  {/* Grouped Header Rows (Sticky on vertical scroll) */}
                  <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-bold text-slate-700 border-b border-slate-200 shadow-2xs select-none">
                    <tr>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 text-center min-w-[68px] bg-slate-50">
                        From<br /><span className="text-[10px] text-slate-400 font-normal">(m)</span>
                      </th>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 text-center min-w-[68px] bg-slate-50">
                        To<br /><span className="text-[10px] text-slate-400 font-normal">(m)</span>
                      </th>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 text-center min-w-[80px] bg-slate-100/90">
                        RL<br /><span className="text-[10px] text-slate-400 font-normal">(m)</span>
                      </th>
                      <th rowSpan={2} className="py-2.5 px-2.5 border-r border-slate-200 text-center w-16 bg-slate-50">
                        Sample<br />Type
                      </th>
                      <th rowSpan={2} className="py-2.5 px-2.5 border-r border-slate-200 text-center w-16 bg-slate-50">
                        Symbol
                      </th>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 min-w-[200px] bg-slate-50">
                        Soil / Rock Description
                      </th>

                      {/* Grouped: SPT Value */}
                      <th colSpan={4} className="py-1 px-2 border-r border-slate-200 text-center text-blue-700">
                        SPT Value
                      </th>

                      {/* Grouped: Rock Recovery (%) */}
                      <th colSpan={2} className="py-1 px-2 border-r border-slate-200 text-center bg-slate-100/90">
                        Rock Recovery (%)
                      </th>

                      <th rowSpan={2} className="py-2.5 px-2 border-r border-slate-200 text-center w-14 bg-slate-50">
                        RQD<br /><span className="text-[10px] text-slate-400 font-normal">(%)</span>
                      </th>
                      <th rowSpan={2} className="py-2.5 px-3 border-r border-slate-200 min-w-[100px] bg-slate-50">
                        Remarks
                      </th>
                      <th rowSpan={2} className="py-2.5 px-2 text-center w-16 bg-slate-50">
                        Action
                      </th>
                    </tr>

                    {/* Sub-header row for SPT (N1, N2, N3, N) & Rock Recovery (TCR, SCR) */}
                    <tr className="border-t border-slate-200 text-[10px]">
                      <th className="py-1 px-1.5 border-r border-slate-200 text-center w-10 bg-slate-50">N1</th>
                      <th className="py-1 px-1.5 border-r border-slate-200 text-center w-10 bg-slate-50">N2</th>
                      <th className="py-1 px-1.5 border-r border-slate-200 text-center w-10 bg-slate-50">N3</th>
                      <th className="py-1 px-2 border-r border-slate-200 text-center w-11 bg-blue-50 font-black text-blue-700">N</th>
                      <th className="py-1 px-1.5 border-r border-slate-200 text-center w-11 bg-slate-50">TCR</th>
                      <th className="py-1 px-1.5 border-r border-slate-200 text-center w-11 bg-slate-50">SCR</th>
                    </tr>
                  </thead>

                  {/* Table Body */}
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {logRows.map((row, idx) => {
                      if (row.isEditing) {
                        // Editable Row (Added on "+ Add Row" or Edit click)
                        return (
                          <tr key={row.id} className="bg-blue-50/40 border-2 border-blue-400 animate-in fade-in">
                            {/* From (m) */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <input
                                type="number"
                                step="0.01"
                                value={row.from}
                                onChange={(e) => handleUpdateRowCell(row.id, 'from', e.target.value)}
                                className="w-16 bg-white border border-blue-300 rounded py-0.5 px-1 font-mono text-center text-xs font-bold"
                              />
                            </td>

                            {/* To (m) */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <input
                                type="number"
                                step="0.01"
                                value={row.to}
                                onChange={(e) => handleUpdateRowCell(row.id, 'to', e.target.value)}
                                className="w-16 bg-white border border-blue-300 rounded py-0.5 px-1 font-mono text-center text-xs font-bold"
                              />
                            </td>

                            {/* RL (m) - All merged column across all rows, displaying borehole details RL */}
                            {idx === 0 && (
                              <td
                                rowSpan={logRows.length}
                                className="py-3 px-2 text-center font-mono font-bold text-xs text-slate-900 bg-slate-50/70 border-r border-slate-200 align-middle select-none group/rlcol"
                                title="Borehole Reduced Level (Ground / Water RL)"
                              >
                                <div className="flex flex-col items-center justify-center gap-1.5 py-2">
                                  <span className="font-extrabold text-blue-600 text-sm">
                                    {hasGroundRL ? parseFloat(effectiveBorehole.rl).toFixed(2) : '-'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={handleEditGroundRL}
                                    className="opacity-0 group-hover/rlcol:opacity-100 transition inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-700 bg-white border border-blue-200 rounded px-1.5 py-0.5 shadow-2xs cursor-pointer"
                                    title="Edit Borehole Ground RL"
                                  >
                                    <Edit2 className="w-2.5 h-2.5" />
                                    <span>Edit</span>
                                  </button>
                                </div>
                              </td>
                            )}

                            {/* Sample Type */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <select
                                value={row.sampleType}
                                onChange={(e) => handleUpdateRowCell(row.id, 'sampleType', e.target.value)}
                                className="bg-white border border-blue-300 rounded py-0.5 px-1 text-xs font-bold cursor-pointer"
                              >
                                <option value="-">-</option>
                                <option value="SPT">SPT</option>
                                <option value="UDS">UDS</option>
                                <option value="DS">DS</option>
                                <option value="RC">RC</option>
                              </select>
                            </td>

                            {/* Symbol */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <SoilSymbol description={row.description} sampleType={row.sampleType} />
                            </td>

                            {/* Soil / Rock Description */}
                            <td className="py-2 px-2 border-r border-slate-200">
                              <input
                                type="text"
                                value={row.description}
                                onChange={(e) => handleUpdateRowCell(row.id, 'description', e.target.value)}
                                placeholder="Description"
                                className="w-full bg-white border border-blue-300 rounded py-0.5 px-1.5 text-xs font-semibold"
                              />
                            </td>

                            {/* N1, N2, N3 with Refusal Criteria Checkbox + Penetration Input */}
                            {['n1', 'n2', 'n3'].map((nField) => {
                              const refChecked = isRefusalValue(row[nField]);
                              const penVal = getRefusalPenetration(row[nField]);
                              return (
                                <td key={nField} className="py-1.5 px-1 text-center border-r border-slate-200 align-top">
                                  <div className="flex flex-col items-center gap-1">
                                    {refChecked ? (
                                      <div className="inline-flex items-center bg-amber-50 border border-amber-400 rounded px-1 py-0.5 text-[10px] font-mono font-bold text-amber-900">
                                        <span>50/</span>
                                        <input
                                          type="text"
                                          value={penVal}
                                          onChange={(e) => handleUpdateRefusalPenetration(row.id, nField, e.target.value)}
                                          disabled={row.sampleType !== 'SPT'}
                                          placeholder="3"
                                          className="w-6 bg-white border border-amber-300 rounded px-0.5 text-center font-mono text-[10px] font-bold text-slate-900 mx-0.5"
                                          title="Penetration (cm) for 50 blows"
                                        />
                                        <span>cm</span>
                                      </div>
                                    ) : (
                                      <input
                                        type="text"
                                        value={row[nField]}
                                        onChange={(e) => handleUpdateRowCell(row.id, nField, e.target.value)}
                                        disabled={row.sampleType !== 'SPT'}
                                        className="w-10 bg-white border border-blue-300 rounded py-0.5 px-0.5 text-center font-mono text-xs font-bold disabled:bg-slate-100"
                                      />
                                    )}
                                    {row.sampleType === 'SPT' && (
                                      <label
                                        className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-800 cursor-pointer select-none"
                                        title="Refusal Criteria (50 blows)"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={refChecked}
                                          onChange={(e) => handleToggleRefusal(row.id, nField, e.target.checked)}
                                          className="w-3 h-3 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                                        />
                                        <span>Refusal</span>
                                      </label>
                                    )}
                                  </div>
                                </td>
                              );
                            })}

                            {/* N (Total N: auto-calculated from N2+N3 or directly editable) */}
                            <td className="py-2 px-1 text-center font-mono font-black text-xs text-blue-700 bg-blue-50/40 border-r border-slate-200">
                              <input
                                type="text"
                                value={row.n}
                                onChange={(e) => handleUpdateRowCell(row.id, 'n', e.target.value)}
                                disabled={row.sampleType !== 'SPT'}
                                placeholder="N"
                                className="w-10 bg-white border border-blue-300 rounded py-0.5 px-0.5 text-center font-mono text-xs font-black text-blue-700 disabled:bg-slate-100 disabled:border-transparent"
                              />
                            </td>

                            {/* TCR */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <input
                                type="text"
                                value={row.tcr}
                                onChange={(e) => handleUpdateRowCell(row.id, 'tcr', e.target.value)}
                                disabled={row.sampleType !== 'RC'}
                                className="w-9 bg-white border border-blue-300 rounded py-0.5 px-0.5 text-center font-mono text-xs font-bold disabled:bg-slate-100"
                              />
                            </td>

                            {/* SCR */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <input
                                type="text"
                                value={row.scr}
                                onChange={(e) => handleUpdateRowCell(row.id, 'scr', e.target.value)}
                                disabled={row.sampleType !== 'RC'}
                                className="w-9 bg-white border border-blue-300 rounded py-0.5 px-0.5 text-center font-mono text-xs font-bold disabled:bg-slate-100"
                              />
                            </td>

                            {/* RQD */}
                            <td className="py-2 px-1 text-center border-r border-slate-200">
                              <input
                                type="text"
                                value={row.rqd}
                                onChange={(e) => handleUpdateRowCell(row.id, 'rqd', e.target.value)}
                                disabled={row.sampleType !== 'RC'}
                                className="w-10 bg-white border border-blue-300 rounded py-0.5 px-0.5 text-center font-mono text-xs font-bold disabled:bg-slate-100"
                              />
                            </td>

                            {/* Remarks */}
                            <td className="py-2 px-1 border-r border-slate-200">
                              <input
                                type="text"
                                value={row.remarks}
                                onChange={(e) => handleUpdateRowCell(row.id, 'remarks', e.target.value)}
                                className="w-full bg-white border border-blue-300 rounded py-0.5 px-1 text-xs"
                              />
                            </td>

                            {/* Action (Save ✓ / Cancel ✕) */}
                            <td className="py-2 px-1 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSaveRow(row.id)}
                                  className="p-1 rounded bg-blue-600 text-white hover:bg-blue-700 shadow-2xs transition cursor-pointer"
                                  title="Save row"
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCancelRow(row.id)}
                                  className="p-1 rounded bg-slate-200 text-slate-600 hover:bg-rose-100 hover:text-rose-600 transition cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      // Normal Display Row
                      return (
                        <tr key={row.id} className="hover:bg-slate-50 transition border-b border-slate-100">
                          <td className="py-2 px-3 text-center font-mono text-xs text-slate-800 border-r border-slate-100 font-semibold whitespace-nowrap">
                            {!isNaN(parseFloat(row.from)) ? parseFloat(row.from).toFixed(2) : row.from}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-xs text-slate-800 border-r border-slate-100 font-semibold whitespace-nowrap">
                            {!isNaN(parseFloat(row.to)) ? parseFloat(row.to).toFixed(2) : row.to}
                          </td>
                          {/* RL (m) - All merged column across all rows, displaying borehole details RL */}
                          {idx === 0 && (
                            <td
                              rowSpan={logRows.length}
                              className="py-3 px-2 text-center font-mono font-bold text-xs text-slate-900 bg-slate-50/70 border-r border-slate-200 align-middle select-none group/rlcol"
                              title="Borehole Reduced Level (Ground / Water RL)"
                            >
                              <div className="flex flex-col items-center justify-center gap-1.5 py-2">
                                <span className="font-extrabold text-blue-600 text-sm">
                                  {hasGroundRL ? parseFloat(effectiveBorehole.rl).toFixed(2) : '-'}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleEditGroundRL}
                                  className="opacity-0 group-hover/rlcol:opacity-100 transition inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-700 bg-white border border-blue-200 rounded px-1.5 py-0.5 shadow-2xs cursor-pointer"
                                  title="Edit Borehole Ground RL"
                                >
                                  <Edit2 className="w-2.5 h-2.5" />
                                  <span>Edit</span>
                                </button>
                              </div>
                            </td>
                          )}
                          <td className="py-2 px-2.5 text-center font-bold text-xs border-r border-slate-100">
                            {row.sampleType !== '-' ? (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${row.sampleType === 'SPT'
                                ? 'bg-amber-100 text-amber-800'
                                : row.sampleType === 'UDS'
                                  ? 'bg-sky-100 text-sky-800'
                                  : row.sampleType === 'DS'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-indigo-100 text-indigo-800'
                                }`}>
                                {row.sampleType}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-center border-r border-slate-100">
                            <SoilSymbol description={row.description} sampleType={row.sampleType} />
                          </td>
                          <td className="py-2 px-3 text-xs text-slate-800 font-medium border-r border-slate-100">
                            {row.description}
                          </td>
                          <td className="py-2 px-1 text-center font-mono text-xs text-slate-600 border-r border-slate-100">
                            {row.n1}
                          </td>
                          <td className="py-2 px-1 text-center font-mono text-xs text-slate-600 border-r border-slate-100">
                            {row.n2}
                          </td>
                          <td className="py-2 px-1 text-center font-mono text-xs text-slate-600 border-r border-slate-100">
                            {row.n3}
                          </td>
                          <td className="py-2 px-1 text-center font-mono font-bold text-xs text-slate-900 border-r border-slate-100 bg-blue-50/30">
                            {row.n}
                          </td>
                          <td className="py-2 px-1 text-center font-mono text-xs text-slate-600 border-r border-slate-100">
                            {row.tcr}
                          </td>
                          <td className="py-2 px-1 text-center font-mono text-xs text-slate-600 border-r border-slate-100">
                            {row.scr}
                          </td>
                          <td className="py-2 px-1 text-center font-mono text-xs text-slate-600 border-r border-slate-100">
                            {row.rqd}
                          </td>
                          <td className="py-2 px-3 text-xs text-slate-500 border-r border-slate-100">
                            {row.remarks}
                          </td>
                          <td className="py-2 px-1 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setLogRows((prev) =>
                                    prev.map((r) => (r.id === row.id ? { ...r, isEditing: true } : r))
                                  );
                                }}
                                className="p-1 text-blue-600 hover:bg-blue-100 rounded transition cursor-pointer"
                                title="Edit row"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(row.id)}
                                className="p-1 text-rose-500 hover:bg-rose-50 rounded transition cursor-pointer"
                                title="Delete row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {logRows.length === 0 && (
                      <tr>
                        <td colSpan={15} className="py-12 text-center text-slate-400 text-xs">
                          <div className="flex flex-col items-center justify-center space-y-2">
                            <FolderOpen className="w-8 h-8 text-slate-300 stroke-1" />
                            <p className="font-semibold text-slate-700">No Borehole Log Records Found in Database for {bhNo}</p>
                            <p className="text-[11px] text-slate-400">
                              This borehole currently has no strata, SPT, or UDS entries. Click{' '}
                              <button
                                type="button"
                                onClick={handleAddRow}
                                className="font-bold text-blue-600 hover:underline cursor-pointer"
                              >
                                Add Row
                              </button>{' '}
                              to create the first entry directly in the database.
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View: Responsive Strata & Sample Cards */}
              <div className="md:hidden space-y-3">
                {logRows.map((row) => {
                  if (row.isEditing) {
                    // Editable Card on Mobile
                    return (
                      <div key={row.id} className="bg-blue-50/40 border-2 border-blue-300 rounded-2xl p-4 shadow-xs space-y-3 animate-in fade-in">
                        <div className="flex items-center justify-between pb-2 border-b border-blue-200">
                          <span className="font-bold text-xs text-blue-800 uppercase tracking-wide">
                            {row.isNew ? 'New Strata / Sample Entry' : 'Edit Entry'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveRow(row.id)}
                              className="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-2xs flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCancelRow(row.id)}
                              className="px-2 py-1 bg-white text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-100 border border-slate-300 shadow-2xs flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase">From (m)</label>
                            <input
                              type="number"
                              step="0.01"
                              value={row.from}
                              onChange={(e) => handleUpdateRowCell(row.id, 'from', e.target.value)}
                              className="w-full bg-white border border-blue-300 rounded-lg p-1.5 font-mono text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase">To (m)</label>
                            <input
                              type="number"
                              step="0.01"
                              value={row.to}
                              onChange={(e) => handleUpdateRowCell(row.id, 'to', e.target.value)}
                              className="w-full bg-white border border-blue-300 rounded-lg p-1.5 font-mono text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase">Sample Type</label>
                            <select
                              value={row.sampleType}
                              onChange={(e) => handleUpdateRowCell(row.id, 'sampleType', e.target.value)}
                              className="w-full bg-white border border-blue-300 rounded-lg p-1.5 text-xs font-bold"
                            >
                              <option value="-">-</option>
                              <option value="SPT">SPT</option>
                              <option value="UDS">UDS</option>
                              <option value="DS">DS</option>
                              <option value="RC">RC</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase">Symbol</label>
                            <input
                              type="text"
                              value={row.symbol}
                              onChange={(e) => handleUpdateRowCell(row.id, 'symbol', e.target.value)}
                              className="w-full bg-white border border-blue-300 rounded-lg p-1.5 font-mono text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase">Soil / Rock Description</label>
                          <textarea
                            rows={2}
                            value={row.description}
                            onChange={(e) => handleUpdateRowCell(row.id, 'description', e.target.value)}
                            className="w-full bg-white border border-blue-300 rounded-lg p-1.5 text-xs"
                            placeholder="e.g. Medium dense brownish silty sand with gravels"
                          />
                        </div>

                        {row.sampleType === 'SPT' && (
                          <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-200 space-y-2">
                            <span className="text-[10px] font-extrabold text-blue-800 uppercase">SPT Blow Counts &amp; N Value</span>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                              {[
                                { field: 'n1', label: 'N1' },
                                { field: 'n2', label: 'N2' },
                                { field: 'n3', label: 'N3' }
                              ].map(({ field, label }) => {
                                const refChecked = isRefusalValue(row[field]);
                                const penVal = getRefusalPenetration(row[field]);
                                return (
                                  <div key={field} className="bg-white/70 rounded-lg p-1.5 border border-blue-200 space-y-1">
                                    <div className="flex items-center justify-between gap-1">
                                      <label className="text-[9px] font-bold text-slate-600">{label}</label>
                                      <label className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-800 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={refChecked}
                                          onChange={(e) => handleToggleRefusal(row.id, field, e.target.checked)}
                                          className="w-3 h-3 rounded border-amber-400 text-amber-600 cursor-pointer"
                                        />
                                        <span>Refusal</span>
                                      </label>
                                    </div>
                                    {refChecked ? (
                                      <div className="flex items-center justify-center bg-amber-50 border border-amber-400 rounded py-0.5 px-1 font-mono text-xs font-bold text-amber-900">
                                        <span>50/</span>
                                        <input
                                          type="text"
                                          value={penVal}
                                          onChange={(e) => handleUpdateRefusalPenetration(row.id, field, e.target.value)}
                                          placeholder="3"
                                          className="w-9 bg-white border border-amber-300 rounded px-1 text-center font-mono text-xs font-bold text-slate-900 mx-0.5"
                                        />
                                        <span className="text-[10px]">cm</span>
                                      </div>
                                    ) : (
                                      <input
                                        type="text"
                                        value={row[field]}
                                        onChange={(e) => handleUpdateRowCell(row.id, field, e.target.value)}
                                        className="w-full bg-white border border-blue-300 rounded py-1 text-center font-mono text-xs font-bold"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                              <div className="bg-white/70 rounded-lg p-1.5 border border-blue-200 flex flex-col justify-between">
                                <label className="text-[9px] font-bold text-blue-700">Total N</label>
                                <input
                                  type="text"
                                  value={row.n}
                                  onChange={(e) => handleUpdateRowCell(row.id, 'n', e.target.value)}
                                  placeholder="N"
                                  className="w-full bg-white border border-blue-300 rounded py-1 text-center font-mono text-xs font-black text-blue-700"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {row.sampleType === 'RC' && (
                          <div className="bg-slate-100/80 p-2.5 rounded-xl border border-slate-200 space-y-1.5">
                            <span className="text-[10px] font-extrabold text-slate-800 uppercase">Rock Core Recovery (%)</span>
                            <div className="grid grid-cols-3 gap-1.5 text-center">
                              <div>
                                <label className="text-[9px] font-bold text-slate-500">TCR (%)</label>
                                <input
                                  type="text"
                                  value={row.tcr}
                                  onChange={(e) => handleUpdateRowCell(row.id, 'tcr', e.target.value)}
                                  className="w-full bg-white border border-blue-300 rounded py-1 text-center font-mono text-xs font-bold"
                                />
                              </div>
                              <div>
                                <label className="text-[9px] font-bold text-slate-500">SCR (%)</label>
                                <input
                                  type="text"
                                  value={row.scr}
                                  onChange={(e) => handleUpdateRowCell(row.id, 'scr', e.target.value)}
                                  className="w-full bg-white border border-blue-300 rounded py-1 text-center font-mono text-xs font-bold"
                                />
                              </div>
                              <div>
                                <label className="text-[9px] font-bold text-slate-500">RQD (%)</label>
                                <input
                                  type="text"
                                  value={row.rqd}
                                  onChange={(e) => handleUpdateRowCell(row.id, 'rqd', e.target.value)}
                                  className="w-full bg-white border border-blue-300 rounded py-1 text-center font-mono text-xs font-bold"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="text-[10px] font-bold text-slate-500 uppercase">Remarks</label>
                          <input
                            type="text"
                            value={row.remarks}
                            onChange={(e) => handleUpdateRowCell(row.id, 'remarks', e.target.value)}
                            className="w-full bg-white border border-blue-300 rounded-lg p-1.5 text-xs"
                          />
                        </div>
                      </div>
                    );
                  }

                  // Display Card on Mobile
                  const thickness = (!isNaN(parseFloat(row.to)) && !isNaN(parseFloat(row.from)))
                    ? (parseFloat(row.to) - parseFloat(row.from)).toFixed(2)
                    : null;

                  return (
                    <div
                      key={row.id}
                      className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3"
                    >
                      {/* Depth Interval & Sample Badge */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-mono font-extrabold text-xs border border-blue-200 shadow-2xs">
                            {row.from}m - {row.to}m
                          </span>
                          {thickness && (
                            <span className="text-[10px] text-slate-500 font-mono font-semibold">
                              (Δ {thickness}m)
                            </span>
                          )}
                          {row.symbol && row.symbol !== '-' && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-[10px]">
                              {row.symbol}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {row.sampleType && row.sampleType !== '-' && (
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              row.sampleType === 'SPT'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : row.sampleType === 'UDS'
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : row.sampleType === 'RC'
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : 'bg-blue-100 text-blue-800 border border-blue-200'
                            }`}>
                              {row.sampleType}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                        {row.description || <span className="text-slate-400 italic">No description provided</span>}
                      </p>

                      {/* SPT / Rock Recovery Metrics */}
                      {(row.sampleType === 'SPT' || (row.n && row.n !== '-')) && (
                        <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-200 flex items-center justify-between text-xs">
                          <div>
                            <span className="text-[10px] text-slate-500 font-medium block">SPT Blows (15/15/15 cm)</span>
                            <span className="font-mono font-semibold text-slate-700 text-xs">
                              {row.n1} / {row.n2} / {row.n3}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-blue-700 font-bold uppercase block">N Value</span>
                            <span className="font-mono font-black text-sm text-blue-800 bg-blue-100 px-2 py-0.5 rounded-md">
                              {row.n}
                            </span>
                          </div>
                        </div>
                      )}

                      {row.sampleType === 'RC' && (
                        <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-center text-xs">
                          <div>
                            <div className="text-[10px] text-slate-400 font-medium">TCR</div>
                            <div className="font-mono font-bold text-slate-800">{row.tcr || '-'}%</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-medium">SCR</div>
                            <div className="font-mono font-bold text-slate-800">{row.scr || '-'}%</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-medium">RQD</div>
                            <div className="font-mono font-bold text-blue-600">{row.rqd || '-'}%</div>
                          </div>
                        </div>
                      )}

                      {/* Remarks */}
                      {row.remarks && row.remarks !== '-' && (
                        <p className="text-[11px] text-slate-500 italic">
                          Remarks: {row.remarks}
                        </p>
                      )}

                      {/* Action Buttons */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLogRows((prev) =>
                              prev.map((r) => (r.id === row.id ? { ...r, isEditing: true } : r))
                            );
                          }}
                          className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg flex items-center gap-1 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}

                {logRows.length === 0 && (
                  <div className="bg-white rounded-2xl p-6 text-center text-slate-400 border border-slate-200 text-xs">
                    No borehole log records found. Click "+ Add Row" above to create an entry.
                  </div>
                )}
              </div>
            </div>

            {/* TABLE 2: SOIL & ROCK STRATIFICATION (UPLOAD / ADD LAYER) MATCHING USER SCREENSHOT */}
            {!siteManagerOnly && (
              <SoilStratificationTable
                boreholeId={borehole?.id}
                boreholeNo={bhNo}
                onStrataUpdated={fetchSubResources}
              />
            )}
          </div>

          {/* RIGHT COLUMN: PHOTOS AND DOCUMENTS */}
          <div className="xl:col-span-3 space-y-5">

            {/* Card 1: Photos */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-900 tracking-tight truncate">
                      Site Photos ({allPhotos.length})
                    </h3>
                    <p className="text-[10px] text-slate-400">Field photographic record</p>
                  </div>
                </div>

                <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow-2xs inline-flex items-center gap-1.5 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    ref={fileInputRef}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Photo List */}
              {allPhotos.length === 0 ? (
                <div className="py-7 px-4 text-center text-slate-500 text-xs border border-dashed border-slate-200 bg-slate-50/50 rounded-xl flex flex-col items-center gap-2">
                  <Camera className="w-7 h-7 text-slate-400 stroke-[1.5]" />
                  <p className="leading-relaxed">No photos uploaded yet.<br />Click Upload to add borehole photos.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {allPhotos.map((p) => (
                    <div key={p.id} className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-50 group hover:border-blue-300 transition shadow-2xs">
                      <div
                        className="relative h-20 overflow-hidden bg-slate-200 cursor-pointer"
                        onClick={() => setPreviewPhotoItem(p)}
                        title="Click to view full size photo"
                      >
                        <AuthImage
                          src={p.thumbnail_url || p.file_url || ''}
                          alt={p.description || 'Borehole photo'}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        {p.depth && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[9px] font-bold">
                            {p.depth} m
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPhotoToDelete(p);
                          }}
                          className="opacity-0 group-hover:opacity-100 transition absolute top-1 right-1 p-1 rounded-md bg-rose-600/90 hover:bg-rose-700 text-white shadow-2xs cursor-pointer"
                          title="Delete photo"
                        >
                          <Trash2 className="w-3 h-3 stroke-[2.5]" />
                        </button>
                      </div>
                      <div className="p-2 space-y-0.5">
                        <div className="font-bold text-slate-900 text-xs truncate" title={p.description || p.category}>
                          {p.description || p.category || 'Site Photo'}
                        </div>
                        <div className="text-[9px] text-slate-400 font-mono truncate">
                          {p.captured_at ? p.captured_at.slice(0, 10) : 'Recent'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Card 2: Field Documents */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-900 tracking-tight truncate">
                      Documents ({docList.length})
                    </h3>
                    <p className="text-[10px] text-slate-400">Permits and field sheets</p>
                  </div>
                </div>

                <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow-2xs inline-flex items-center gap-1.5 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx"
                    ref={docInputRef}
                    onChange={handleDocUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Document List */}
              {docList.length === 0 ? (
                <div className="py-7 px-4 text-center text-slate-500 text-xs border border-dashed border-slate-200 bg-slate-50/50 rounded-xl flex flex-col items-center gap-2">
                  <FileText className="w-7 h-7 text-slate-400 stroke-[1.5]" />
                  <p className="leading-relaxed">No documents uploaded yet.<br />Click Upload to add documents.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {docList.map((d) => (
                    <div key={d.id} className="py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block truncate">{d.title || d.file_name}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{d.document_type || d.doc_type || 'PDF'}</span>
                        </div>
                      </div>
                      {d.file_url && d.file_url !== '#' && (
                        <button
                          type="button"
                          onClick={() => downloadAuthFile(d.file_url, d.file_name || d.title || 'document')}
                          className="p-1 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded transition shrink-0 cursor-pointer"
                          title="Download"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: FIELD PERMEABILITY TEST (IS 5529 Part-1 2013 RA 2019)              */}
      {/* ========================================================================= */}
      {activeMainTab === 'field_permeability' && (
        <FieldPermeabilityTab
          borehole={effectiveBorehole}
          actualDepth={actualDepth}
          plannedDepth={plannedDepth}
          addToast={addToast}
        />
      )}

      {/* ========================================================================= */}
      {/* TAB 3: WATER LEVEL, REMARKS & SIGNATURES (MATCHING PYTHON SOFTWARE TAB 4) */}
      {/* ========================================================================= */}
      {activeMainTab === 'water_signatures' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          {/* Header Action Strip */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                <Droplets className="w-5 h-5 text-blue-600" />
                Water Level, Geotechnical Remarks & Signatures
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage groundwater observations, footer disclaimer notes, and official 3-signature approval blocks.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleInsertStandardNotes}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Insert Standard Notes</span>
              </button>

              <button
                type="button"
                onClick={() => handleSavePdfMeta()}
                disabled={pdfMetaSaving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold text-white shadow-xs transition transform active:scale-97 cursor-pointer"
              >
                {pdfMetaSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 stroke-[2.5]" />}
                <span>Save All Settings</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* CARD 1: DRILLING & STRIP SPECIFICATIONS */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">
                1. Drilling & Alignment Specifications
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Stretch / Section</label>
                  <input
                    type="text"
                    value={pdfMeta.stretch}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, stretch: e.target.value })}
                    placeholder="e.g. Package-1: Motera to Mahatma Mandir"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Structure / Location (for RFI)</label>
                  <input
                    type="text"
                    value={pdfMeta.structure_location}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, structure_location: e.target.value })}
                    placeholder="e.g. Pier No. P-142 / Viaduct Alignment"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Drilling Method</label>
                  <input
                    type="text"
                    value={pdfMeta.drilling_method}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, drilling_method: e.target.value })}
                    placeholder="e.g. Rotary Wash / Core"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Borehole Diameter</label>
                  <input
                    type="text"
                    value={pdfMeta.borehole_dia}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, borehole_dia: e.target.value })}
                    placeholder="e.g. 101 mm / 150 mm"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Drilling Date (Start to End)</label>
                  <input
                    type="text"
                    value={pdfMeta.drilling_date}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, drilling_date: e.target.value })}
                    placeholder="e.g. 05-02-2025 to 07-02-2025"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Rig No. & Operator</label>
                  <input
                    type="text"
                    value={pdfMeta.rig_and_operator}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, rig_and_operator: e.target.value })}
                    placeholder="e.g. RIG-01 & Ramesh Kumar"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* CARD 2: GROUNDWATER OBSERVATIONS */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">
                2. Groundwater Level Observations
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Water Level Depth on Plot (m)</label>
                  <input
                    type="text"
                    value={pdfMeta.water_level_depth}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, water_level_depth: e.target.value })}
                    placeholder="e.g. 8.40"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Rendered with blue level triangle on depth scale</p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Water Observed During Drilling</label>
                  <input
                    type="text"
                    value={pdfMeta.gw_during}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, gw_during: e.target.value })}
                    placeholder="e.g. 8.40 m"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Initial Water Level</label>
                  <input
                    type="text"
                    value={pdfMeta.gw_initial}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, gw_initial: e.target.value })}
                    placeholder="e.g. 8.40 m (06-02-2025)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Final Water Level (24 hrs after)</label>
                  <input
                    type="text"
                    value={pdfMeta.gw_final}
                    onChange={(e) => setPdfMeta({ ...pdfMeta, gw_final: e.target.value })}
                    placeholder="e.g. 8.40 m (07-02-2025)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* CARD 3: STANDARD FOOTER REMARKS */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3 lg:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                  3. Standard Geotechnical Footer Notes (Rendered in Borelog Footer)
                </h3>
                <button
                  type="button"
                  onClick={handleInsertStandardNotes}
                  className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  Reset Standard Notes
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Note {idx + 1}</label>
                    <input
                      type="text"
                      value={pdfMeta.general_remarks[idx] || ''}
                      onChange={(e) => {
                        const newR = [...pdfMeta.general_remarks];
                        newR[idx] = e.target.value;
                        setPdfMeta({ ...pdfMeta, general_remarks: newR });
                      }}
                      placeholder={`Enter note ${idx + 1}`}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* CARD 4: SIGNATURES & STAMP */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4 lg:col-span-2">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">
                4. Signatures & Stamp Settings (Rendered on Last Page Footer)
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                {/* Column 1: Logged By */}
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2.5">
                  <div className="font-bold text-slate-900 text-xs">Logged By (Investigation Agency)</div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Name</label>
                    <input
                      type="text"
                      value={pdfMeta.logged_by}
                      onChange={(e) => setPdfMeta({ ...pdfMeta, logged_by: e.target.value })}
                      placeholder="e.g. Mr. Urvish Bhoi"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Designation</label>
                    <input
                      type="text"
                      value={pdfMeta.logged_by_desig}
                      onChange={(e) => setPdfMeta({ ...pdfMeta, logged_by_desig: e.target.value })}
                      placeholder="e.g. Site Geotechnical Engineer"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Sign Date</label>
                    <input
                      type="text"
                      value={pdfMeta.logged_by_date}
                      onChange={(e) => setPdfMeta({ ...pdfMeta, logged_by_date: e.target.value })}
                      placeholder="e.g. 07-02-2025"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Column 2: Checked By */}
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2.5">
                  <div className="font-bold text-slate-900 text-xs">Checked By (Investigation Agency)</div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Name</label>
                    <input
                      type="text"
                      value={pdfMeta.checked_by}
                      onChange={(e) => setPdfMeta({ ...pdfMeta, checked_by: e.target.value })}
                      placeholder="e.g. R. Patel"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Designation</label>
                    <input
                      type="text"
                      value={pdfMeta.checked_by_desig}
                      onChange={(e) => setPdfMeta({ ...pdfMeta, checked_by_desig: e.target.value })}
                      placeholder="e.g. Senior Geotechnical Engineer"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Sign Date</label>
                    <input
                      type="text"
                      value={pdfMeta.checked_by_date}
                      onChange={(e) => setPdfMeta({ ...pdfMeta, checked_by_date: e.target.value })}
                      placeholder="e.g. 07-02-2025"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Column 3: Approved By (Client) */}
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2.5 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900 text-xs">Approved / Witnessed By (Client / PMC)</div>
                    <p className="text-[11px] text-slate-500">
                      Dedicated official stamp, sign & designation box is permanently rendered in the last page footer of the vector PDF for client verification.
                    </p>
                  </div>
                  <div className="p-3 bg-white rounded-lg border border-dashed border-slate-300 text-center text-[11px] text-slate-400 font-medium">
                    Stamp & Signature of Client Engineer
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: GENERATE BOREHOLE LOG PDF (MATCHING PYTHON SOFTWARE TAB 5)          */}
      {/* ========================================================================= */}
      {activeMainTab === 'borelog_pdf' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Action Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <FileText className="w-5 h-5 stroke-[2.5]" />
                </span>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    Field Borehole Log PDF (GMRC & GOMA Engineering Standard)
                  </h2>
                  <p className="text-xs text-slate-500">
                    0.1m precision depth scale, Lithology hatching, SPT 'N' value curve (0-100), Core recovery bars and sample tally.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPdfRefreshKey((k) => k + 1)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>

              {borelogPreviewUrl && (
                <a
                  href={borelogPreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700 transition cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in New Tab</span>
                </a>
              )}

              <button
                type="button"
                onClick={async () => {
                  try {
                    await boreholeApi.downloadBorelogPdf(borehole.id, `Borehole_Log_${bhNo}.pdf`);
                  } catch (err) {
                    addToast(err?.message || 'Failed to download Borehole Log PDF', 'error');
                  }
                }}
                className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold text-white shadow-xs transition transform active:scale-97 cursor-pointer"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>Download Printable Borehole Log (PDF)</span>
              </button>
            </div>
          </div>

          {/* Live PDF Viewer Iframe */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 sm:px-3 py-2 border-b border-slate-100 mb-2 text-xs font-bold text-slate-600">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
                Live Borehole Log Vector Preview
              </span>
              <span className="text-slate-400 font-mono text-[11px] sm:text-xs">
                Borehole: <strong className="text-slate-700">{bhNo}</strong> | Depth: <strong className="text-blue-600 font-semibold">{actualDepth.toFixed(2)} m</strong> | Pages: {Math.max(1, Math.ceil((actualDepth || plannedDepth || 15) / 15))} (15 m/page)
              </span>
            </div>
            {borelogPreviewLoading ? (
              <div className="w-full h-[65vh] sm:h-[75vh] lg:h-[880px] min-h-[400px] rounded-xl border border-slate-200/60 bg-slate-50 flex flex-col items-center justify-center text-slate-500 gap-2">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                <span className="text-xs font-semibold">Generating Borehole Log PDF preview...</span>
              </div>
            ) : borelogPreviewError ? (
              <div className="w-full h-[320px] sm:h-[400px] rounded-xl border border-rose-200 bg-rose-50 flex flex-col items-center justify-center text-rose-700 gap-3 p-6 text-center">
                <p className="text-xs font-semibold">{borelogPreviewError}</p>
                <button
                  type="button"
                  onClick={() => setPdfRefreshKey((k) => k + 1)}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Retry Preview
                </button>
              </div>
            ) : borelogPreviewUrl ? (
              <iframe
                key={`borelog-frame-${pdfRefreshKey}`}
                src={borelogPreviewUrl}
                title="Borehole Log PDF Preview"
                className="w-full h-[65vh] sm:h-[75vh] lg:h-[880px] min-h-[400px] rounded-xl border border-slate-200/60 bg-slate-50"
              />
            ) : null}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: GENERATE RFI PDF (MATCHING PYTHON SOFTWARE TAB 6)                   */}
      {/* ========================================================================= */}
      {activeMainTab === 'rfi_pdf' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Quick RFI Edit Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900">
                  Request For Inspection (RFI) - Format No. GOMA/GMRC/RFI-01
                </h2>
                <p className="text-xs text-slate-500">
                  Official 2-Page Geotechnical Inspection Sheet with Dynamic RFI Numbering & Witness sign-off.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSavePdfMeta()}
                  disabled={pdfMetaSaving}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
                >
                  {pdfMetaSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save RFI Details</span>
                </button>

                {rfiPreviewUrl && (
                  <a
                    href={rfiPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700 transition cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in New Tab</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await boreholeApi.downloadRfiPdf(
                        borehole.id,
                        `RFI-GI-${rfiNumStr}_${bhNo}.pdf`,
                        {
                          rfi_date: pdfMeta.rfi_date,
                          inspection_date_time: pdfMeta.inspection_date_time,
                          rfi_prepared_by: pdfMeta.rfi_prepared_by,
                          rfi_designation: pdfMeta.rfi_designation
                        }
                      );
                    } catch (err) {
                      addToast(err?.message || 'Failed to download RFI PDF', 'error');
                    }
                  }}
                  className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold text-white shadow-xs transition transform active:scale-97 cursor-pointer"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Download RFI PDF ({rfiNumStr})</span>
                </button>
              </div>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium flex items-center justify-between gap-2">
              <span>
                Generated Official 2-Page RFI: <strong className="font-mono">RFI-GI-{rfiNumStr}</strong> for Borehole <strong className="font-mono">{bhNo}</strong>
              </span>
              <span className="text-[11px] text-blue-700 font-semibold">
                Preview updates automatically as you edit
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">RFI Date (Pre-drilling)</label>
                <input
                  type="text"
                  value={pdfMeta.rfi_date}
                  onChange={(e) => setPdfMeta({ ...pdfMeta, rfi_date: e.target.value })}
                  placeholder="DD-MM-YYYY"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Inspection Date / Time</label>
                <input
                  type="text"
                  value={pdfMeta.inspection_date_time}
                  onChange={(e) => setPdfMeta({ ...pdfMeta, inspection_date_time: e.target.value })}
                  placeholder="DD-MM-YYYY (10:00 AM)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Prepared By (Name)</label>
                <input
                  type="text"
                  value={pdfMeta.rfi_prepared_by}
                  onChange={(e) => setPdfMeta({ ...pdfMeta, rfi_prepared_by: e.target.value })}
                  placeholder="Engineer Name"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Designation</label>
                <input
                  type="text"
                  value={pdfMeta.rfi_designation}
                  onChange={(e) => setPdfMeta({ ...pdfMeta, rfi_designation: e.target.value })}
                  placeholder="Designation"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Live RFI Preview Iframe */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 sm:px-3 py-2 border-b border-slate-100 mb-2 text-xs font-bold text-slate-600">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
                Live 2-Page RFI Document Preview
              </span>
              <span className="text-slate-400 font-mono text-[11px] sm:text-xs">RFI Sheet (RFI-01)</span>
            </div>
            {rfiPreviewLoading ? (
              <div className="w-full h-[65vh] sm:h-[75vh] lg:h-[880px] min-h-[400px] rounded-xl border border-slate-200/60 bg-slate-50 flex flex-col items-center justify-center text-slate-500 gap-2">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                <span className="text-xs font-semibold">Generating RFI PDF preview...</span>
              </div>
            ) : rfiPreviewError ? (
              <div className="w-full h-[320px] sm:h-[400px] rounded-xl border border-rose-200 bg-rose-50 flex flex-col items-center justify-center text-rose-700 gap-3 p-6 text-center">
                <p className="text-xs font-semibold">{rfiPreviewError}</p>
                <button
                  type="button"
                  onClick={() => setPdfRefreshKey((k) => k + 1)}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Retry Preview
                </button>
              </div>
            ) : rfiPreviewUrl ? (
              <iframe
                key={`rfi-frame-${pdfRefreshKey}`}
                src={rfiPreviewUrl}
                title="RFI PDF Preview"
                className="w-full h-[65vh] sm:h-[75vh] lg:h-[880px] min-h-[400px] rounded-xl border border-slate-200/60 bg-slate-50"
              />
            ) : null}
          </div>
        </div>
      )}

      {/* Edit Borehole Drawer */}
      <EditBoreholeDrawer
        isOpen={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        borehole={effectiveBorehole}
        onSuccess={async (updated) => {
          if (updated) {
            setBoreholeDetail((prev) => (prev ? { ...prev, ...updated } : updated));
          }
          await fetchSubResources();
          if (typeof refreshAll === 'function') refreshAll();
        }}
      />

      {/* Ground / Water RL Modal */}
      <Modal
        isOpen={rlModalOpen}
        onClose={() => setRlModalOpen(false)}
        title="Set Ground / Water Level (RL)"
        maxWidth="max-w-sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRlModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={submitGroundRL}>
              Save RL
            </Button>
          </>
        }
      >
        <form onSubmit={submitGroundRL} className="space-y-3 text-xs">
          <p className="text-slate-600">
            Enter Ground / Water Level (RL) in meters (e.g. <code>3.00</code> or <code>55.50</code>). Leave blank to clear.
          </p>
          <input
            type="text"
            autoFocus
            value={rlInput}
            onChange={(e) => setRlInput(e.target.value)}
            placeholder="e.g. 55.50"
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </form>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal
        isOpen={Boolean(previewPhotoItem)}
        onClose={() => setPreviewPhotoItem(null)}
        title={previewPhotoItem?.description || previewPhotoItem?.category || 'Borehole Photo'}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={() => previewPhotoItem && downloadAuthFile(previewPhotoItem.file_url || previewPhotoItem.thumbnail_url, previewPhotoItem.file_name || 'photo.jpg')}
            >
              Download Photo
            </Button>
            <Button variant="primary" size="sm" onClick={() => setPreviewPhotoItem(null)}>
              Close
            </Button>
          </div>
        }
      >
        {previewPhotoItem && (
          <AuthImage
            src={previewPhotoItem.file_url || previewPhotoItem.thumbnail_url || ''}
            alt={previewPhotoItem.description || 'Borehole photo'}
            className="w-full max-h-[460px] object-contain rounded-xl bg-slate-100"
          />
        )}
      </Modal>

      {/* Delete Photo Confirm */}
      <ConfirmDialog
        isOpen={Boolean(photoToDelete)}
        onClose={() => setPhotoToDelete(null)}
        onConfirm={async () => {
          if (!photoToDelete) return;
          const targetId = photoToDelete.id;
          setPhotoToDelete(null);
          try {
            await boreholeApi.deletePhoto(borehole.id, targetId);
            addToast('Photo deleted successfully', 'info');
            await fetchSubResources();
            if (typeof refreshAll === 'function') refreshAll();
          } catch {
            addToast('Failed to delete photo', 'error');
          }
        }}
        title="Delete Borehole Photo"
        message="Are you sure you want to permanently delete this photo?"
      />

    </div>
  );
};

export default BoreholeDetailsPage;

