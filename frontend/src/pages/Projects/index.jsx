import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Briefcase,
  Folder,
  Play,
  CheckCircle2,
  PauseCircle,
  Building2,
  MapPin,
  Layers
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ProjectStatusBadge } from '../../components/ui/StatusBadge';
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
import { CreateProjectDrawer } from './CreateProjectDrawer';
import { EditProjectDrawer } from './EditProjectDrawer';
import { canDeleteProject, canManageProject } from '../../utils/rbac';

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

export const ProjectsPage = () => {
  const {
    projects = [],
    clients = [],
    boreholes = [],
    deleteProject,
    setCurrentProjectId,
    currentUser,
    addToast
  } = useApp();

  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [clientFilter, setClientFilter] = useState('All Clients');
  const [locationFilter, setLocationFilter] = useState('All Locations');
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState('asc');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState(null);

  const projectStats = useMemo(() => {
    let active = 0;
    let completed = 0;
    let onHold = 0;
    for (const p of projects) {
      const s = String(p.status || '').toUpperCase().replace(/[\s-]+/g, '_');
      if (s === 'COMPLETED') completed++;
      else if (s === 'ON_HOLD' || s === 'HOLD' || s === 'DELAYED') onHold++;
      else if (s === 'ACTIVE' || s === 'ONGOING' || s === 'IN_PROGRESS') active++;
    }
    return { total: projects.length, active, completed, onHold };
  }, [projects]);

  const clientOptions = useMemo(() => {
    const fromClients = clients.map((c) => c.name).filter(Boolean);
    const fromProjects = projects.map((p) => p.client_name || p.client).filter(Boolean);
    return [...new Set([...fromClients, ...fromProjects])];
  }, [clients, projects]);

  const locationOptions = useMemo(
    () => [...new Set(projects.map((p) => p.location).filter(Boolean))],
    [projects]
  );

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredProjects = useMemo(() => {
    return projects
      .filter((p) => {
        const name = p.project_name || p.name || '';
        const client = p.client_name || p.client || '';
        const location = p.location || '';
        const code = p.project_code || p.code || '';
        const loiNo = p.loi_no || p.loiNo || '';
        const status = p.status || '';

        const query = searchQuery.toLowerCase().trim();
        const matchesSearch =
          query === '' ||
          name.toLowerCase().includes(query) ||
          client.toLowerCase().includes(query) ||
          location.toLowerCase().includes(query) ||
          code.toLowerCase().includes(query) ||
          loiNo.toLowerCase().includes(query);

        const normStatus = status.toUpperCase().replace(/[\s-]+/g, '_');
        const matchesStatus =
          statusFilter === 'All Status' ||
          (statusFilter === 'Ongoing' && (normStatus === 'ONGOING' || normStatus === 'ACTIVE' || normStatus === 'IN_PROGRESS')) ||
          (statusFilter === 'Completed' && normStatus === 'COMPLETED') ||
          (statusFilter === 'Not Started' && (normStatus === 'NOT_STARTED' || !normStatus)) ||
          (statusFilter === 'On Hold' && (normStatus === 'ON_HOLD' || normStatus === 'HOLD')) ||
          (statusFilter === 'Cancelled' && (normStatus === 'CANCELLED' || normStatus === 'CANCELED'));

        const matchesClient = clientFilter === 'All Clients' || client === clientFilter;
        const matchesLocation = locationFilter === 'All Locations' || location === locationFilter;

        return matchesSearch && matchesStatus && matchesClient && matchesLocation;
      })
      .sort((a, b) => {
        const getField = (item) => {
          if (sortField === 'project_code') return item.project_code || item.code || '';
          if (sortField === 'client') return item.client_name || item.client || '';
          return item[sortField] ?? item.project_name ?? item.name ?? '';
        };
        const valA = getField(a);
        const valB = getField(b);
        if (typeof valA === 'string' || typeof valB === 'string') {
          return sortDirection === 'asc'
            ? String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' })
            : String(valB).localeCompare(String(valA), undefined, { numeric: true, sensitivity: 'base' });
        }
        return sortDirection === 'asc' ? valA - valB : valB - valA;
      });
  }, [projects, searchQuery, statusFilter, clientFilter, locationFilter, sortField, sortDirection]);

  const totalPages = Math.ceil(filteredProjects.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedProjects = filteredProjects.slice(startIndex, startIndex + pageSize);

  const handleDelete = () => {
    if (projectToDelete) {
      deleteProject(projectToDelete.id);
      addToast(`Project "${projectToDelete.name || projectToDelete.project_name}" deleted successfully.`, 'success');
      setDeleteConfirmOpen(false);
      setProjectToDelete(null);
    }
  };

  return (
    <div className="space-y-4 w-full">
      {/* 1. Unified Hero Banner + 4 KPI Cards */}
      <ListPageHero
        icon={Folder}
        title="Projects"
        subtitle="Manage and monitor all geotechnical drilling projects, boreholes, and progress."
        stats={[
          { label: 'Total Projects', value: projectStats.total, icon: Folder, tone: 'blue' },
          { label: 'Active Projects', value: projectStats.active, icon: Play, tone: 'green' },
          { label: 'Completed Projects', value: projectStats.completed, icon: CheckCircle2, tone: 'blue' },
          { label: 'On Hold', value: projectStats.onHold, icon: PauseCircle, tone: 'amber' }
        ]}
      />

      {/* 2. Unified Filter & Action Toolbar */}
      <ListFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search by project name, code, client..."
        filters={[
          {
            key: 'status',
            icon: Layers,
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: 'All Status', label: 'Status: All' },
              { value: 'Ongoing', label: 'Active / Ongoing' },
              { value: 'Completed', label: 'Completed' },
              { value: 'Not Started', label: 'Not Started' },
              { value: 'On Hold', label: 'On Hold' },
              { value: 'Cancelled', label: 'Cancelled' }
            ]
          },
          {
            key: 'client',
            icon: Building2,
            value: clientFilter,
            onChange: (val) => {
              setClientFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: 'All Clients', label: 'Client: All' },
              ...clientOptions.map((c) => ({ value: c, label: c }))
            ]
          },
          {
            key: 'location',
            icon: MapPin,
            value: locationFilter,
            onChange: (val) => {
              setLocationFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: 'All Locations', label: 'Location: All' },
              ...locationOptions.map((l) => ({ value: l, label: l }))
            ]
          }
        ]}
        actions={
          canManageProject(currentUser) && (
            <button
              type="button"
              onClick={() => setCreateDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          )
        }
      />

      {/* 3. Projects Data Table */}
      {paginatedProjects.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={canManageProject(currentUser) ? 'No projects match your search' : 'No assigned projects found'}
          description={
            canManageProject(currentUser)
              ? "Try adjusting your keyword filter or click '+ New Project' to create one."
              : 'You do not have any matching projects assigned to you yet.'
          }
          actionLabel={canManageProject(currentUser) ? '+ New Project' : undefined}
          onAction={canManageProject(currentUser) ? () => setCreateDrawerOpen(true) : undefined}
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          {/* Desktop Table */}
          <div className="hidden md:block w-full overflow-x-auto">
            <table className={LIST_TABLE_CLASS}>
              <thead className={LIST_THEAD_CLASS}>
                <tr>
                  <th className={`${LIST_TH_CLASS} text-center w-12`}>#</th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Project Code" onClick={() => handleSort('project_code')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Project Name" onClick={() => handleSort('name')} />
                  </th>
                  <th className={LIST_TH_CLASS}>
                    <SortableHeader label="Client" onClick={() => handleSort('client')} />
                  </th>
                  <th className={LIST_TH_CLASS}>Location</th>
                  <th className={LIST_TH_CLASS}>Start Date</th>
                  <th className={LIST_TH_CLASS}>End Date</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Total BH</th>
                  <th className={LIST_TH_CLASS}>Progress</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Status</th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                </tr>
              </thead>

              <tbody className={LIST_TBODY_CLASS}>
                {paginatedProjects.map((proj, idx) => {
                  const projId = proj.id;
                  const projName = proj.project_name || proj.name || 'Untitled Project';
                  const clientName = proj.client_name || proj.client || '-';
                  const location = proj.location || '-';
                  const startDate = formatDisplayDate(proj.start_date || proj.startDate);
                  const endDate = formatDisplayDate(proj.end_date || proj.endDate);

                  const projBoreholes = boreholes.filter((b) => b.projectId === projId || b.project_id === projId);
                  const totalBH = proj.target_boreholes || proj.targetBoreholes || projBoreholes.length || 0;
                  const completedBH = projBoreholes.filter((b) => b.status === 'Completed' || b.status === 'COMPLETED').length;
                  const progressPct = totalBH > 0 ? Math.min(100, Math.round((completedBH / totalBH) * 100)) : 0;

                  const rowNumber = startIndex + idx + 1;

                  return (
                    <tr
                      key={proj.id}
                      onClick={() => {
                        if (window.getSelection()?.toString()) return;
                        setCurrentProjectId(proj.id);
                        navigate(`/projects/${proj.id}`);
                      }}
                      className={`${LIST_TR_CLASS} cursor-pointer`}
                    >
                      <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>
                        {rowNumber}
                      </td>

                      <td className={`${LIST_TD_CLASS} whitespace-nowrap`}>
                        <span className={LIST_CODE_PILL_CLASS}>
                          {proj.project_code || proj.code || 'PRJ'}
                        </span>
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentProjectId(proj.id);
                            navigate(`/projects/${proj.id}`);
                          }}
                          className="max-w-[210px] line-clamp-2 text-slate-900 hover:text-blue-600 text-left font-bold leading-snug cursor-pointer"
                        >
                          {projName}
                        </button>
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <div className="flex items-center gap-1.5 text-slate-700 font-medium max-w-[170px]">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate" title={clientName}>{clientName}</span>
                        </div>
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <div className="flex items-center gap-1.5 text-slate-600 max-w-[150px]">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate" title={location}>{location}</span>
                        </div>
                      </td>

                      <td className={`${LIST_TD_CLASS} text-slate-600 whitespace-nowrap`}>
                        {startDate}
                      </td>

                      <td className={`${LIST_TD_CLASS} text-slate-600 whitespace-nowrap`}>
                        {endDate}
                      </td>

                      <td className={`${LIST_TD_CLASS} text-center font-bold text-slate-800`}>
                        {totalBH}
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <div className="flex flex-col gap-1 min-w-[88px]">
                          <span className="text-xs font-bold text-slate-800">{progressPct}%</span>
                          <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                progressPct === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className={`${LIST_TD_CLASS} text-center`}>
                        <ProjectStatusBadge status={proj.status} size="sm" />
                      </td>

                      <td className={`${LIST_TD_CLASS} text-right`} onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentProjectId(proj.id);
                              navigate(`/projects/${proj.id}`);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title="View Project"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {canManageProject(currentUser) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProject(proj);
                                setEditDrawerOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                              title="Edit Project"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          <ActionMenu
                            direction={idx >= paginatedProjects.length - 2 ? 'up' : 'auto'}
                            items={[
                              {
                                label: 'View Project',
                                icon: Eye,
                                onClick: () => {
                                  setCurrentProjectId(proj.id);
                                  navigate(`/projects/${proj.id}`);
                                }
                              },
                              ...(canManageProject(currentUser)
                                ? [
                                    {
                                      label: 'Edit Project',
                                      icon: Edit2,
                                      onClick: () => {
                                        setSelectedProject(proj);
                                        setEditDrawerOpen(true);
                                      }
                                    }
                                  ]
                                : []),
                              ...(canDeleteProject(currentUser)
                                ? [
                                    { divider: true },
                                    {
                                      label: 'Delete Project',
                                      icon: Trash2,
                                      danger: true,
                                      onClick: () => {
                                        setProjectToDelete(proj);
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

          {/* Mobile Cards */}
          <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
            {paginatedProjects.map((proj) => {
              const projId = proj.id;
              const projName = proj.project_name || proj.name || 'Untitled Project';
              const clientName = proj.client_name || proj.client || '-';
              const location = proj.location || '-';
              const startDate = formatDisplayDate(proj.start_date || proj.startDate);
              const projBoreholes = boreholes.filter((b) => b.projectId === projId || b.project_id === projId);
              const totalBH = proj.target_boreholes || proj.targetBoreholes || projBoreholes.length || 0;
              const completedBH = projBoreholes.filter((b) => b.status === 'Completed' || b.status === 'COMPLETED').length;
              const progressPct = totalBH > 0 ? Math.min(100, Math.round((completedBH / totalBH) * 100)) : 0;

              return (
                <div
                  key={proj.id}
                  onClick={() => {
                    setCurrentProjectId(proj.id);
                    navigate(`/projects/${proj.id}`);
                  }}
                  className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-blue-300 shadow-2xs space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className={`${LIST_CODE_PILL_CLASS} mb-1`}>
                        {proj.project_code || proj.code || 'PRJ'}
                      </span>
                      <div className="font-bold text-slate-900 text-sm line-clamp-2">{projName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{clientName}</div>
                    </div>
                    <ProjectStatusBadge status={proj.status} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-400">Location</div>
                      <div className="font-semibold text-slate-800 truncate">{location}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Start Date</div>
                      <div className="font-semibold text-slate-700">{startDate}</div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-500">BH: {completedBH}/{totalBH}</span>
                      <span className="text-blue-600">{progressPct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${progressPct === 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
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
            totalItems={filteredProjects.length}
            itemLabel="projects"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <CreateProjectDrawer isOpen={createDrawerOpen} onClose={() => setCreateDrawerOpen(false)} />

      <EditProjectDrawer
        isOpen={editDrawerOpen}
        onClose={() => {
          setEditDrawerOpen(false);
          setSelectedProject(null);
        }}
        project={selectedProject}
      />

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        title="Delete Project"
        message={`Are you sure you want to delete "${projectToDelete?.name || projectToDelete?.project_name}"? All associated boreholes and logs will also be deleted.`}
        confirmLabel="Delete Project"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setProjectToDelete(null);
        }}
      />
    </div>
  );
};
