import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Folder,
  Briefcase,
  Layers,
  Calendar,
  ArrowRight,
  Plus,
  Activity,
  Clock,
  TestTube2,
  RefreshCw,
  MapPin,
  Ruler,
  CheckCircle2,
  BarChart3,
  FileText
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GeoTrackMap } from '../../components/map/GeoTrackMap';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  canManageProject,
  isSiteManagerOnly
} from '../../utils/rbac';
import {
  calculateBoreholeProgress,
  getBoreholeStatusFromDates
} from '../../utils/boreholeProgress';
import heroRigImg from '../../assets/geotrack-banner-rig.jpg';

export const AdminDashboard = ({ onOpenCreateProject }) => {
  const navigate = useNavigate();
  const {
    projects = [],
    boreholes = [],
    samples = [],
    dashboardMetrics,
    currentProjectId,
    refreshAll,
    currentUser
  } = useApp();

  const siteManagerOnly = isSiteManagerOnly(currentUser);
  const canManage = canManageProject(currentUser);
  const userName = currentUser?.full_name || currentUser?.name || 'Admin';

  const selectedProjectId = currentProjectId || 'ALL';
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshAll?.(selectedProjectId);
    } finally {
      setIsRefreshing(false);
    }
  };

  const isAllProjects = selectedProjectId === 'ALL';
  const selectedProject = useMemo(
    () => (isAllProjects ? null : projects.find((p) => String(p.id) === String(selectedProjectId))),
    [isAllProjects, projects, selectedProjectId]
  );

  const visibleProjects = useMemo(() => {
    if (isAllProjects) return projects;
    return selectedProject ? [selectedProject] : [];
  }, [isAllProjects, projects, selectedProject]);

  const visibleBoreholes = useMemo(() => {
    if (isAllProjects) return boreholes;
    return boreholes.filter((b) => String(b.project_id || b.projectId) === String(selectedProjectId));
  }, [isAllProjects, boreholes, selectedProjectId]);

  const visibleSamples = useMemo(() => {
    if (isAllProjects) return samples;
    return samples.filter((s) => String(s.project_id || s.projectId) === String(selectedProjectId));
  }, [isAllProjects, samples, selectedProjectId]);

  const projectStats = useMemo(() => {
    const total = projects.length;
    let active = 0;
    let completed = 0;
    for (const p of projects) {
      const s = String(p.status || '').toUpperCase().replace(/\s+/g, '_');
      if (s === 'ACTIVE' || s === 'ONGOING' || s === 'IN_PROGRESS') active++;
      else if (s === 'COMPLETED') completed++;
    }
    return { total, active, completed };
  }, [projects]);

  const bhStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let delayed = 0;
    let hold = 0;
    let plannedMeters = 0;
    let actualMeters = 0;

    for (const bh of visibleBoreholes) {
      const prog = calculateBoreholeProgress(bh, samples);
      const st = prog.status || getBoreholeStatusFromDates(bh);
      if (st === 'COMPLETED') completed++;
      else if (st === 'IN_PROGRESS') inProgress++;
      else if (st === 'DELAYED') delayed++;
      else if (st === 'ON_HOLD') hold++;
      else notStarted++;

      plannedMeters += prog.plannedDepth || 0;
      actualMeters += prog.actualDepth || 0;
    }

    const total = visibleBoreholes.length;
    const pending = notStarted + delayed + hold;
    const completedPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const inProgressPct = total > 0 ? Math.round((inProgress / total) * 100) : 0;
    const pendingPct = total > 0 ? Math.max(0, 100 - completedPct - inProgressPct) : 0;
    const drilledPct =
      plannedMeters > 0
        ? Math.min(100, Math.round((actualMeters / plannedMeters) * 100))
        : 0;

    return {
      total,
      completed,
      inProgress,
      pending,
      completedPct,
      inProgressPct,
      pendingPct,
      plannedMeters,
      actualMeters,
      remainingMeters: Math.max(0, plannedMeters - actualMeters),
      drilledPct
    };
  }, [visibleBoreholes, samples]);

  const sampleStats = useMemo(() => {
    let spt = 0;
    let uds = 0;
    let rockCore = 0;
    let ds = 0;

    for (const s of visibleSamples) {
      const rawType = String(s.sample_type || s.type || 'SPT').toUpperCase();
      if (rawType.includes('UDS')) uds++;
      else if (rawType.includes('RC') || rawType.includes('ROCK')) rockCore++;
      else if (rawType.includes('DS') || rawType.includes('DISTURBED') || rawType.includes('WS')) ds++;
      else spt++;
    }

    const total = visibleSamples.length;
    if (total === 0 && isAllProjects && dashboardMetrics?.samples) {
      const m = dashboardMetrics.samples;
      return {
        total: m.total || 0,
        spt: m.spt || 0,
        uds: m.uds || 0,
        dsOrRock: m.rock_core || 0
      };
    }

    return { total, spt, uds, dsOrRock: rockCore + ds };
  }, [visibleSamples, isAllProjects, dashboardMetrics]);

  const recentBoreholeRows = useMemo(() => {
    const sorted = [...visibleBoreholes].sort((a, b) => {
      const da = new Date(a.updated_at || a.created_at || 0).getTime();
      const db = new Date(b.updated_at || b.created_at || 0).getTime();
      return db - da;
    });

    return sorted.slice(0, 6).map((bh) => {
      const prog = calculateBoreholeProgress(bh, samples);
      const st = prog.status || getBoreholeStatusFromDates(bh);
      const bhIdStr = String(bh.id);
      const bhNo = bh.borehole_no || bh.bhNo || bh.bh_no || 'BH';

      let sptC = 0;
      let udsC = 0;
      let dsC = 0;
      if (!siteManagerOnly) {
        for (const s of samples) {
          const match =
            (s.borehole_id && String(s.borehole_id) === bhIdStr) ||
            ((s.bh_no || s.bhNo || s.borehole_no) &&
              String(s.bh_no || s.bhNo || s.borehole_no).toLowerCase() === bhNo.toLowerCase());
          if (!match) continue;
          const t = String(s.sample_type || s.type || 'SPT').toUpperCase();
          if (t.includes('UDS')) udsC++;
          else if (t.includes('DS') || t.includes('RC') || t.includes('ROCK')) dsC++;
          else sptC++;
        }
      }

      return {
        id: bh.id,
        bhNo,
        location: bh.chainage_text || bh.chainage || bh.location_type || bh.structure_location || '—',
        depth: Number(prog.actualDepth || prog.plannedDepth || 0).toFixed(2),
        status: st,
        samplesTriplet: `${sptC} / ${udsC} / ${dsC}`
      };
    });
  }, [visibleBoreholes, samples, siteManagerOnly]);

  const projectBreakdownRows = useMemo(() => {
    const source = isAllProjects ? projects : visibleProjects;
    return source.slice(0, 6).map((proj) => {
      const projBoreholes = boreholes.filter((b) => String(b.project_id || b.projectId) === String(proj.id));
      let plannedM = 0;
      let actualM = 0;
      for (const bh of projBoreholes) {
        const pr = calculateBoreholeProgress(bh, samples);
        plannedM += pr.plannedDepth || 0;
        actualM += pr.actualDepth || 0;
      }
      const pct = plannedM > 0 ? Math.min(100, Math.round((actualM / plannedM) * 100)) : 0;
      return {
        id: proj.id,
        name: proj.project_name || proj.name || 'Project',
        pct
      };
    });
  }, [isAllProjects, projects, visibleProjects, boreholes, samples]);

  const maxSampleBar = Math.max(10, sampleStats.spt, sampleStats.uds, sampleStats.dsOrRock);
  const mapProjects = isAllProjects ? projects : selectedProject ? [selectedProject] : [];

  return (
    <div className="space-y-4 pb-10 w-full">
      {/* 1. DASHBOARD STARTS DIRECTLY FROM TOP: WELCOME HERO BANNER + 5 KPI CARDS */}
      <div className="relative rounded-2xl border border-slate-200/90 bg-gradient-to-r from-white via-blue-50/40 to-blue-100/50 shadow-2xs overflow-hidden p-5">
        <div
          className="hidden md:block absolute right-0 top-0 bottom-0 w-full md:w-[66%] lg:w-[58%] pointer-events-none opacity-95 brightness-95 contrast-105"
          style={{
            backgroundImage: `url(${heroRigImg})`,
            backgroundSize: 'cover',
            backgroundPosition: 'right 65%',
            maskImage: 'linear-gradient(to left, rgba(0,0,0,1) 45%, rgba(0,0,0,0.65) 72%, rgba(0,0,0,0) 97%)',
            WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,1) 45%, rgba(0,0,0,0.65) 72%, rgba(0,0,0,0) 97%)'
          }}
        />

        <div className="relative z-10 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Welcome back, {userName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Drilling and borehole progress for{' '}
              <span className="font-semibold text-blue-700">
                {isAllProjects
                  ? `All Active Projects (${projects.length})`
                  : selectedProject?.project_name || selectedProject?.name || 'selected project'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleManualRefresh}
              title="Refresh Dashboard"
              className="p-2 rounded-xl border border-slate-200/90 bg-white/95 text-slate-600 hover:text-blue-600 hover:border-blue-300 shadow-2xs transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>
            {canManage && onOpenCreateProject && (
              <button
                type="button"
                onClick={onOpenCreateProject}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Project</span>
              </button>
            )}
          </div>
        </div>

        {/* 5 KPI Cards Row */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div
            onClick={() => navigate('/boreholes')}
            className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 hover:border-blue-300 p-3.5 shadow-xs transition cursor-pointer flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-slate-500 truncate">Total Boreholes</div>
              <div className="flex items-center justify-between gap-1.5 mt-0.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono">{bhStats.total}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700">
                  {projectStats.total} proj
                </span>
              </div>
            </div>
          </div>

          <div
            onClick={() => navigate('/boreholes')}
            className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 hover:border-blue-300 p-3.5 shadow-xs transition cursor-pointer flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-slate-500 truncate">Completed</div>
              <div className="flex items-center justify-between gap-1.5 mt-0.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono">{bhStats.completed}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-mono">
                  {bhStats.completedPct}%
                </span>
              </div>
            </div>
          </div>

          <div
            onClick={() => navigate('/boreholes')}
            className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 hover:border-blue-300 p-3.5 shadow-xs transition cursor-pointer flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-slate-500 truncate">In Progress</div>
              <div className="flex items-center justify-between gap-1.5 mt-0.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono">{bhStats.inProgress}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 font-mono">
                  {bhStats.inProgressPct}%
                </span>
              </div>
            </div>
          </div>

          <div
            onClick={() => navigate('/boreholes')}
            className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 hover:border-blue-300 p-3.5 shadow-xs transition cursor-pointer flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-slate-500 truncate">Pending</div>
              <div className="flex items-center justify-between gap-1.5 mt-0.5">
                <span className="text-xl font-extrabold text-slate-900 font-mono">{bhStats.pending}</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 font-mono">
                  {bhStats.pendingPct}%
                </span>
              </div>
            </div>
          </div>

          {!siteManagerOnly ? (
            <div
              onClick={() => navigate('/samples')}
              className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 hover:border-blue-300 p-3.5 shadow-xs transition cursor-pointer flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <TestTube2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-slate-500 truncate">Samples Collected</div>
                <div className="flex items-center justify-between gap-1.5 mt-0.5">
                  <span className="text-xl font-extrabold text-slate-900 font-mono">{sampleStats.total}</span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                    SPT • UDS • DS
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              onClick={() => navigate('/projects')}
              className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 hover:border-blue-300 p-3.5 shadow-xs transition cursor-pointer flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <Ruler className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-slate-500 truncate">Drilled Depth</div>
                <div className="flex items-center justify-between gap-1.5 mt-0.5">
                  <span className="text-xl font-extrabold text-slate-900 font-mono">
                    {bhStats.actualMeters.toFixed(0)}m
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 font-mono">
                    {bhStats.drilledPct}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. MIDDLE ANALYTICS GRID: DRILLING PROGRESS | BOREHOLE STATUS | SITE ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Drilling Progress</h2>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-mono">
              Overall: {bhStats.drilledPct}%
            </span>
          </div>

          <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden mb-6 border border-slate-200/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-sky-400 transition-all duration-500"
              style={{ width: `${bhStats.drilledPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-200 text-center pt-1">
            <div className="px-2">
              <div className="text-[11px] text-slate-500 font-medium">Total Depth (m)</div>
              <div className="text-lg font-extrabold text-slate-900 font-mono mt-1">
                {bhStats.plannedMeters.toFixed(2)}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[11px] text-slate-500 font-medium">Drilled (m)</div>
              <div className="text-lg font-extrabold text-blue-600 font-mono mt-1">
                {bhStats.actualMeters.toFixed(2)}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[11px] text-slate-500 font-medium">Remaining (m)</div>
              <div className="text-lg font-extrabold text-slate-800 font-mono mt-1">
                {bhStats.remainingMeters.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <MapPin className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">Borehole Status</h2>
          </div>

          <div className="flex items-center justify-between gap-4 my-auto">
            <div className="relative w-32 h-32 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="38" stroke="#E2E8F0" strokeWidth="11" fill="transparent" />
                {bhStats.total > 0 && (
                  <>
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      stroke="#10B981"
                      strokeWidth="11"
                      fill="transparent"
                      strokeDasharray={`${((bhStats.completed / bhStats.total) * 238.7).toFixed(1)} 238.7`}
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      stroke="#2563EB"
                      strokeWidth="11"
                      fill="transparent"
                      strokeDasharray={`${((bhStats.inProgress / bhStats.total) * 238.7).toFixed(1)} 238.7`}
                      strokeDashoffset={`-${((bhStats.completed / bhStats.total) * 238.7).toFixed(1)}`}
                    />
                    {bhStats.pending > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r="38"
                        stroke="#F59E0B"
                        strokeWidth="11"
                        fill="transparent"
                        strokeDasharray={`${((bhStats.pending / bhStats.total) * 238.7).toFixed(1)} 238.7`}
                        strokeDashoffset={`-${(((bhStats.completed + bhStats.inProgress) / bhStats.total) * 238.7).toFixed(1)}`}
                      />
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-extrabold font-mono text-slate-900 leading-none">
                  {bhStats.total}
                </span>
                <span className="text-[10px] font-medium text-slate-500 mt-1">Boreholes</span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Completed
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {bhStats.completed} ({bhStats.completedPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  In Progress
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {bhStats.inProgress} ({bhStats.inProgressPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-600 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Pending
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {bhStats.pending} ({bhStats.pendingPct}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Site Activity</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/boreholes')}
              className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              Boreholes →
            </button>
          </div>

          <div className="divide-y divide-slate-100 text-xs flex-1 flex flex-col justify-center">
            <div className="py-2 flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-700 font-medium">
                <Folder className="w-4 h-4 text-blue-600 shrink-0" />
                Active Projects
              </span>
              <span className="font-mono font-extrabold text-slate-900">{projectStats.active}</span>
            </div>

            {!siteManagerOnly ? (
              <>
                <div className="py-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-700 font-medium">
                    <TestTube2 className="w-4 h-4 text-blue-600 shrink-0" />
                    SPT Samples
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">{sampleStats.spt}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-700 font-medium">
                    <Briefcase className="w-4 h-4 text-sky-500 shrink-0" />
                    UDS Samples
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">{sampleStats.uds}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-700 font-medium">
                    <Layers className="w-4 h-4 text-indigo-500 shrink-0" />
                    DS / RC Samples
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">{sampleStats.dsOrRock}</span>
                </div>
              </>
            ) : (
              <>
                <div className="py-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    Completed BH
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">{bhStats.completed}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-700 font-medium">
                    <Ruler className="w-4 h-4 text-indigo-500 shrink-0" />
                    Drilled Depth
                  </span>
                  <span className="font-mono font-extrabold text-slate-900">{bhStats.actualMeters.toFixed(1)}m</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. BOTTOM ROW: SAMPLE COLLECTION OVERVIEW BAR CHART | RECENT BOREHOLES TABLE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between">
          {!siteManagerOnly ? (
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">Sample Collection Overview</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/samples')}
                  className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Samples</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 flex-1 min-h-[210px]">
                <div className="w-full sm:flex-1 h-48 flex flex-col justify-end relative pl-8 pr-2 pb-6">
                  <div className="absolute inset-0 left-7 right-0 bottom-6 flex flex-col justify-between pointer-events-none">
                    {[1, 0.75, 0.5, 0.25, 0].map((ratio, idx) => (
                      <div key={idx} className="relative flex items-center w-full">
                        <span className="absolute -left-7 text-[10px] font-mono text-slate-400">
                          {Math.round(maxSampleBar * ratio)}
                        </span>
                        <div className="w-full border-t border-slate-100" />
                      </div>
                    ))}
                  </div>

                  <div className="relative z-10 flex items-end justify-around h-full gap-4 pt-3">
                    {[
                      { label: 'SPT', value: sampleStats.spt, barClass: 'bg-blue-500' },
                      { label: 'UDS', value: sampleStats.uds, barClass: 'bg-sky-400' },
                      { label: 'DS / RC', value: sampleStats.dsOrRock, barClass: 'bg-indigo-500' }
                    ].map((col) => {
                      const heightPct = Math.max(4, Math.round((col.value / maxSampleBar) * 100));
                      return (
                        <div key={col.label} className="flex flex-col items-center flex-1 h-full justify-end">
                          <span className="text-xs font-extrabold font-mono text-slate-800 mb-1">
                            {col.value}
                          </span>
                          <div
                            className={`w-12 sm:w-14 rounded-t-lg ${col.barClass} shadow-xs transition-all duration-500`}
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="absolute -bottom-6 text-xs font-bold text-slate-700">
                            {col.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-row sm:flex-col flex-wrap gap-3 text-xs shrink-0 pr-1 pt-2 sm:pt-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span className="text-slate-700 font-semibold">SPT ({sampleStats.spt})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                    <span className="text-slate-700 font-semibold">UDS ({sampleStats.uds})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                    <span className="text-slate-700 font-semibold">DS / RC ({sampleStats.dsOrRock})</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">Assigned Projects</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/projects')}
                  className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  View All →
                </button>
              </div>
              <div className="space-y-2.5">
                {projectBreakdownRows.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => navigate(`/projects/${p.id}`)}
                    className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-300 cursor-pointer transition"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-slate-900 truncate">{p.name}</span>
                      <span className="font-mono font-bold text-blue-600">{p.pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${p.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 flex flex-col justify-between overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Recent Boreholes</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/boreholes')}
              className="text-xs font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden sm:block overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold text-[11px]">
                  <th className="py-2.5 pr-3">Borehole ID</th>
                  <th className="py-2.5 px-3">Location / Chainage</th>
                  <th className="py-2.5 px-3 text-right">Depth (m)</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  {!siteManagerOnly && <th className="py-2.5 px-3 text-center">Samples (SPT/UDS/DS)</th>}
                  <th className="py-2.5 pl-3 text-right">Log</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentBoreholeRows.length === 0 ? (
                  <tr>
                    <td colSpan={siteManagerOnly ? 5 : 6} className="py-10 text-center text-slate-400">
                      No boreholes found in this project scope.
                    </td>
                  </tr>
                ) : (
                  recentBoreholeRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => navigate(`/boreholes/${row.id}`)}
                      className="hover:bg-blue-50/40 transition cursor-pointer"
                    >
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {row.bhNo}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 truncate max-w-[160px]">
                        {row.location}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800">
                        {row.depth}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <StatusBadge status={row.status} size="xs" />
                      </td>
                      {!siteManagerOnly && (
                        <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700">
                          {row.samplesTriplet}
                        </td>
                      )}
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/boreholes/${row.id}`);
                          }}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 border border-transparent hover:border-blue-200 transition cursor-pointer"
                          title="Open Borehole Log"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="sm:hidden space-y-2.5">
            {recentBoreholeRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No boreholes found in this project scope.
              </div>
            ) : (
              recentBoreholeRows.map((row) => (
                <div
                  key={row.id}
                  onClick={() => navigate(`/boreholes/${row.id}`)}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-blue-50/40 transition cursor-pointer space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{row.bhNo}</span>
                    <StatusBadge status={row.status} size="xs" />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span className="truncate">{row.location}</span>
                    <span className="font-mono font-semibold text-slate-800 shrink-0">{row.depth} m</span>
                  </div>
                  {!siteManagerOnly && (
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <span>Samples (SPT/UDS/DS): <strong className="font-mono text-slate-700">{row.samplesTriplet}</strong></span>
                      <span className="text-blue-600 font-semibold">Open Log →</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. FULL-WIDTH GPS BOREHOLE LOCATION MAP */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">GPS Borehole Location Map</h2>
              <p className="text-[11px] text-slate-500">
                Interactive satellite and road map showing live borehole execution progress
              </p>
            </div>
          </div>
          {!siteManagerOnly && (
            <button
              type="button"
              onClick={() => navigate('/maps')}
              className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Full Map</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="p-3 bg-slate-50/40">
          <GeoTrackMap
            boreholes={visibleBoreholes}
            projects={mapProjects}
            projectName={isAllProjects ? '' : selectedProject?.project_name || selectedProject?.name || ''}
            selectedProjectId={selectedProjectId}
            height="460px"
            showSidebar={true}
            showLegend={true}
            showControls={true}
            showFilters={false}
          />
        </div>
      </div>
    </div>
  );
};
