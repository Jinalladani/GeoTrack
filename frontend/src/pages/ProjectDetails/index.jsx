import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  Cylinder,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  MapPin,
  Plus,
  Printer,
  Search,
  TestTube2,
  Trash2,
  Upload,
  User,
  Users,
  Wrench
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { projectApi } from '../../api/projectApi';
import { downloadAuthFile } from '../../api/apiClient';
import AuthImage from '../../components/ui/AuthImage';
import { Button } from '../../components/ui/Button';
import { StatusBadge, ProjectStatusBadge } from '../../components/ui/StatusBadge';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  ListFilterBar,
  ListPaginationFooter,
  SortableHeader,
  LIST_CARD_CLASS,
  LIST_TABLE_CLASS,
  LIST_THEAD_CLASS,
  LIST_TH_CLASS,
  LIST_TBODY_CLASS,
  LIST_TR_CLASS,
  LIST_TD_CLASS,
  LIST_CODE_PILL_CLASS
} from '../../components/ui/ListPageShell';
import { EditProjectDrawer } from '../Projects/EditProjectDrawer';
import { AddBoreholeDrawer, EditBoreholeDrawer, ImportExcelModal } from '../Boreholes/BoreholeModals';
import { AddSampleDrawer } from '../Samples/AddSampleDrawer';
import { UploadPhotoDrawer } from '../Photos/UploadPhotoDrawer';
import { GeoTrackMap } from '../../components/map/GeoTrackMap';
import { calculateBoreholeProgress } from '../../utils/boreholeProgress';
import { canDeleteProject, canManageProject, canDeleteBorehole, isSiteManagerOnly } from '../../utils/rbac';
import heroRigImg from '../../assets/geotrack-banner-rig.jpg';

const formatDisplayDate = (val) => {
  if (!val) return 'Not set';
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return String(val);
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatRelativeTime = (val) => {
  if (!val) return 'Recently';
  const ts = new Date(val).getTime();
  if (Number.isNaN(ts)) return String(val);
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr > 1 ? 's' : ''} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  return formatDisplayDate(val);
};

export const ProjectDetailsPage = () => {
  const { projectId } = useParams();
  const {
    projects,
    boreholes,
    samples,
    sptRecords,
    udsRecords,
    photos,
    currentUser,
    addToast,
    deleteBorehole,
    currentProjectId,
    setCurrentProjectId,
    isLoading
  } = useApp();

  const navigate = useNavigate();

  useEffect(() => {
    if (projectId && setCurrentProjectId && currentProjectId !== projectId) {
      setCurrentProjectId(projectId);
    }
  }, [projectId, currentProjectId, setCurrentProjectId]);

  const project = (projects || []).find((p) => p.id === projectId || p.code === projectId) || null;
  const [activeTab, setActiveTab] = useState('Overview');
  const [expandWorkDesc, setExpandWorkDesc] = useState(false);

  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [addBoreholeOpen, setAddBoreholeOpen] = useState(false);
  const [editBoreholeOpen, setEditBoreholeOpen] = useState(false);
  const [bhToEdit, setBhToEdit] = useState(null);
  const [addSampleOpen, setAddSampleOpen] = useState(false);
  const [uploadPhotoOpen, setUploadPhotoOpen] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  // Borehole Tab state
  const [bhSearch, setBhSearch] = useState('');
  const [bhLocationTypeFilter, setBhLocationTypeFilter] = useState('All');
  const [bhStatusFilter, setBhStatusFilter] = useState('All');
  const [bhSortField, setBhSortField] = useState('created_at');
  const [bhSortOrder, setBhSortOrder] = useState('asc');
  const [bhCurrentPage, setBhCurrentPage] = useState(1);
  const [bhPageSize, setBhPageSize] = useState(10);
  const [importExcelOpen, setImportExcelOpen] = useState(false);
  const [bhToDelete, setBhToDelete] = useState(null);
  const [bhDeleteConfirmOpen, setBhDeleteConfirmOpen] = useState(false);

  const handleBhSort = (field) => {
    if (bhSortField === field) {
      setBhSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setBhSortField(field);
      setBhSortOrder('asc');
    }
  };

  // Sample Tab state
  const [sampleSearch, setSampleSearch] = useState('');
  const [sampleTypeFilter, setSampleTypeFilter] = useState('All');
  const [sampleSortField, setSampleSortField] = useState('sampleId');
  const [sampleSortOrder, setSampleSortOrder] = useState('asc');
  const [sampleCurrentPage, setSampleCurrentPage] = useState(1);
  const [samplePageSize, setSamplePageSize] = useState(10);

  const handleSampleSort = (field) => {
    if (sampleSortField === field) {
      setSampleSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSampleSortField(field);
      setSampleSortOrder('asc');
    }
  };

  // Photo & Document Tab state
  const [photoCategory, setPhotoCategory] = useState('All');
  const [projectDocuments, setProjectDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [activeDocSubTab, setActiveDocSubTab] = useState('documents');
  const [docCategoryFilter, setDocCategoryFilter] = useState('All');
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [uploadDocModalOpen, setUploadDocModalOpen] = useState(false);
  const [newDocData, setNewDocData] = useState({
    document_type: 'BOQ Document',
    file_name: '',
    file_url: ''
  });
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const docFileInputRef = useRef(null);

  const projId = project?.id || projectId;

  const fetchProjectDocuments = useCallback(async () => {
    if (!projId) return;
    setLoadingDocs(true);
    try {
      const res = await projectApi.getProjectDocuments(projId);
      setProjectDocuments(res && Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load project documents:', err);
    } finally {
      setLoadingDocs(false);
    }
  }, [projId]);

  useEffect(() => {
    if (projId) {
      fetchProjectDocuments();
    }
  }, [projId, fetchProjectDocuments]);

  const handleDeleteDoc = async (docId) => {
    if (!projId || !docId) return;
    try {
      await projectApi.deleteProjectDocument(projId, docId);
      setProjectDocuments((prev) => prev.filter((d) => d.id !== docId));
      addToast?.('Document deleted successfully', 'info');
    } catch (err) {
      console.error('Failed to delete document:', err);
      addToast?.('Failed to delete document', 'error');
    }
  };

  const handleDocFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    let guessedType = 'BOQ Document';
    if (lower.includes('client') || lower.includes('request') || lower.includes('req')) {
      guessedType = 'Client Request Document';
    } else if (lower.includes('loi') || lower.includes('order')) {
      guessedType = 'LOI / Work Order';
    } else if (lower.includes('boq') || lower.includes('bill') || lower.includes('rate')) {
      guessedType = 'BOQ Document';
    } else if (lower.includes('spec') || lower.includes('tech')) {
      guessedType = 'Technical Specification';
    } else if (lower.includes('plan') || lower.includes('align') || lower.includes('map')) {
      guessedType = 'Site Plan / Alignment';
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setNewDocData((prev) => ({
        ...prev,
        file_name: file.name,
        file_url: event.target.result,
        document_type: prev.document_type || guessedType
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDocumentSubmit = async (e) => {
    e.preventDefault();
    if (!newDocData.file_name || !newDocData.file_url) {
      addToast?.('Please select a file to upload', 'error');
      return;
    }
    setIsUploadingDoc(true);
    try {
      await projectApi.uploadProjectDocument(projId, {
        document_type: newDocData.document_type || 'BOQ Document',
        file_name: newDocData.file_name,
        file_url: newDocData.file_url
      });
      addToast?.('Document uploaded successfully!', 'success');
      setUploadDocModalOpen(false);
      setNewDocData({ document_type: 'BOQ Document', file_name: '', file_url: '' });
      await fetchProjectDocuments();
    } catch (err) {
      console.error('Failed to upload document:', err);
      addToast?.('Failed to upload document', 'error');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const filteredProjectDocuments = useMemo(() => {
    return projectDocuments.filter((doc) => {
      const q = docSearchQuery.toLowerCase().trim();
      const name = (doc.file_name || '').toLowerCase();
      const type = (doc.document_type || '').toLowerCase();
      const matchesSearch = q === '' || name.includes(q) || type.includes(q);
      const matchesCat =
        docCategoryFilter === 'All' ||
        (doc.document_type || '').toLowerCase() === docCategoryFilter.toLowerCase();
      return matchesSearch && matchesCat;
    });
  }, [projectDocuments, docSearchQuery, docCategoryFilter]);

  const projectBoreholes = useMemo(() => {
    return (boreholes || []).filter((b) => b.projectId === projId || b.project_id === projId);
  }, [boreholes, projId]);

  const projectBoreholeIds = useMemo(() => {
    return new Set(projectBoreholes.map((b) => String(b.id)));
  }, [projectBoreholes]);

  const projectSamples = useMemo(() => {
    return (samples || []).filter((s) => {
      const pId = String(s.project_id || s.projectId || '');
      const bId = String(s.borehole_id || s.boreholeId || '');
      return (projId && pId === String(projId)) || (bId && projectBoreholeIds.has(bId));
    });
  }, [samples, projId, projectBoreholeIds]);

  const projectPhotos = useMemo(() => {
    return (photos || []).filter((p) => {
      const matchesProj = p.projectId === projId || p.project_id === projId;
      if (!matchesProj) return false;
      if (photoCategory === 'All') return true;
      return (p.category || '').toLowerCase() === photoCategory.toLowerCase();
    });
  }, [photos, projId, photoCategory]);

  // Unified Progress & Metrics across Boreholes & Samples
  const progressStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let loggedCount = 0;
    let totalActual = 0;

    for (const bh of projectBoreholes) {
      const prog = calculateBoreholeProgress(bh, samples);
      totalActual += prog.actualDepth || 0;
      if (prog.actualDepth > 0) loggedCount++;
      if (prog.status === 'COMPLETED') completed++;
      else if (prog.status === 'IN_PROGRESS') inProgress++;
      else notStarted++;
    }

    const total = project?.target_boreholes || project?.targetBoreholes || projectBoreholes.length || 0;
    const denominator = total > 0 ? total : 1;
    const pct = projectBoreholes.length > 0 ? Math.min(100, Math.round((completed / denominator) * 100)) : 0;

    return {
      completed,
      inProgress,
      notStarted,
      total,
      denominator,
      pct,
      loggedCount,
      totalActualDrilling: Math.round(totalActual * 10) / 10
    };
  }, [projectBoreholes, samples, project]);

  const totalSptCount = useMemo(() => {
    const count = (sptRecords || []).filter(
      (s) => s.projectId === projId || s.project_id === projId || projectBoreholeIds.has(String(s.borehole_id || s.boreholeId || ''))
    ).length;
    return count;
  }, [sptRecords, projId, projectBoreholeIds]);

  const totalUdsCount = useMemo(() => {
    const count = (udsRecords || []).filter(
      (u) => u.projectId === projId || u.project_id === projId || projectBoreholeIds.has(String(u.borehole_id || u.boreholeId || ''))
    ).length;
    return count;
  }, [udsRecords, projId, projectBoreholeIds]);

  const projectLocationTypes = useMemo(() => {
    return [...new Set((projectBoreholes || []).map((b) => b.location_type || b.locationType).filter(Boolean))];
  }, [projectBoreholes]);

  // Filtered & Sorted Boreholes
  const filteredBoreholes = useMemo(() => {
    return (projectBoreholes || [])
      .filter((bh) => {
        const no = bh.borehole_no || bh.bhNo || bh.bh_no || '';
        const ch = bh.chainage || bh.chainage_text || '';
        const type = bh.location_type || bh.locationType || 'Ground';
        const { status } = calculateBoreholeProgress(bh, samples);

        const q = bhSearch.toLowerCase().trim();
        const matchesSearch =
          q === '' ||
          no.toLowerCase().includes(q) ||
          ch.toLowerCase().includes(q) ||
          type.toLowerCase().includes(q);

        const matchesLocation = bhLocationTypeFilter === 'All' || type === bhLocationTypeFilter;

        let matchesStatus = true;
        if (bhStatusFilter !== 'All') {
          const sf = bhStatusFilter.toUpperCase().replace(/\s+/g, '_');
          matchesStatus = status === sf;
        }

        return matchesSearch && matchesLocation && matchesStatus;
      })
      .sort((a, b) => {
        if (bhSortField === 'created_at') {
          const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
          if (tA !== tB) return bhSortOrder === 'asc' ? tA - tB : tB - tA;
          const noA = String(a.borehole_no || a.bhNo || '');
          const noB = String(b.borehole_no || b.bhNo || '');
          const nat = noA.localeCompare(noB, undefined, { numeric: true, sensitivity: 'base' });
          return bhSortOrder === 'asc' ? nat : -nat;
        }

        const valA = a[bhSortField] ?? a.borehole_no ?? a.bhNo ?? '';
        const valB = b[bhSortField] ?? b.borehole_no ?? b.bhNo ?? '';

        if (typeof valA === 'string' || typeof valB === 'string') {
          const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
          return bhSortOrder === 'asc' ? cmp : -cmp;
        }

        const numA = parseFloat(valA) || 0;
        const numB = parseFloat(valB) || 0;
        return bhSortOrder === 'asc' ? numA - numB : numB - numA;
      });
  }, [projectBoreholes, samples, bhSearch, bhLocationTypeFilter, bhStatusFilter, bhSortField, bhSortOrder]);

  const bhTotalPages = Math.ceil(filteredBoreholes.length / bhPageSize) || 1;
  const bhStartIndex = (bhCurrentPage - 1) * bhPageSize;
  const paginatedBoreholes = filteredBoreholes.slice(bhStartIndex, bhStartIndex + bhPageSize);

  // Combined Samples
  const combinedSamples = useMemo(() => {
    if (projectSamples && projectSamples.length > 0) {
      return projectSamples.map((s) => {
        const rawType = (s.sample_type || s.type || 'SPT').toUpperCase();
        let displayType = rawType;
        if (rawType === 'UDS') displayType = 'UDS';
        else if (rawType === 'RC' || rawType === 'ROCK' || rawType.includes('ROCK')) displayType = 'Rock';
        else if (rawType === 'WATER') displayType = 'Water';
        else if (rawType === 'DS') displayType = 'DS';

        const bhMatch = projectBoreholes.find((b) => String(b.id) === String(s.borehole_id || s.boreholeId));
        const bhName = s.borehole_no || s.bh_no || bhMatch?.borehole_no || bhMatch?.bhNo || '-';
        const dFrom = s.depth_from != null ? parseFloat(s.depth_from).toFixed(2) : '-';
        const dTo = s.depth_to != null ? parseFloat(s.depth_to).toFixed(2) : '-';

        let metricValue = '-';
        if (displayType === 'SPT') {
          metricValue = s.n_value && s.n_value !== '-'
            ? `N: ${s.n_value}`
            : s.n2 && s.n3 && s.n2 !== '-' && s.n3 !== '-'
              ? `N: ${parseInt(s.n2, 10) + parseInt(s.n3, 10)}`
              : '-';
        } else if (displayType === 'UDS') {
          metricValue = s.uds_details?.recovery_percent
            ? `${s.uds_details.recovery_percent}%`
            : s.recovery
              ? `${s.recovery}%`
              : 'UDS Tube';
        } else if (displayType === 'Rock') {
          metricValue = `TCR: ${s.tcr || s.rock_core?.recovery_percent || '-'}% | RQD: ${s.rqd || s.rock_core?.rqd_percent || '-'}%`;
        } else {
          metricValue = s.remarks || '-';
        }

        return {
          id: s.id,
          boreholeId: s.borehole_id || s.boreholeId || bhMatch?.id,
          sampleId: s.sample_code || s.sample_id || `SMP-${String(s.id || '').slice(0, 8)}`,
          bhNo: bhName,
          type: displayType,
          depthFrom: dFrom,
          depthTo: dTo,
          metricValue,
          description: s.soil_description || s.strataDescription || s.remarks || '-',
          date: s.collected_date || s.date || (s.created_at ? s.created_at.slice(0, 10) : '-'),
          createdAt: s.created_at || s.collected_date,
          status: s.status || 'COLLECTED'
        };
      });
    }
    return [];
  }, [projectSamples, projectBoreholes]);

  const filteredSamples = useMemo(() => {
    const q = sampleSearch.toLowerCase().trim();
    const fType = sampleTypeFilter.toLowerCase();

    return combinedSamples
      .filter((s) => {
        const matchesSearch =
          q === '' ||
          (s.sampleId || '').toLowerCase().includes(q) ||
          (s.bhNo || '').toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q);

        const sType = (s.type || '').toLowerCase();
        let matchesType = fType === 'all';
        if (!matchesType) {
          matchesType = fType === 'rock' ? (sType === 'rock' || sType === 'rc') : sType === fType;
        }
        return matchesSearch && matchesType;
      })
      .sort((a, b) => {
        const valA = String(a[sampleSortField] || '').toLowerCase();
        const valB = String(b[sampleSortField] || '').toLowerCase();
        const cmp = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
        return sampleSortOrder === 'asc' ? cmp : -cmp;
      });
  }, [combinedSamples, sampleSearch, sampleTypeFilter, sampleSortField, sampleSortOrder]);

  const sampleTotalPages = Math.ceil(filteredSamples.length / samplePageSize) || 1;
  const sampleStartIndex = (sampleCurrentPage - 1) * samplePageSize;
  const paginatedSamples = filteredSamples.slice(sampleStartIndex, sampleStartIndex + samplePageSize);

  // Live Timeline Milestones (5 stages computed from real project & borehole state)
  const timelineStages = useMemo(() => {
    const projStatus = String(project?.status || '').toUpperCase();
    const started = Boolean(project?.start_date) || projectBoreholes.length > 0 || projStatus !== 'NOT_STARTED';
    const drillingDone = projectBoreholes.length > 0 && progressStats.completed === projectBoreholes.length;
    const drillingActive = projectBoreholes.length > 0 && (progressStats.inProgress > 0 || progressStats.completed > 0);
    const hasSamples = combinedSamples.length > 0;
    const hasLogs = progressStats.loggedCount > 0;
    const projCompleted = projStatus === 'COMPLETED' || (projectBoreholes.length > 0 && drillingDone);

    return [
      {
        label: 'Project Start',
        sub: project?.start_date ? formatDisplayDate(project.start_date) : 'Initialized',
        state: started ? 'done' : 'pending'
      },
      {
        label: 'Drilling',
        sub: drillingDone ? 'Completed' : drillingActive ? 'In Progress' : `${projectBoreholes.length} Planned`,
        state: drillingDone ? 'done' : drillingActive ? 'active' : 'pending'
      },
      {
        label: 'Sample Collection',
        sub: hasSamples ? `${combinedSamples.length} Collected` : 'Awaiting',
        state: hasSamples ? (drillingDone ? 'done' : 'active') : 'pending'
      },
      {
        label: 'Borehole Logs',
        sub: hasLogs ? `${progressStats.loggedCount} Logged` : 'Awaiting',
        state: hasLogs ? (drillingDone ? 'done' : 'active') : 'pending'
      },
      {
        label: 'Project Completion',
        sub: project?.end_date ? formatDisplayDate(project.end_date) : projCompleted ? 'Completed' : 'Scheduled',
        state: projCompleted ? 'done' : 'pending'
      }
    ];
  }, [project, projectBoreholes.length, progressStats, combinedSamples.length]);

  // Live Recent Activity derived from actual boreholes, samples, and documents
  const recentActivities = useMemo(() => {
    const items = [];

    for (const bh of projectBoreholes) {
      const ts = bh.updated_at || bh.created_at;
      const bhLabel = bh.borehole_no || bh.bhNo || 'Borehole';
      items.push({
        id: `bh-${bh.id}`,
        kind: 'borehole',
        title: `Borehole ${bhLabel} ${bh.updated_at && bh.updated_at !== bh.created_at ? 'updated' : 'added'}`,
        time: ts,
        onClick: () => navigate(`/boreholes/${bh.id}`)
      });
    }

    for (const s of combinedSamples) {
      const ts = s.createdAt || s.date;
      items.push({
        id: `smp-${s.id}`,
        kind: 'sample',
        title: `${s.type} sample ${s.sampleId} (${s.bhNo}, ${s.depthFrom}m)`,
        time: ts,
        onClick: () => setActiveTab('Sample list')
      });
    }

    for (const doc of projectDocuments) {
      items.push({
        id: `doc-${doc.id}`,
        kind: 'document',
        title: `Document "${doc.file_name || doc.document_type}" uploaded`,
        time: doc.created_at,
        onClick: () => setActiveTab('Photos and document')
      });
    }

    if (project?.updated_at) {
      items.push({
        id: `proj-${project.id}`,
        kind: 'project',
        title: 'Project details updated',
        time: project.updated_at,
        onClick: null
      });
    }

    return items
      .sort((a, b) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime())
      .slice(0, 4);
  }, [projectBoreholes, combinedSamples, projectDocuments, project, navigate]);

  const siteManagerOnly = isSiteManagerOnly(currentUser);

  const tabs = siteManagerOnly
    ? [
      { id: 'Overview', label: 'Overview', icon: Home },
      { id: 'Borehole list', label: 'Borehole List', icon: Layers, count: projectBoreholes.length }
    ]
    : [
      { id: 'Overview', label: 'Overview', icon: Home },
      { id: 'Borehole list', label: 'Borehole List', icon: Layers, count: projectBoreholes.length },
      { id: 'Location map', label: 'Location Map', icon: MapPin },
      { id: 'Sample list', label: 'Sample List (SPT & UDS & Rock)', icon: TestTube2, count: combinedSamples.length },
      { id: 'Photos and document', label: 'Documents', icon: FileText, count: projectDocuments.length }
    ];

  if (isLoading && !project) {
    return (
      <div className="flex flex-col items-center justify-center h-80 text-slate-500 bg-white rounded-2xl border border-slate-200 p-8 shadow-2xs">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-semibold text-slate-800">Loading Project Details...</p>
        <p className="text-xs text-slate-400 mt-1">Fetching live data from PostgreSQL database</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center h-80 text-slate-500 bg-white rounded-2xl border border-slate-200 p-8 shadow-2xs">
        <FolderOpen className="w-12 h-12 stroke-1 text-slate-300 mb-2" />
        <p className="text-sm font-semibold text-slate-700">Project Not Found</p>
        <p className="text-xs text-slate-500 mt-1">Please select an existing project from the projects list.</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => navigate('/projects')}>
          Back to Projects
        </Button>
      </div>
    );
  }

  const workDesc =
    project?.description ||
    'Detailed Geotechnical Investigation including boreholes, SPT, UDS, Rock Coring and Field Testing.';
  const isLongDesc = workDesc.length > 140;

  return (
    <div className="space-y-4 w-full">
      {/* 1. Compact Back Link */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/projects')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      {/* 2. Unified Hero Banner + Integrated Tab Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="relative bg-gradient-to-r from-white via-blue-50/35 to-blue-100/50 px-5 pt-5 pb-4">
          <div
            className="hidden md:block absolute right-0 top-0 bottom-0 w-full md:w-[64%] lg:w-[56%] pointer-events-none opacity-95 brightness-95 contrast-105"
            style={{
              backgroundImage: `url(${heroRigImg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'right 68%',
              maskImage: 'linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0) 96%)',
              WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0) 96%)'
            }}
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                <Layers className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-snug">
                  {project?.project_name || project?.name || 'Project Details'}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1">
                  <span>
                    Project Code:{' '}
                    <strong className="font-mono text-slate-900">
                      {project?.project_code || project?.code || '-'}
                    </strong>
                  </span>
                  {(project?.loi_no || project?.loiNo) && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span>
                        LOI No.:{' '}
                        <strong className="font-mono text-blue-700">
                          {project?.loi_no || project?.loiNo}
                        </strong>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start">
              <div className="bg-white/95 backdrop-blur-xs rounded-full shadow-xs">
                <ProjectStatusBadge status={project?.status} size="md" />
              </div>
              <div className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/80 shadow-xs">
                <ActionMenu
                  items={[
                    {
                      label: 'Edit Project',
                      icon: Edit2,
                      hidden: !canManageProject(currentUser),
                      onClick: () => setEditDrawerOpen(true)
                    },
                    {
                      label: 'Print Summary Report',
                      icon: Printer,
                      hidden: siteManagerOnly,
                      onClick: () => window.print()
                    },
                    {
                      label: 'Add Borehole',
                      icon: Plus,
                      onClick: () => setAddBoreholeOpen(true)
                    },
                    {
                      divider: true,
                      hidden: !canDeleteProject(currentUser)
                    },
                    {
                      label: 'Archive Project',
                      icon: Trash2,
                      danger: true,
                      hidden: !canDeleteProject(currentUser),
                      onClick: () => addToast('Archive project requested', 'info')
                    }
                  ]}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Integrated Clean Tab Bar */}
        <div className="border-t border-slate-200/80 bg-white px-5 flex items-center gap-2 sm:gap-5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 px-1.5 text-xs font-semibold whitespace-nowrap transition border-b-2 cursor-pointer inline-flex items-center gap-2 ${isActive
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
                  }`}
              >
                {TabIcon && (
                  <TabIcon className={`w-3.5 h-3.5 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                )}
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums ${isActive
                      ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                      : 'bg-slate-100 text-slate-600'
                      }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: OVERVIEW (2x2 Bento Matching Reference Layout)                    */}
      {/* ========================================================================= */}
      {activeTab === 'Overview' && (
        <div className="space-y-4">
          {/* Top Row: Project Information (7 cols) | Progress Summary + Key Metrics (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Card: Project Information */}
            <div className={`lg:col-span-7 ${LIST_CARD_CLASS} p-5 flex flex-col`}>
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Info className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">Project Information</h2>
                </div>

                {canManageProject(currentUser) && (
                  <button
                    type="button"
                    onClick={() => setEditDrawerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-xs font-semibold text-blue-700 transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Project</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 text-xs flex-1">
                <div className="py-2.5 grid grid-cols-12 gap-2 items-start">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Project Name</span>
                  <span className="col-span-12 sm:col-span-8 text-slate-900 font-bold leading-snug">
                    {project?.project_name || project?.name || 'Project'}
                  </span>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">LOI No.</span>
                  <div className="col-span-12 sm:col-span-8">
                    {project?.loi_no || project?.loiNo ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/70 font-mono font-bold text-[11px]">
                        {project?.loi_no || project?.loiNo}
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Client</span>
                  <div className="col-span-12 sm:col-span-8 flex items-center gap-2 text-slate-900 font-semibold">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{project?.client_name || project?.client?.name || project?.client || 'N/A'}</span>
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-start">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Location</span>
                  <div className="col-span-12 sm:col-span-8 flex items-start gap-2 text-slate-900 font-semibold">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{project?.location || 'N/A'}</span>
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Start Date</span>
                  <div className="col-span-12 sm:col-span-8 flex items-center gap-2 text-slate-900 font-semibold tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{formatDisplayDate(project?.start_date || project?.startDate)}</span>
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">End Date</span>
                  <div className="col-span-12 sm:col-span-8 flex items-center gap-2 text-slate-900 font-semibold tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{formatDisplayDate(project?.end_date || project?.endDate)}</span>
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Project Manager</span>
                  <div className="col-span-12 sm:col-span-8 flex items-center gap-2 text-slate-900 font-semibold">
                    <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{project?.project_manager_name || project?.project_manager || project?.manager_name || 'Not assigned'}</span>
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-start">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Site Managers</span>
                  <div className="col-span-12 sm:col-span-8 flex flex-wrap items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {Array.isArray(project?.site_managers) && project.site_managers.length > 0 ? (
                      project.site_managers.map((sm) => (
                        <span
                          key={sm.id}
                          className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/70 font-semibold text-[11px]"
                        >
                          {sm.full_name || sm.name}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400 italic">Not assigned yet</span>
                    )}
                    {canManageProject(currentUser) && (
                      <button
                        type="button"
                        onClick={() => setEditDrawerOpen(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer ml-1"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>{project?.site_managers?.length > 0 ? 'Manage' : 'Assign'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="py-2.5 grid grid-cols-12 gap-2 items-start">
                  <span className="col-span-12 sm:col-span-4 text-slate-500 font-medium">Name of Work</span>
                  <div className="col-span-12 sm:col-span-8 flex items-start gap-2 text-slate-700 leading-relaxed">
                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className={!expandWorkDesc && isLongDesc ? 'line-clamp-2' : 'whitespace-pre-line'}>
                        {workDesc}
                      </p>
                      {isLongDesc && (
                        <button
                          type="button"
                          onClick={() => setExpandWorkDesc((v) => !v)}
                          className="text-[11px] font-semibold text-blue-600 hover:underline mt-0.5 cursor-pointer"
                        >
                          {expandWorkDesc ? 'Show less' : 'Read more'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Progress Summary + Key Project Metrics */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Progress Summary Card */}
              <div className={`${LIST_CARD_CLASS} p-5 flex-1 flex flex-col justify-between`}>
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">Progress Summary</h2>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-5 my-auto">
                  {/* Donut Chart */}
                  <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle cx="60" cy="60" r="46" stroke="#E2E8F0" strokeWidth="13" fill="transparent" />
                      {progressStats.completed > 0 && (
                        <circle
                          cx="60"
                          cy="60"
                          r="46"
                          stroke="#2563EB"
                          strokeWidth="13"
                          fill="transparent"
                          strokeDasharray={`${((progressStats.completed / progressStats.denominator) * 289).toFixed(1)} 289`}
                          strokeLinecap="round"
                        />
                      )}
                      {progressStats.inProgress > 0 && (
                        <circle
                          cx="60"
                          cy="60"
                          r="46"
                          stroke="#38BDF8"
                          strokeWidth="13"
                          fill="transparent"
                          strokeDasharray={`${((progressStats.inProgress / progressStats.denominator) * 289).toFixed(1)} 289`}
                          strokeDashoffset={`-${((progressStats.completed / progressStats.denominator) * 289).toFixed(1)}`}
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                        {progressStats.pct}%
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 mt-1">Completed</span>
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="space-y-2.5 text-xs w-full sm:flex-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span className="text-slate-600 font-medium">Completed</span>
                      </div>
                      <span className="font-bold tabular-nums text-slate-900">{progressStats.completed}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                        <span className="text-slate-600 font-medium">In Progress</span>
                      </div>
                      <span className="font-bold tabular-nums text-slate-900">{progressStats.inProgress}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                        <span className="text-slate-600 font-medium">Not Started</span>
                      </div>
                      <span className="font-bold tabular-nums text-slate-900">{progressStats.notStarted}</span>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-bold text-slate-800">Total Boreholes</span>
                      <span className="font-extrabold tabular-nums text-slate-900">{progressStats.total}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Key Project Metrics Card */}
              <div className={`${LIST_CARD_CLASS} p-5`}>
                <div className="flex items-center gap-2 mb-3.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">Key Project Metrics</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-blue-50/75 border border-blue-100 p-3 flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 tabular-nums leading-tight">
                        {progressStats.totalActualDrilling.toLocaleString()} m
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 truncate">Total Drilling</div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-indigo-50/75 border border-indigo-100 p-3 flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <TestTube2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 tabular-nums leading-tight">
                        {totalSptCount.toLocaleString()}
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 truncate">SPT Conducted</div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-amber-50/80 border border-amber-100 p-3 flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <Cylinder className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 tabular-nums leading-tight">
                        {totalUdsCount.toLocaleString()}
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 truncate">UDS Collected</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row: Project Timeline (7 cols) | Recent Activity (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Project Timeline Card */}
            <div className={`lg:col-span-7 ${LIST_CARD_CLASS} p-5 flex flex-col justify-between`}>
              <div className="flex items-center gap-2 mb-5">
                <Calendar className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Project Timeline</h2>
              </div>

              <div className="relative py-2">
                {/* Connecting track behind milestone nodes (desktop) */}
                <div className="hidden sm:block absolute top-[22px] left-8 right-8 h-0.5 bg-slate-200 z-0" />

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 relative z-10">
                  {timelineStages.map((stage) => {
                    const isDone = stage.state === 'done';
                    const isActive = stage.state === 'active';
                    return (
                      <div key={stage.label} className="flex flex-col items-center text-center">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition ${isDone
                            ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs'
                            : isActive
                              ? 'bg-white border-blue-600 text-blue-600 ring-4 ring-blue-100'
                              : 'bg-white border-slate-300 text-slate-400'
                            }`}
                        >
                          {isDone ? (
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          ) : (
                            <span
                              className={`w-2 h-2 rounded-full ${isActive ? 'bg-blue-600' : 'bg-slate-300'}`}
                            />
                          )}
                        </div>
                        <span className="text-xs font-bold text-slate-900 mt-2.5 leading-tight">
                          {stage.label}
                        </span>
                        <span
                          className={`text-[11px] font-semibold mt-0.5 ${isActive ? 'text-blue-600' : 'text-slate-500'
                            }`}
                        >
                          {stage.sub}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Recent Activity Card */}
            <div className={`lg:col-span-5 ${LIST_CARD_CLASS} p-5 flex flex-col justify-between`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('Borehole list')}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                >
                  View All →
                </button>
              </div>

              {recentActivities.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No recent borehole or sample updates recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentActivities.map((act) => {
                    const iconTone =
                      act.kind === 'borehole'
                        ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                        : act.kind === 'sample'
                          ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                          : 'bg-blue-50 text-blue-600 border-blue-200';
                    const ActIcon =
                      act.kind === 'borehole' ? Plus : act.kind === 'sample' ? TestTube2 : FileText;

                    return (
                      <div
                        key={act.id}
                        onClick={act.onClick || undefined}
                        className={`py-2.5 flex items-center justify-between gap-3 text-xs ${act.onClick ? 'cursor-pointer hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition' : ''
                          }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${iconTone}`}
                          >
                            <ActIcon className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-semibold text-slate-800 truncate">{act.title}</span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                          {formatRelativeTime(act.time)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: BOREHOLE LIST (Unified ListPageShell Table)                       */}
      {/* ========================================================================= */}
      {activeTab === 'Borehole list' && (
        <div className="space-y-4">
          <ListFilterBar
            searchValue={bhSearch}
            onSearchChange={(val) => {
              setBhSearch(val);
              setBhCurrentPage(1);
            }}
            searchPlaceholder="Search BH No, Chainage, or Location Type..."
            filters={[
              {
                key: 'locationType',
                icon: MapPin,
                value: bhLocationTypeFilter,
                onChange: (val) => {
                  setBhLocationTypeFilter(val);
                  setBhCurrentPage(1);
                },
                options: [
                  { value: 'All', label: 'Type: All' },
                  { value: 'Pier Location', label: 'Pier Location' },
                  { value: 'Bridge Abutment', label: 'Bridge Abutment' },
                  { value: 'Embankment Section', label: 'Embankment Section' },
                  { value: 'Culvert Location', label: 'Culvert Location' },
                  { value: 'Underground Station Box', label: 'Underground Station Box' },
                  { value: 'Retaining Wall', label: 'Retaining Wall' },
                  ...projectLocationTypes.map((t) => ({ value: t, label: t }))
                ]
              },
              {
                key: 'status',
                icon: Layers,
                value: bhStatusFilter,
                onChange: (val) => {
                  setBhStatusFilter(val);
                  setBhCurrentPage(1);
                },
                options: [
                  { value: 'All', label: 'Status: All' },
                  { value: 'Completed', label: 'Completed' },
                  { value: 'In Progress', label: 'In Progress' },
                  { value: 'Not Started', label: 'Not Started' },
                  { value: 'Delayed', label: 'Delayed' },
                  { value: 'On Hold', label: 'On Hold' }
                ]
              }
            ]}
            actions={
              <>
                {canManageProject(currentUser) && (
                  <button
                    type="button"
                    onClick={() => setImportExcelOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                    <span>Import Excel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAddBoreholeOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Borehole</span>
                </button>
              </>
            }
          />

          {filteredBoreholes.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No boreholes match your search"
              description="Add a borehole or adjust the filters above to view drilling locations for this project."
              actionLabel="Add Borehole"
              onAction={() => setAddBoreholeOpen(true)}
            />
          ) : (
            <div className={LIST_CARD_CLASS}>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className={LIST_TABLE_CLASS}>
                  <thead className={LIST_THEAD_CLASS}>
                    <tr>
                      <th className={`${LIST_TH_CLASS} w-12 text-center`}>#</th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="BH No." onClick={() => handleBhSort('borehole_no')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Chainage" onClick={() => handleBhSort('chainage')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Coordinates" onClick={() => handleBhSort('latitude')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="RL (m)" onClick={() => handleBhSort('rl')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Planned" onClick={() => handleBhSort('planned_depth')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Actual" onClick={() => handleBhSort('actual_depth')} />
                      </th>
                      <th className={LIST_TH_CLASS}>Progress</th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Type" onClick={() => handleBhSort('location_type')} />
                      </th>
                      <th className={`${LIST_TH_CLASS} text-center`}>
                        <SortableHeader label="Status" onClick={() => handleBhSort('status')} align="center" />
                      </th>
                      <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                    </tr>
                  </thead>

                  <tbody className={LIST_TBODY_CLASS}>
                    {paginatedBoreholes.map((bh, idx) => {
                      const bhNo = bh.borehole_no || bh.bhNo || bh.bh_no || `BH-${idx + 1}`;
                      const chainage = bh.chainage || bh.chainage_text || '-';
                      const latitude = bh.latitude != null ? Number(bh.latitude).toFixed(4) : null;
                      const longitude = bh.longitude != null ? Number(bh.longitude).toFixed(4) : null;
                      const rl = bh.rl != null && bh.rl !== '' ? Number(bh.rl).toFixed(2) : '-';
                      const { plannedDepth, actualDepth, progressPct, status } = calculateBoreholeProgress(
                        bh,
                        samples
                      );
                      const locationType = bh.location_type || bh.locationType || 'Ground';
                      const rowNum = bhStartIndex + idx + 1;

                      return (
                        <tr
                          key={bh.id}
                          onClick={() => {
                            if (window.getSelection()?.toString()) return;
                            navigate(`/boreholes/${bh.id}`);
                          }}
                          className={`${LIST_TR_CLASS} cursor-pointer`}
                        >
                          <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>{rowNum}</td>
                          <td className={`${LIST_TD_CLASS} whitespace-nowrap`}>
                            <span className={LIST_CODE_PILL_CLASS}>{bhNo}</span>
                          </td>
                          <td className={`${LIST_TD_CLASS} font-medium text-slate-800 whitespace-nowrap`}>
                            {chainage}
                          </td>
                          <td className={`${LIST_TD_CLASS} font-mono text-xs text-slate-600 whitespace-nowrap`}>
                            {latitude && longitude ? `${latitude}, ${longitude}` : '-'}
                          </td>
                          <td className={`${LIST_TD_CLASS} font-mono font-semibold text-slate-800 whitespace-nowrap`}>
                            {rl}
                          </td>
                          <td className={`${LIST_TD_CLASS} font-mono text-slate-700 whitespace-nowrap`}>
                            {plannedDepth > 0 ? `${plannedDepth.toFixed(1)} m` : '-'}
                          </td>
                          <td className={`${LIST_TD_CLASS} font-mono font-bold text-slate-900 whitespace-nowrap`}>
                            {actualDepth.toFixed(1)} m
                          </td>
                          <td className={LIST_TD_CLASS}>
                            <div className="w-24">
                              <div className="text-[11px] font-bold text-slate-800 mb-1 tabular-nums">
                                {progressPct}%
                              </div>
                              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-blue-600'
                                    }`}
                                  style={{ width: `${progressPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className={`${LIST_TD_CLASS} text-slate-700 font-medium`}>{locationType}</td>
                          <td className={`${LIST_TD_CLASS} text-center`}>
                            <StatusBadge status={status} size="sm" />
                          </td>
                          <td
                            className={`${LIST_TD_CLASS} text-right`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end">
                              <ActionMenu
                                direction={idx >= paginatedBoreholes.length - 2 ? 'up' : 'auto'}
                                buttonClassName="text-slate-600 hover:text-blue-600 hover:bg-blue-50 border border-slate-200/90 bg-white shadow-2xs"
                                items={[
                                  {
                                    label: 'View Borehole',
                                    icon: Eye,
                                    onClick: () => navigate(`/boreholes/${bh.id}`)
                                  },
                                  {
                                    label: 'Edit Borehole',
                                    icon: Edit2,
                                    onClick: () => {
                                      setBhToEdit(bh);
                                      setEditBoreholeOpen(true);
                                    }
                                  },
                                  ...(canDeleteBorehole(currentUser)
                                    ? [
                                      { divider: true },
                                      {
                                        label: 'Delete Borehole',
                                        icon: Trash2,
                                        danger: true,
                                        onClick: () => {
                                          setBhToDelete(bh);
                                          setBhDeleteConfirmOpen(true);
                                        }
                                      }
                                    ]
                                    : [])
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile View */}
              <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
                {paginatedBoreholes.map((bh) => {
                  const bhNo = bh.borehole_no || bh.bhNo || bh.bh_no || 'BH-01';
                  const chainage = bh.chainage || bh.chainage_text || '-';
                  const { plannedDepth, actualDepth, progressPct, status } = calculateBoreholeProgress(
                    bh,
                    samples
                  );
                  return (
                    <div
                      key={bh.id}
                      onClick={() => navigate(`/boreholes/${bh.id}`)}
                      className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-blue-300 shadow-2xs space-y-3 cursor-pointer transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className={`${LIST_CODE_PILL_CLASS} mb-1`}>{bhNo}</span>
                          <div className="text-xs text-slate-500">Ch. {chainage}</div>
                        </div>
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <StatusBadge status={status} size="xs" />
                          <ActionMenu
                            direction="up"
                            buttonClassName="text-slate-600 hover:text-blue-600 hover:bg-blue-50 border border-slate-200/90 bg-white shadow-2xs"
                            items={[
                              {
                                label: 'View Borehole',
                                icon: Eye,
                                onClick: () => navigate(`/boreholes/${bh.id}`)
                              },
                              {
                                label: 'Edit Borehole',
                                icon: Edit2,
                                onClick: () => {
                                  setBhToEdit(bh);
                                  setEditBoreholeOpen(true);
                                }
                              },
                              ...(canDeleteBorehole(currentUser)
                                ? [
                                  { divider: true },
                                  {
                                    label: 'Delete Borehole',
                                    icon: Trash2,
                                    danger: true,
                                    onClick: () => {
                                      setBhToDelete(bh);
                                      setBhDeleteConfirmOpen(true);
                                    }
                                  }
                                ]
                                : [])
                            ]}
                          />
                        </div>
                      </div>
                      <div className="flex justify-between text-xs text-slate-600 tabular-nums">
                        <span>Planned: {plannedDepth.toFixed(1)}m</span>
                        <span className="font-bold text-blue-600">Actual: {actualDepth.toFixed(1)}m</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-blue-600'}`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <ListPaginationFooter
                currentPage={bhCurrentPage}
                totalPages={bhTotalPages}
                pageSize={bhPageSize}
                onPageSizeChange={(n) => {
                  setBhPageSize(n);
                  setBhCurrentPage(1);
                }}
                totalItems={filteredBoreholes.length}
                itemLabel="boreholes"
                onPageChange={setBhCurrentPage}
              />
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: LOCATION MAP                                                       */}
      {/* ========================================================================= */}
      {(activeTab === 'Location map' || activeTab === 'Location Map') && (
        <div className={`${LIST_CARD_CLASS} p-4`}>
          <GeoTrackMap
            boreholes={projectBoreholes}
            projects={projects}
            projectName={project?.project_name || project?.name || 'Project Location Map'}
            selectedProjectId={projId}
            height="560px"
            showSidebar={true}
            showLegend={true}
            showControls={true}
            defaultMode="standard"
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: SAMPLE LIST (Unified ListPageShell Table)                         */}
      {/* ========================================================================= */}
      {activeTab === 'Sample list' && (
        <div className="space-y-4">
          <ListFilterBar
            searchValue={sampleSearch}
            onSearchChange={(val) => {
              setSampleSearch(val);
              setSampleCurrentPage(1);
            }}
            searchPlaceholder="Search sample ID, borehole, or description..."
            filters={[
              {
                key: 'sampleType',
                icon: TestTube2,
                value: sampleTypeFilter,
                onChange: (val) => {
                  setSampleTypeFilter(val);
                  setSampleCurrentPage(1);
                },
                options: [
                  { value: 'All', label: 'Type: All Samples' },
                  { value: 'SPT', label: 'SPT Tests (IS:2131)' },
                  { value: 'UDS', label: 'UDS Tubes (IS:2132)' },
                  { value: 'Rock', label: 'Rock Cores (IS:4464)' },
                  { value: 'Water', label: 'Groundwater' }
                ]
              }
            ]}
            actions={
              <button
                type="button"
                onClick={() => setAddSampleOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Sample</span>
              </button>
            }
          />

          {filteredSamples.length === 0 ? (
            <EmptyState
              icon={TestTube2}
              title="No samples recorded yet"
              description="Register field SPT, UDS, or Rock Core samples for this project."
              actionLabel="Add Sample"
              onAction={() => setAddSampleOpen(true)}
            />
          ) : (
            <div className={LIST_CARD_CLASS}>
              <div className="hidden md:block overflow-x-auto">
                <table className={LIST_TABLE_CLASS}>
                  <thead className={LIST_THEAD_CLASS}>
                    <tr>
                      <th className={`${LIST_TH_CLASS} w-12 text-center`}>#</th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Sample ID" onClick={() => handleSampleSort('sampleId')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Type" onClick={() => handleSampleSort('type')} />
                      </th>
                      <th className={LIST_TH_CLASS}>
                        <SortableHeader label="Borehole" onClick={() => handleSampleSort('bhNo')} />
                      </th>
                      <th className={`${LIST_TH_CLASS} text-center`}>Depth Interval</th>
                      <th className={LIST_TH_CLASS}>Key Metric</th>
                      <th className={LIST_TH_CLASS}>Soil / Rock Description</th>
                      <th className={LIST_TH_CLASS}>Date</th>
                      <th className={`${LIST_TH_CLASS} text-center`}>
                        <SortableHeader label="Status" onClick={() => handleSampleSort('status')} align="center" />
                      </th>
                      <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className={LIST_TBODY_CLASS}>
                    {paginatedSamples.map((s, idx) => (
                      <tr key={s.id} className={LIST_TR_CLASS}>
                        <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>
                          {sampleStartIndex + idx + 1}
                        </td>
                        <td className={`${LIST_TD_CLASS} whitespace-nowrap`}>
                          <span className={LIST_CODE_PILL_CLASS}>{s.sampleId}</span>
                        </td>
                        <td className={LIST_TD_CLASS}>
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${s.type === 'SPT'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : s.type === 'UDS'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : s.type === 'Rock'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-sky-50 text-sky-700 border border-sky-200'
                              }`}
                          >
                            {s.type}
                          </span>
                        </td>
                        <td className={`${LIST_TD_CLASS} font-bold text-slate-900`}>{s.bhNo}</td>
                        <td className={`${LIST_TD_CLASS} text-center font-mono text-slate-700 whitespace-nowrap`}>
                          {s.depthFrom}m – {s.depthTo}m
                        </td>
                        <td className={`${LIST_TD_CLASS} font-semibold text-slate-900`}>{s.metricValue}</td>
                        <td className={`${LIST_TD_CLASS} text-slate-600 max-w-xs truncate`} title={s.description}>
                          {s.description}
                        </td>
                        <td className={`${LIST_TD_CLASS} font-mono text-xs text-slate-500 whitespace-nowrap`}>
                          {s.date}
                        </td>
                        <td className={`${LIST_TD_CLASS} text-center`}>
                          <StatusBadge status={s.status} size="xs" />
                        </td>
                        <td className={`${LIST_TD_CLASS} text-right`}>
                          {s.boreholeId ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/boreholes/${s.boreholeId}`)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                              title="Open Borehole Log"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile View */}
              <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
                {paginatedSamples.map((s) => (
                  <div key={s.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className={`${LIST_CODE_PILL_CLASS} mb-1`}>{s.sampleId}</span>
                        <div className="text-xs text-slate-500">
                          BH: <strong className="text-slate-800">{s.bhNo}</strong> • {s.type}
                        </div>
                      </div>
                      <StatusBadge status={s.status} size="xs" />
                    </div>
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>{s.depthFrom}m – {s.depthTo}m</span>
                      <span className="text-blue-600">{s.metricValue}</span>
                    </div>
                  </div>
                ))}
              </div>

              <ListPaginationFooter
                currentPage={sampleCurrentPage}
                totalPages={sampleTotalPages}
                pageSize={samplePageSize}
                onPageSizeChange={(n) => {
                  setSamplePageSize(n);
                  setSampleCurrentPage(1);
                }}
                totalItems={filteredSamples.length}
                itemLabel="samples"
                onPageChange={setSampleCurrentPage}
              />
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: DOCUMENTS & SITE PHOTOS                                            */}
      {/* ========================================================================= */}
      {activeTab === 'Photos and document' && (
        <div className="space-y-4">
          <div className={`${LIST_CARD_CLASS} p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveDocSubTab('documents')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer ${activeDocSubTab === 'documents'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Project Documents</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${activeDocSubTab === 'documents' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600'
                    }`}
                >
                  {projectDocuments.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDocSubTab('photos')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-2 cursor-pointer ${activeDocSubTab === 'photos'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Site Photos</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${activeDocSubTab === 'photos' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600'
                    }`}
                >
                  {projectPhotos.length}
                </span>
              </button>
            </div>

            {activeDocSubTab === 'documents' ? (
              <button
                type="button"
                onClick={() => setUploadDocModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Document</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setUploadPhotoOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </button>
            )}
          </div>

          {activeDocSubTab === 'documents' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    'All',
                    'BOQ Document',
                    'Client Request Document',
                    'LOI / Work Order',
                    'Technical Specification',
                    'Site Plan / Alignment',
                    'General Document'
                  ].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDocCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${docCategoryFilter === cat
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      {cat === 'All' ? `All (${projectDocuments.length})` : cat}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[230px]">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={docSearchQuery}
                    onChange={(e) => setDocSearchQuery(e.target.value)}
                    placeholder="Search document name..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-white rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {loadingDocs ? (
                <div className={`${LIST_CARD_CLASS} flex flex-col items-center justify-center py-12`}>
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600 mb-2" />
                  <p className="text-xs font-semibold text-slate-700">Loading project documents...</p>
                </div>
              ) : filteredProjectDocuments.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No Documents Found"
                  description={
                    docSearchQuery || docCategoryFilter !== 'All'
                      ? 'No documents match your search/filter criteria.'
                      : 'No BOQ, LOI, or Client Request documents attached to this project yet.'
                  }
                  actionLabel="Upload First Document"
                  onAction={() => setUploadDocModalOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredProjectDocuments.map((doc) => {
                    const fname = doc.file_name || 'document';
                    const isExcel = fname.endsWith('.xlsx') || fname.endsWith('.xls') || fname.endsWith('.csv');
                    const isPdf = fname.endsWith('.pdf');
                    const isImg = fname.endsWith('.png') || fname.endsWith('.jpg') || fname.endsWith('.jpeg');

                    let typeBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
                    if (doc.document_type === 'BOQ Document') {
                      typeBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    } else if (doc.document_type === 'Client Request Document') {
                      typeBadgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
                    } else if (doc.document_type === 'LOI / Work Order') {
                      typeBadgeClass = 'bg-sky-50 text-sky-700 border-sky-200';
                    } else if (doc.document_type === 'Technical Specification') {
                      typeBadgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                    } else if (doc.document_type === 'Site Plan / Alignment') {
                      typeBadgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
                    }

                    const uploadDate = doc.created_at ? new Date(doc.created_at).toLocaleDateString('en-GB') : '-';

                    return (
                      <div
                        key={doc.id}
                        className={`${LIST_CARD_CLASS} p-4 hover:shadow-xs hover:border-blue-300 transition flex flex-col justify-between gap-3`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="p-2.5 rounded-xl shrink-0 bg-slate-50 border border-slate-100">
                            {isExcel ? (
                              <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
                            ) : isPdf ? (
                              <FileText className="w-6 h-6 text-rose-600" />
                            ) : isImg ? (
                              <ImageIcon className="w-6 h-6 text-blue-600" />
                            ) : (
                              <FileText className="w-6 h-6 text-blue-600" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border mb-1 ${typeBadgeClass}`}>
                              {doc.document_type || 'Document'}
                            </span>
                            <h4 className="text-xs font-bold text-slate-900 truncate" title={fname}>
                              {fname}
                            </h4>
                            <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                              <span>{uploadDate}</span>
                              {doc.uploaded_by_name && <span>• {doc.uploaded_by_name}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                          {doc.file_url && doc.file_url !== '#' ? (
                            <button
                              type="button"
                              onClick={() => downloadAuthFile(doc.file_url, fname)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">No link available</span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Delete document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeDocSubTab === 'photos' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {['All', 'Core Boxes', 'Drilling Rig', 'Field SPT', 'Strata Samples'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPhotoCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${photoCategory === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {projectPhotos.length === 0 ? (
                <EmptyState
                  icon={ImageIcon}
                  title="No Site Photos Found"
                  description="Upload field core box, drilling rig, or strata photographs for this project."
                  actionLabel="Upload Photo"
                  onAction={() => setUploadPhotoOpen(true)}
                />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {projectPhotos.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setPreviewPhoto(p)}
                      className={`${LIST_CARD_CLASS} group hover:border-blue-300 hover:shadow-md transition cursor-pointer flex flex-col`}
                    >
                      <div className="relative h-40 bg-slate-100 overflow-hidden">
                        <AuthImage
                          src={p.url || p.file_url || p.thumbnail_url || ''}
                          alt={p.title || p.description}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div className="absolute top-2 right-2 bg-slate-900/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded backdrop-blur-xs">
                          {p.category}
                        </div>
                      </div>
                      <div className="p-3 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="text-xs font-bold text-slate-900 truncate">{p.title || p.description}</h3>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{p.description}</p>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pt-2 border-t border-slate-100 mt-2">
                          <span>{p.bhNo || p.borehole_no}</span>
                          <span>{p.date || (p.created_at ? p.created_at.slice(0, 10) : 'Recent')}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {previewPhoto && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
                    <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{previewPhoto.title || previewPhoto.description}</h3>
                        <p className="text-xs text-slate-500">
                          {previewPhoto.bhNo || previewPhoto.borehole_no} • {previewPhoto.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(null)}
                        className="text-slate-400 hover:text-slate-700 text-lg font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <AuthImage
                      src={previewPhoto.url || previewPhoto.file_url || previewPhoto.thumbnail_url}
                      alt={previewPhoto.title}
                      className="w-full max-h-[450px] object-cover"
                    />
                    <div className="p-4 bg-slate-50 text-xs text-slate-600">
                      {previewPhoto.description || 'Geotechnical field investigation photographic evidence.'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* DRAWERS & MODALS                                                          */}
      {/* ========================================================================= */}
      <EditProjectDrawer
        isOpen={editDrawerOpen}
        onClose={() => setEditDrawerOpen(false)}
        project={project}
      />

      <AddBoreholeDrawer
        isOpen={addBoreholeOpen}
        onClose={() => setAddBoreholeOpen(false)}
        defaultProjectId={project?.id || projId}
        isProjectLocked={true}
      />

      <EditBoreholeDrawer
        isOpen={editBoreholeOpen}
        onClose={() => {
          setEditBoreholeOpen(false);
          setBhToEdit(null);
        }}
        borehole={bhToEdit}
        defaultProjectId={project?.id || projId}
        isProjectLocked={true}
      />

      <AddSampleDrawer
        isOpen={addSampleOpen}
        onClose={() => setAddSampleOpen(false)}
        defaultProjectId={projId}
      />

      <UploadPhotoDrawer
        isOpen={uploadPhotoOpen}
        onClose={() => setUploadPhotoOpen(false)}
      />

      <ImportExcelModal
        isOpen={importExcelOpen}
        onClose={() => setImportExcelOpen(false)}
      />

      <ConfirmDialog
        isOpen={bhDeleteConfirmOpen}
        onClose={() => {
          setBhDeleteConfirmOpen(false);
          setBhToDelete(null);
        }}
        onConfirm={() => {
          if (bhToDelete) {
            deleteBorehole(bhToDelete.id);
            setBhDeleteConfirmOpen(false);
            setBhToDelete(null);
            addToast(`Borehole ${bhToDelete.borehole_no || bhToDelete.bhNo} removed successfully.`, 'info');
          }
        }}
        title="Delete Borehole"
        message={`Are you sure you want to delete borehole "${bhToDelete?.borehole_no || bhToDelete?.bhNo}"? All recorded stratum layers and test samples will be permanently deleted.`}
        confirmText="Delete Borehole"
      />

      {uploadDocModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Upload Project Document</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadDocModalOpen(false);
                  setNewDocData({ document_type: 'BOQ Document', file_name: '', file_url: '' });
                }}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadDocumentSubmit} className="p-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Document Category</label>
                <select
                  value={newDocData.document_type}
                  onChange={(e) => setNewDocData({ ...newDocData, document_type: e.target.value })}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="BOQ Document">BOQ Document (Bill of Quantities / Rates)</option>
                  <option value="Client Request Document">Client Request Document / Inquiry</option>
                  <option value="LOI / Work Order">LOI / Work Order</option>
                  <option value="Technical Specification">Technical Specification</option>
                  <option value="Site Plan / Alignment">Site Plan / Alignment Drawing</option>
                  <option value="General Document">General Document</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Document File</label>
                <input
                  type="file"
                  ref={docFileInputRef}
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg"
                  onChange={handleDocFileChange}
                  className="hidden"
                />

                {newDocData.file_name ? (
                  <div className="flex items-center justify-between p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <FileSpreadsheet className="w-5 h-5 text-blue-600 shrink-0" />
                      <span className="text-xs font-semibold text-slate-800 truncate" title={newDocData.file_name}>
                        {newDocData.file_name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => docFileInputRef.current?.click()}
                      className="text-[11px] font-semibold text-blue-600 hover:underline shrink-0 ml-2 cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => docFileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50 hover:bg-blue-50/30 rounded-xl p-5 text-center cursor-pointer transition"
                  >
                    <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                    <p className="text-xs font-semibold text-slate-700">Click to select document</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Supports PDF, Excel, Word, or Image files</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setUploadDocModalOpen(false);
                    setNewDocData({ document_type: 'BOQ Document', file_name: '', file_url: '' });
                  }}
                  disabled={isUploadingDoc}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isUploadingDoc || !newDocData.file_name}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {isUploadingDoc ? 'Uploading...' : 'Upload Document'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
