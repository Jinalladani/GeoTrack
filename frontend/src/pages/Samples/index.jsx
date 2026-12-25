import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TestTube2,
  Plus,
  Download,
  RotateCw,
  Eye,
  Briefcase,
  Layers,
  CheckCircle2,
  FlaskConical
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  ListPageHero,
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
import { AddSampleDrawer } from './AddSampleDrawer';

export const SamplesPage = () => {
  const navigate = useNavigate();
  const { samples = [], boreholes = [], projects = [], addToast } = useApp();

  const [activeTab, setActiveTab] = useState('All');
  const [projectFilter, setProjectFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [bhFilter, setBhFilter] = useState('');
  const [sortField, setSortField] = useState('sampleId');
  const [sortOrder, setSortOrder] = useState('asc');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);

  const allSampleRecords = useMemo(() => {
    return samples.map((s, idx) => {
      const depthFrom =
        s.depth_from !== undefined && s.depth_from !== null
          ? parseFloat(s.depth_from).toFixed(2)
          : s.depthFrom
            ? parseFloat(s.depthFrom).toFixed(2)
            : '-';
      const depthTo =
        s.depth_to !== undefined && s.depth_to !== null
          ? parseFloat(s.depth_to).toFixed(2)
          : s.depthTo
            ? parseFloat(s.depthTo).toFixed(2)
            : '-';

      let metric = '-';
      const sType = (s.sample_type || s.sampleType || s.type || 'SPT').toUpperCase();

      if (sType === 'SPT') {
        metric = s.n_value || s.nValue ? `N = ${s.n_value || s.nValue}` : s.remarks || 'SPT Standard Penetration';
      } else if (s.uds) {
        metric = s.uds.recovery_percent
          ? `Recovery: ${s.uds.recovery_percent}%`
          : s.uds.length_mm
            ? `Length: ${s.uds.length_mm}mm`
            : 'UDS Shelby Tube';
      } else if (s.rock_core) {
        metric = `TCR: ${s.rock_core.tcr_percent || 0}% | RQD: ${s.rock_core.rqd_percent || 0}%`;
      } else if (s.metric) {
        metric = s.metric;
      }

      const rawStatus = (s.status || 'COLLECTED').toUpperCase();
      let status = 'Collected';
      if (rawStatus === 'TESTED' || rawStatus === 'COMPLETED') status = 'Tested';
      else if (rawStatus === 'IN_LAB' || rawStatus === 'IN LAB' || rawStatus === 'TESTING') status = 'In Lab';

      const proj = projects.find((p) => p.id === s.project_id || p.id === s.projectId);
      const bh = boreholes.find((b) => b.id === s.borehole_id || b.id === s.boreholeId);
      const projectName = proj?.name || proj?.project_name || s.project_name || s.projectName || '-';
      const bhNo = bh?.borehole_no || s.borehole_no || s.bh_no || s.bhNo || '-';

      return {
        id: s.id || `smp-${idx}`,
        sampleId: s.sample_code || s.sample_id || s.sampleCode || `SMP-${String(idx + 1).padStart(3, '0')}`,
        type: sType,
        projectId: s.project_id || s.projectId || proj?.id,
        projectName,
        boreholeId: s.borehole_id || s.boreholeId || bh?.id,
        bhNo,
        depthFrom,
        depthTo,
        metric,
        description: s.remarks || s.description || s.soil_type || s.soilType || 'Soil / Rock Core Sample',
        date: s.collected_date || s.received_date || s.date || (s.created_at ? s.created_at.split('T')[0] : '-'),
        status
      };
    });
  }, [samples, projects, boreholes]);

  const sampleStats = useMemo(() => {
    let spt = 0;
    let uds = 0;
    let tested = 0;
    for (const s of allSampleRecords) {
      if (s.type === 'SPT') spt++;
      else if (s.type === 'UDS') uds++;
      if (s.status === 'Tested') tested++;
    }
    return { total: allSampleRecords.length, spt, uds, tested };
  }, [allSampleRecords]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const filteredSamples = useMemo(() => {
    const list = allSampleRecords.filter((s) => {
      const matchesTab = activeTab === 'All' || s.type.toUpperCase() === activeTab.toUpperCase();
      const matchesProject = projectFilter === 'All' || s.projectId === projectFilter || s.projectName === projectFilter;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === '' ||
        s.sampleId.toLowerCase().includes(q) ||
        s.bhNo.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.projectName.toLowerCase().includes(q);
      const matchesBh = bhFilter === '' || s.bhNo === bhFilter;

      return matchesTab && matchesProject && matchesSearch && matchesBh;
    });

    return list.sort((a, b) => {
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';
      if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = String(valB).toLowerCase();
      }
      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [allSampleRecords, activeTab, projectFilter, searchQuery, bhFilter, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredSamples.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedSamples = filteredSamples.slice(startIndex, startIndex + pageSize);

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={TestTube2}
        title="Samples & In-Situ Tests"
        subtitle="Standard Penetration Tests (IS:2131), undisturbed Shelby tubes (IS:2132), and rock cores."
        stats={[
          { label: 'Total Samples', value: sampleStats.total, icon: TestTube2, tone: 'blue' },
          { label: 'SPT Tests', value: sampleStats.spt, icon: Layers, tone: 'indigo' },
          { label: 'UDS Tubes', value: sampleStats.uds, icon: FlaskConical, tone: 'amber' },
          { label: 'Tested Samples', value: sampleStats.tested, icon: CheckCircle2, tone: 'green' }
        ]}
      />

      <ListFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search by sample ID, borehole, soil..."
        filters={[
          ...(projects.length > 1
            ? [
                {
                  key: 'project',
                  icon: Briefcase,
                  value: projectFilter,
                  onChange: (val) => {
                    setProjectFilter(val);
                    setCurrentPage(1);
                  },
                  options: [
                    { value: 'All', label: 'Project: All' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.project_name || p.name || p.project_code
                    }))
                  ]
                }
              ]
            : []),
          {
            key: 'type',
            icon: TestTube2,
            value: activeTab,
            onChange: (val) => {
              setActiveTab(val);
              setCurrentPage(1);
            },
            options: [
              { value: 'All', label: 'Type: All' },
              { value: 'SPT', label: 'SPT Tests (IS:2131)' },
              { value: 'UDS', label: 'UDS Tubes (IS:2132)' },
              { value: 'ROCK', label: 'Rock Cores (IS:4464)' },
              { value: 'WATER', label: 'Groundwater' },
              { value: 'SOIL', label: 'Soil Samples' }
            ]
          },
          {
            key: 'bh',
            icon: Layers,
            value: bhFilter,
            onChange: (val) => {
              setBhFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: '', label: 'Borehole: All' },
              ...boreholes.map((b) => {
                const no = b.borehole_no || b.bhNo || b.bh_no;
                return { value: no, label: no };
              })
            ]
          }
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveTab('All');
                setProjectFilter('All');
                setBhFilter('');
                addToast('Refreshed sample register.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-slate-500" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => addToast('Exporting sample register to CSV/Excel...', 'info')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => setAddDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Sample</span>
            </button>
          </>
        }
      />

      {paginatedSamples.length === 0 ? (
        <EmptyState
          icon={TestTube2}
          title="No samples recorded yet"
          description="Samples collected from borehole drilling activities will appear here in real-time."
          actionLabel="Add Sample"
          onAction={() => setAddDrawerOpen(true)}
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          <div className="hidden md:block overflow-x-auto">
            <table className={LIST_TABLE_CLASS}>
              <thead className={LIST_THEAD_CLASS}>
                <tr>
                  <th className={`${LIST_TH_CLASS} text-center w-12`}>#</th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Sample ID" onClick={() => handleSort('sampleId')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Type" onClick={() => handleSort('type')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Project" onClick={() => handleSort('projectName')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Borehole" onClick={() => handleSort('bhNo')} />
                  </th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Depth Interval</th>
                  <th className={LIST_TH_CLASS}>Key Parameter</th>
                  <th className={LIST_TH_CLASS}>Classification / Strata</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>
                    <SortableHeader label="Status" onClick={() => handleSort('status')} align="center" />
                  </th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={LIST_TBODY_CLASS}>
                {paginatedSamples.map((s, idx) => {
                  const rowNum = startIndex + idx + 1;
                  return (
                    <tr key={s.id} className={LIST_TR_CLASS}>
                      <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>{rowNum}</td>
                      <td className={`${LIST_TD_CLASS} whitespace-nowrap`}>
                        <span className={LIST_CODE_PILL_CLASS}>{s.sampleId}</span>
                      </td>
                      <td className={LIST_TD_CLASS}>
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            s.type === 'SPT'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : s.type === 'UDS'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : s.type === 'ROCK' || s.type === 'Rock'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          {s.type}
                        </span>
                      </td>
                      <td className={`${LIST_TD_CLASS} text-slate-700 font-medium max-w-[160px] truncate`} title={s.projectName}>
                        {s.projectName}
                      </td>
                      <td className={`${LIST_TD_CLASS} font-bold text-slate-900`}>{s.bhNo}</td>
                      <td className={`${LIST_TD_CLASS} text-center text-slate-700 whitespace-nowrap`}>
                        {s.depthFrom}m – {s.depthTo}m
                      </td>
                      <td className={`${LIST_TD_CLASS} font-semibold text-slate-900`}>{s.metric}</td>
                      <td className={`${LIST_TD_CLASS} text-slate-600 max-w-xs truncate`} title={s.description}>
                        {s.description}
                      </td>
                      <td className={`${LIST_TD_CLASS} text-center`}>
                        <StatusBadge status={s.status} size="sm" />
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
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
            {paginatedSamples.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`${LIST_CODE_PILL_CLASS} mb-1`}>{s.sampleId}</span>
                    <div className="text-xs text-slate-500">
                      BH: <strong className="text-slate-800">{s.bhNo}</strong> • {s.projectName}
                    </div>
                  </div>
                  <StatusBadge status={s.status} size="xs" />
                </div>
                <div className="text-xs flex justify-between text-slate-700 font-semibold">
                  <span>{s.depthFrom}m – {s.depthTo}m</span>
                  <span className="text-blue-600">{s.metric}</span>
                </div>
              </div>
            ))}
          </div>

          <ListPaginationFooter
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setCurrentPage(1);
            }}
            totalItems={filteredSamples.length}
            itemLabel="samples"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <AddSampleDrawer isOpen={addDrawerOpen} onClose={() => setAddDrawerOpen(false)} />
    </div>
  );
};
