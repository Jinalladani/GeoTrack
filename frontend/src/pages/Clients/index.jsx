import React, { useState, useMemo } from 'react';
import {
  Building2,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  Download,
  Eye,
  ToggleLeft,
  ToggleRight,
  Mail,
  Phone,
  UserCheck,
  CheckCircle2,
  PauseCircle,
  Briefcase,
  Layers
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { Modal } from '../../components/ui/Modal';
import {
  ListPageHero,
  ListFilterBar,
  ListPaginationFooter,
  LIST_CARD_CLASS,
  LIST_TABLE_CLASS,
  LIST_THEAD_CLASS,
  LIST_TH_CLASS,
  LIST_TBODY_CLASS,
  LIST_TR_CLASS,
  LIST_TD_CLASS,
  LIST_CODE_PILL_CLASS
} from '../../components/ui/ListPageShell';
import { AddEditClientDrawer } from './AddEditClientDrawer';
import { ClientDetailsModal } from './ClientDetailsModal';

export const ClientsPage = () => {
  const {
    clients = [],
    createClient,
    updateClient,
    toggleClientStatus,
    deleteClient,
    addToast,
    refreshAll,
    isLoading
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedClientForEdit, setSelectedClientForEdit] = useState(null);
  const [selectedClientForView, setSelectedClientForView] = useState(null);
  const [clientToDelete, setClientToDelete] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const clientStats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let linkedProjects = 0;
    for (const c of clients) {
      if (c.is_active) active++;
      else inactive++;
      linkedProjects += c.projects_count || (c.projects ? c.projects.length : 0);
    }
    return { total: clients.length, active, inactive, linkedProjects };
  }, [clients]);

  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === '' ||
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.contact_person && c.contact_person.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.address && c.address.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === '' ||
        (statusFilter === 'Active' && c.is_active) ||
        (statusFilter === 'Inactive' && !c.is_active);

      return matchesSearch && matchesStatus;
    });
  }, [clients, searchQuery, statusFilter]);

  const totalPages = Math.ceil(filteredClients.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedClients = filteredClients.slice(startIndex, startIndex + pageSize);

  const handleOpenCreate = () => {
    setSelectedClientForEdit(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (client) => {
    setSelectedClientForEdit(client);
    setDrawerOpen(true);
  };

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setSelectedClientForEdit(null);
  };

  const handleSaveClient = async (formData) => {
    setIsSubmitting(true);
    try {
      if (selectedClientForEdit && selectedClientForEdit.id) {
        await updateClient(selectedClientForEdit.id, formData);
        addToast('Client profile updated successfully', 'success');
      } else {
        await createClient(formData);
        addToast('New client organization created successfully', 'success');
      }
      handleCloseDrawer();
    } catch (err) {
      addToast(err.message || 'Failed to save client', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (client) => {
    try {
      await toggleClientStatus(client.id);
      addToast(`Client ${client.is_active ? 'deactivated' : 'activated'} successfully`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to toggle client status', 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!clientToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteClient(clientToDelete.id);
      addToast('Client removed successfully', 'success');
      setClientToDelete(null);
    } catch (err) {
      addToast(err.message || 'Failed to delete client', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    if (clients.length === 0) {
      addToast('No clients to export', 'info');
      return;
    }
    const headers = ['Name', 'Contact Person', 'Email', 'Phone', 'Address', 'Status', 'Projects Count'];
    const rows = filteredClients.map((c) => [
      `"${c.name || ''}"`,
      `"${c.contact_person || ''}"`,
      `"${c.email || ''}"`,
      `"${c.phone || ''}"`,
      `"${(c.address || '').replace(/"/g, '""')}"`,
      c.is_active ? 'Active' : 'Inactive',
      c.projects_count || (c.projects ? c.projects.length : 0)
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Clients_Directory_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={Building2}
        title="Clients"
        subtitle="Manage infrastructure authorities, government departments, and corporate clients."
        stats={[
          { label: 'Total Clients', value: clientStats.total, icon: Building2, tone: 'blue' },
          { label: 'Active Clients', value: clientStats.active, icon: CheckCircle2, tone: 'green' },
          { label: 'Inactive', value: clientStats.inactive, icon: PauseCircle, tone: 'amber' },
          { label: 'Linked Projects', value: clientStats.linkedProjects, icon: Briefcase, tone: 'indigo' }
        ]}
      />

      <ListFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search by client name, contact person, email, or city..."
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
              { value: '', label: 'Status: All' },
              { value: 'Active', label: 'Active' },
              { value: 'Inactive', label: 'Inactive' }
            ]
          }
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => refreshAll()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Client</span>
            </button>
          </>
        }
      />

      {paginatedClients.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No client organizations found"
          description="Try adjusting your search criteria or register a new client."
          actionLabel="Add Client"
          onAction={handleOpenCreate}
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          <div className="hidden md:block w-full overflow-x-auto">
            <table className={LIST_TABLE_CLASS}>
              <thead className={LIST_THEAD_CLASS}>
                <tr>
                  <th className={`${LIST_TH_CLASS} text-center w-12`}>#</th>
                  <th className={LIST_TH_CLASS}>Client Name</th>
                  <th className={LIST_TH_CLASS}>Contact Person</th>
                  <th className={LIST_TH_CLASS}>Contact Details</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Linked Projects</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Status</th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={LIST_TBODY_CLASS}>
                {paginatedClients.map((client, idx) => {
                  const projectCount = client.projects_count || (client.projects ? client.projects.length : 0);
                  const initials = client.name ? client.name.substring(0, 2).toUpperCase() : 'CL';
                  const rowNum = startIndex + idx + 1;

                  return (
                    <tr
                      key={client.id}
                      onClick={() => setSelectedClientForView(client)}
                      className={`${LIST_TR_CLASS} cursor-pointer`}
                    >
                      <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>
                        {rowNum}
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 hover:text-blue-600">{client.name}</div>
                            {client.address && (
                              <div className="text-xs text-slate-400 truncate max-w-xs">{client.address}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className={LIST_TD_CLASS}>
                        {client.contact_person ? (
                          <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{client.contact_person}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not Assigned</span>
                        )}
                      </td>

                      <td className={LIST_TD_CLASS}>
                        <div className="space-y-0.5 text-xs">
                          {client.email && (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[190px]">{client.email}</span>
                            </div>
                          )}
                          {client.phone && (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{client.phone}</span>
                            </div>
                          )}
                          {!client.email && !client.phone && (
                            <span className="text-slate-400">No contact info</span>
                          )}
                        </div>
                      </td>

                      <td className={`${LIST_TD_CLASS} text-center`}>
                        <span className={LIST_CODE_PILL_CLASS}>
                          {projectCount} {projectCount === 1 ? 'project' : 'projects'}
                        </span>
                      </td>

                      <td className={`${LIST_TD_CLASS} text-center`}>
                        <StatusBadge status={client.is_active ? 'Active' : 'Inactive'} size="sm" />
                      </td>

                      <td className={`${LIST_TD_CLASS} text-right`} onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedClientForView(client)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(client)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title="Edit Client"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <ActionMenu
                            direction={idx >= paginatedClients.length - 2 ? 'up' : 'auto'}
                            items={[
                              { label: 'View Details', icon: Eye, onClick: () => setSelectedClientForView(client) },
                              { label: 'Edit Client', icon: Edit2, onClick: () => handleOpenEdit(client) },
                              {
                                label: client.is_active ? 'Deactivate Client' : 'Activate Client',
                                icon: client.is_active ? ToggleLeft : ToggleRight,
                                onClick: () => handleToggleStatus(client)
                              },
                              { divider: true },
                              {
                                label: 'Delete Client',
                                icon: Trash2,
                                danger: true,
                                onClick: () => setClientToDelete(client)
                              }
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
            {paginatedClients.map((client) => {
              const projectCount = client.projects_count || (client.projects ? client.projects.length : 0);
              const initials = client.name ? client.name.substring(0, 2).toUpperCase() : 'CL';
              return (
                <div
                  key={client.id}
                  onClick={() => setSelectedClientForView(client)}
                  className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 text-sm truncate">{client.name}</h3>
                        <p className="text-xs text-slate-500 truncate">{client.contact_person || 'Not Assigned'}</p>
                      </div>
                    </div>
                    <StatusBadge status={client.is_active ? 'Active' : 'Inactive'} size="xs" />
                  </div>
                  <div className="text-xs text-slate-500 flex items-center justify-between pt-2 border-t border-slate-100">
                    <span>{client.email || client.phone || 'No contact'}</span>
                    <span className="font-semibold text-blue-700">{projectCount} projects</span>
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
            totalItems={filteredClients.length}
            itemLabel="clients"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <AddEditClientDrawer
        isOpen={drawerOpen}
        onClose={handleCloseDrawer}
        onSubmit={handleSaveClient}
        initialData={selectedClientForEdit}
        isSubmitting={isSubmitting}
      />

      <ClientDetailsModal
        isOpen={Boolean(selectedClientForView)}
        onClose={() => setSelectedClientForView(null)}
        client={selectedClientForView}
        onEdit={handleOpenEdit}
      />

      <Modal
        isOpen={Boolean(clientToDelete)}
        onClose={() => setClientToDelete(null)}
        title="Delete Client Account"
        subtitle="Are you sure you want to delete this client?"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setClientToDelete(null)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteConfirm} disabled={isSubmitting}>
              {isSubmitting ? 'Deleting...' : 'Delete Client'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            This will permanently remove client <strong className="text-slate-900">{clientToDelete?.name}</strong>.
          </p>
          {(clientToDelete?.projects_count > 0 || (clientToDelete?.projects && clientToDelete?.projects.length > 0)) && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              <strong>Warning:</strong> This client has active linked projects. You may deactivate the client instead of deleting.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default ClientsPage;
