import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Layers,
  Briefcase,
  CheckCircle2,
  Activity,
  Clock,
  MapPin
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ActionMenu } from '../../components/ui/ActionMenu';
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
import { AddBoreholeDrawer, EditBoreholeDrawer, ImportExcelModal } from './BoreholeModals';
import { canDeleteBorehole, canManageProject } from '../../utils/rbac';
import { calculateBoreholeProgress, getBoreholeStatusFromDates } from '../../utils/boreholeProgress';

export const BoreholesPage = () => {
  const {
    boreholes = [],
    projects = [],
    samples = [],
    deleteBorehole,
    currentUser
  } = useApp();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [locationTypeFilter, setLocationTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortField, setSortField] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('asc');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [bhToEdit, setBhToEdit] = useState(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [bhToDelete, setBhToDelete] = useState(null);

  const bhStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let pending = 0;
    for (const b of boreholes) {
      const st = getBoreholeStatusFromDates(b);
      if (st === 'COMPLETED') completed++;
      else if (st === 'IN_PROGRESS') inProgress++;
      else pending++;
    }
    return { total: boreholes.length, completed, inProgress, pending };
  }, [boreholes]);

  const locationTypes = useMemo(() => {
    return [...new Set(boreholes.map((b) => b.location_type || b.locationType).filter(Boolean))];
  }, [boreholes]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const filteredBoreholes = useMemo(() => {
    return boreholes
      .filter((b) => {
        const bhNo = b.borehole_no || b.bhNo || b.bh_no || '';
        const chainage = b.chainage_text || b.chainage || '';
        const projectName = b.project_name || b.projectName || '';
        const locationType = b.location_type || b.locationType || '';

        const status = getBoreholeStatusFromDates(b);
        let displayStatus = 'Not Started';
        if (status === 'COMPLETED') displayStatus = 'Completed';
        else if (status === 'IN_PROGRESS') displayStatus = 'In Progress';
        else if (status === 'DELAYED') displayStatus = 'Delayed';
        else if (status === 'ON_HOLD') displayStatus = 'On Hold';

        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          q === '' ||
          bhNo.toLowerCase().includes(q) ||
          chainage.toLowerCase().includes(q) ||
          projectName.toLowerCase().includes(q) ||
          locationType.toLowerCase().includes(q);

        const matchesProject = projectFilter === 'All' || b.project_id === projectFilter || b.projectId === projectFilter;
        const matchesType = locationTypeFilter === 'All' || locationType === locationTypeFilter;
        const matchesStatus = statusFilter === 'All' || displayStatus === statusFilter;

        return matchesSearch && matchesProject && matchesType && matchesStatus;
      })
      .sort((a, b) => {
        const getVal = (item) => {
          if (sortField === 'borehole_no') return item.borehole_no || item.bhNo || '';
          if (sortField === 'chainage') return item.chainage_value ?? (parseFloat(String(item.chainage_text || '').replace(/[^\d.-]/g, '')) || 0);
          if (sortField === 'planned_depth') return parseFloat(item.planned_depth || 0);
          if (sortField === 'actual_depth') return parseFloat(item.actual_depth || 0);
          if (sortField === 'rl') return parseFloat(item.rl || 0);
          if (sortField === 'latitude') return parseFloat(item.latitude || 0);
          if (sortField === 'longitude') return parseFloat(item.longitude || 0);
          return item[sortField] || '';
        };
        const valA = getVal(a);
        const valB = getVal(b);
        if (typeof valA === 'string' || typeof valB === 'string') {
          return sortOrder === 'asc'
            ? String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' })
            : String(valB).localeCompare(String(valA), undefined, { numeric: true, sensitivity: 'base' });
        }
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      });
  }, [boreholes, searchQuery, projectFilter, locationTypeFilter, statusFilter, sortField, sortOrder]);

  const totalPages = Math.ceil(filteredBoreholes.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedBoreholes = filteredBoreholes.slice(startIndex, startIndex + pageSize);

  const handleDelete = async () => {
    if (!bhToDelete) return;
    try {
      await deleteBorehole(bhToDelete.id);
      setDeleteConfirmOpen(false);
      setBhToDelete(null);
    } catch {
      // handled in AppContext
    }
  };

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={Layers}
        title="Boreholes"
        subtitle="Geotechnical borehole database across all active and completed infrastructure projects."
        stats={[
          { label: 'Total Boreholes', value: bhStats.total, icon: Layers, tone: 'blue' },
          { label: 'Completed', value: bhStats.completed, icon: CheckCircle2, tone: 'green' },
          { label: 'In Progress', value: bhStats.inProgress, icon: Activity, tone: 'blue' },
          { label: 'Pending / Hold', value: bhStats.pending, icon: Clock, tone: 'amber' }
        ]}
      />

      <ListFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search BH No, Chainage, Project..."
        filters={[
          {
            key: 'project',
            icon: Briefcase,
            value: projectFilter,
            onChange: (val) => {
              setProjectFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: 'All', label: `Project: All (${projects.length})` },
              ...projects.map((p) => ({
                value: p.id,
                label: `${p.project_name || p.name} (${p.project_code || 'PROJ'})`
              }))
            ]
          },
          {
            key: 'locationType',
            icon: MapPin,
            value: locationTypeFilter,
            onChange: (val) => {
              setLocationTypeFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: 'All', label: 'Type: All' },
              { value: 'Pier Location', label: 'Pier Location' },
              { value: 'Bridge Abutment', label: 'Bridge Abutment' },
              { value: 'Embankment Section', label: 'Embankment Section' },
              { value: 'Culvert Location', label: 'Culvert Location' },
              { value: 'Underground Station Box', label: 'Underground Station Box' },
              { value: 'Retaining Wall', label: 'Retaining Wall' },
              ...locationTypes.map((t) => ({ value: t, label: t }))
            ]
          },
          {
            key: 'status',
            icon: Layers,
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setCurrentPage(1);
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
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                <span>Import Excel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Borehole</span>
            </button>
          </>
        }
      />

      {paginatedBoreholes.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No boreholes match your search criteria"
          description="Try selecting 'All Projects' or adjusting your filter keywords, or click '+ Add Borehole'."
          actionLabel="+ Add Borehole"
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
                    <SortableHeader label="BH No." onClick={() => handleSort('borehole_no')} />
                  </th>
                  <th className={LIST_TH_CLASS}>Project</th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Chainage" onClick={() => handleSort('chainage')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Coordinates" onClick={() => handleSort('latitude')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="RL (m)" onClick={() => handleSort('rl')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Planned" onClick={() => handleSort('planned_depth')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Drilled Progress" onClick={() => handleSort('actual_depth')} />
                  </th>
                  <th className={LIST_TH_CLASS}>Type</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>
                    <SortableHeader label="Status" onClick={() => handleSort('status')} align="center" />
                  </th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                </tr>
              </thead>

              <tbody className={LIST_TBODY_CLASS}>
                {paginatedBoreholes.map((bh, idx) => {
                  const bhNo = bh.borehole_no || bh.bhNo || bh.bh_no || `BH-${idx + 1}`;
                  const chainage = bh.chainage_text || bh.chainage || '-';
                  const latitude = bh.latitude ? Number(bh.latitude).toFixed(4) : '-';
                  const longitude = bh.longitude ? Number(bh.longitude).toFixed(4) : '-';
                  const rl = bh.rl ? Number(bh.rl).toFixed(2) : '-';
                  const { plannedDepth, actualDepth, progressPct, status } = calculateBoreholeProgress(
                    bh,
                    samples
                  );
                  const locationType = bh.location_type || bh.locationType || 'Ground';
                  const projectName = bh.project_name || bh.projectName || 'Project';
                  const rowNum = startIndex + idx + 1;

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

                      <td className={LIST_TD_CLASS}>
                        <div className="font-semibold text-slate-900 truncate max-w-[170px]" title={projectName}>
                          {projectName}
                        </div>
                      </td>

                      <td className={`${LIST_TD_CLASS} text-slate-700 font-medium`}>{chainage}</td>

                      <td className={`${LIST_TD_CLASS} text-slate-600 whitespace-nowrap`}>
                        {latitude !== '-' && longitude !== '-' ? `${latitude}, ${longitude}` : '-'}
                      </td>

                      <td className={`${LIST_TD_CLASS} font-semibold text-slate-700`}>
                        {rl !== '-' ? `${rl} m` : '-'}
                      </td>

                      <td className={`${LIST_TD_CLASS} text-slate-700`}>
                        {plannedDepth > 0 ? `${plannedDepth.toFixed(2)} m` : '-'}
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <div className="flex flex-col gap-1 min-w-[105px]">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900">{actualDepth.toFixed(2)} m</span>
                            <span className="font-bold text-blue-600">{progressPct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${progressPct >= 100 ? 'bg-emerald-500' : 'bg-blue-600'
                                }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className={`${LIST_TD_CLASS} text-slate-700`}>{locationType}</td>

                      <td className={`${LIST_TD_CLASS} text-center`}>
                        <StatusBadge status={status} size="sm" />
                      </td>

                      <td className={`${LIST_TD_CLASS} text-right`} onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end">
                          <ActionMenu
                            direction={idx >= paginatedBoreholes.length - 2 ? 'up' : 'auto'}
                            buttonClassName="text-slate-600 hover:text-blue-600 hover:bg-blue-50 border border-slate-200/90 bg-white shadow-2xs"
                            items={[
                              { label: 'View Borehole', icon: Eye, onClick: () => navigate(`/boreholes/${bh.id}`) },
                              {
                                label: 'Edit Borehole',
                                icon: Edit2,
                                onClick: () => {
                                  setBhToEdit(bh);
                                  setEditDrawerOpen(true);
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
                                      setDeleteConfirmOpen(true);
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

          <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
            {paginatedBoreholes.map((bh, idx) => {
              const bhNo = bh.borehole_no || bh.bhNo || bh.bh_no || `BH-${idx + 1}`;
              const { plannedDepth, actualDepth, progressPct, status } = calculateBoreholeProgress(
                bh,
                samples
              );
              return (
                <div
                  key={bh.id}
                  onClick={() => navigate(`/boreholes/${bh.id}`)}
                  className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-blue-300 shadow-2xs space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className={`${LIST_CODE_PILL_CLASS} mb-1`}>{bhNo}</span>
                      <div className="text-xs text-slate-600 font-semibold">{bh.project_name || 'Project'}</div>
                    </div>
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <StatusBadge status={status} size="xs" />
                      <ActionMenu
                        direction="up"
                        buttonClassName="text-slate-600 hover:text-blue-600 hover:bg-blue-50 border border-slate-200/90 bg-white shadow-2xs"
                        items={[
                          { label: 'View Borehole', icon: Eye, onClick: () => navigate(`/boreholes/${bh.id}`) },
                          {
                            label: 'Edit Borehole',
                            icon: Edit2,
                            onClick: () => {
                              setBhToEdit(bh);
                              setEditDrawerOpen(true);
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
                                    setDeleteConfirmOpen(true);
                                  }
                                }
                              ]
                            : [])
                        ]}
                      />
                    </div>
                  </div>
                  <div className="text-xs flex justify-between font-semibold text-slate-700">
                    <span>Depth: {actualDepth.toFixed(1)} / {plannedDepth.toFixed(1)} m</span>
                    <span className="text-blue-600">{progressPct}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          <ListPaginationFooter
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setCurrentPage(1);
            }}
            totalItems={filteredBoreholes.length}
            itemLabel="boreholes"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <AddBoreholeDrawer isOpen={addDrawerOpen} onClose={() => setAddDrawerOpen(false)} />

      <EditBoreholeDrawer
        isOpen={editDrawerOpen}
        onClose={() => {
          setEditDrawerOpen(false);
          setBhToEdit(null);
        }}
        borehole={bhToEdit}
      />

      <ImportExcelModal isOpen={importModalOpen} onClose={() => setImportModalOpen(false)} />

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => {
          setDeleteConfirmOpen(false);
          setBhToDelete(null);
        }}
        onConfirm={handleDelete}
        title="Delete Borehole"
        message={`Are you sure you want to permanently delete borehole "${bhToDelete?.borehole_no || bhToDelete?.bhNo}"?`}
        confirmText="Delete Borehole"
        confirmVariant="danger"
      />
    </div>
  );
};
