import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  Building2,
  Plus,
  RefreshCw,
  Edit2,
  ShieldAlert,
  CheckCircle2,
  Ban,
  PauseCircle,
  Layers
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState } from '../../components/ui/EmptyState';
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
import { useApp } from '../../context/AppContext';

export const SuperAdminCompaniesPage = () => {
  const { addToast } = useApp();
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    contact_person: '',
    email: '',
    phone: '',
    address: '',
    admin_name: '',
    admin_email: '',
    admin_password: '',
    admin_phone: ''
  });

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getCompanies({
        search: search || undefined,
        status: statusFilter || undefined
      });
      setCompanies(res?.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to load companies', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, addToast]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const companyStats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let suspended = 0;
    for (const c of companies) {
      const s = String(c.status || '').toUpperCase();
      if (s === 'ACTIVE') active++;
      else if (s === 'SUSPENDED') suspended++;
      else inactive++;
    }
    return { total: companies.length, active, inactive, suspended };
  }, [companies]);

  const totalPages = Math.ceil(companies.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedCompanies = companies.slice(startIndex, startIndex + pageSize);

  const openCreateModal = () => {
    setEditingCompany(null);
    setForm({
      name: '',
      code: '',
      contact_person: '',
      email: '',
      phone: '',
      address: '',
      admin_name: '',
      admin_email: '',
      admin_password: '',
      admin_phone: ''
    });
    setModalOpen(true);
  };

  const openEditModal = (company) => {
    setEditingCompany(company);
    setForm({
      name: company.name || '',
      code: company.code || '',
      contact_person: company.contact_person || '',
      email: company.email || '',
      phone: company.phone || '',
      address: company.address || '',
      admin_name: '',
      admin_email: '',
      admin_password: '',
      admin_phone: ''
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      addToast('Company Name is required', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingCompany) {
        await adminApi.updateCompany(editingCompany.id, {
          name: form.name,
          code: form.code,
          contact_person: form.contact_person,
          email: form.email,
          phone: form.phone,
          address: form.address
        });
        addToast('Company details updated', 'success');
      } else {
        await adminApi.createCompany(form);
        addToast('Company registered successfully', 'success');
      }
      setModalOpen(false);
      await loadCompanies();
    } catch (err) {
      addToast(err.message || 'Failed to save company', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (company, nextStatus) => {
    try {
      await adminApi.updateCompanyStatus(company.id, nextStatus);
      addToast(`${company.name} marked as ${nextStatus}`, 'info');
      await loadCompanies();
    } catch (err) {
      addToast(err.message || 'Failed to update company status', 'error');
    }
  };

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={Building2}
        title="Registered SaaS Companies"
        subtitle="Manage customer organizations, primary Company Admins, and tenant account status."
        stats={[
          { label: 'Total Companies', value: companyStats.total, icon: Building2, tone: 'blue' },
          { label: 'Active', value: companyStats.active, icon: CheckCircle2, tone: 'green' },
          { label: 'Inactive', value: companyStats.inactive, icon: PauseCircle, tone: 'amber' },
          { label: 'Suspended', value: companyStats.suspended, icon: ShieldAlert, tone: 'rose' }
        ]}
      />

      <ListFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search company name, code, contact, email..."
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
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
              { value: 'SUSPENDED', label: 'Suspended' }
            ]
          }
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={loadCompanies}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register Company</span>
            </button>
          </>
        }
      />

      {loading ? (
        <div className={`${LIST_CARD_CLASS} p-10 text-center text-xs text-slate-400`}>
          Loading registered companies...
        </div>
      ) : companies.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No SaaS Companies Found"
          description="Register customer companies to provision isolated workspaces and Company Admin accounts."
          actionLabel="Register Company"
          onAction={openCreateModal}
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          <div className="hidden md:block overflow-x-auto">
            <table className={LIST_TABLE_CLASS}>
              <thead className={LIST_THEAD_CLASS}>
                <tr>
                  <th className={`${LIST_TH_CLASS} text-center w-12`}>#</th>
                  <th className={LIST_TH_CLASS}>Code</th>
                  <th className={LIST_TH_CLASS}>Company</th>
                  <th className={LIST_TH_CLASS}>Primary Admin &amp; Contact</th>
                  <th className={LIST_TH_CLASS}>Usage</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Status</th>
                  <th className={LIST_TH_CLASS}>Registered</th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={LIST_TBODY_CLASS}>
                {paginatedCompanies.map((c, idx) => (
                  <tr key={c.id} className={LIST_TR_CLASS}>
                    <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>
                      {startIndex + idx + 1}
                    </td>
                    <td className={LIST_TD_CLASS}>
                      <span className={LIST_CODE_PILL_CLASS}>{c.code || '—'}</span>
                    </td>
                    <td className={`${LIST_TD_CLASS} font-bold text-slate-900`}>{c.name}</td>
                    <td className={LIST_TD_CLASS}>
                      <div className="font-semibold text-slate-800">{c.admin_name || c.contact_person || '—'}</div>
                      <div className="text-xs text-slate-500">{c.admin_email || c.email || '—'}</div>
                      {c.phone && <div className="text-xs text-slate-400">{c.phone}</div>}
                    </td>
                    <td className={`${LIST_TD_CLASS} text-slate-600`}>
                      {c.users_count ?? 0} users · {c.projects_count ?? 0} projects
                    </td>
                    <td className={`${LIST_TD_CLASS} text-center`}>
                      <StatusBadge status={c.status} size="sm" />
                    </td>
                    <td className={`${LIST_TD_CLASS} text-slate-500`}>
                      {c.created_at ? c.created_at.slice(0, 10) : '—'}
                    </td>
                    <td className={`${LIST_TD_CLASS} text-right`}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-slate-600 hover:text-blue-600 cursor-pointer"
                          title="Edit Company"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {c.status !== 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(c, 'ACTIVE')}
                            className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 cursor-pointer"
                            title="Activate Company"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {c.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(c, 'INACTIVE')}
                            className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600 cursor-pointer"
                            title="Deactivate Company"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                        {c.status !== 'SUSPENDED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(c, 'SUSPENDED')}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                            title="Suspend Company"
                          >
                            <ShieldAlert className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
            {paginatedCompanies.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className={LIST_CODE_PILL_CLASS}>{c.code || '—'}</span>
                    <div className="font-bold text-slate-900 text-sm mt-1 truncate">{c.name}</div>
                  </div>
                  <StatusBadge status={c.status} size="xs" />
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                  <div className="min-w-0">
                    <span className="text-slate-400 block">Primary Admin</span>
                    <span className="font-semibold text-slate-800 truncate block">{c.admin_name || c.contact_person || '—'}</span>
                    <span className="text-slate-500 truncate block">{c.admin_email || c.email || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Usage &amp; Joined</span>
                    <span className="font-semibold text-slate-800 block">{c.users_count ?? 0} users · {c.projects_count ?? 0} projects</span>
                    <span className="text-slate-500 block">{c.created_at ? c.created_at.slice(0, 10) : '—'}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openEditModal(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-600 font-semibold cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {c.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(c, 'ACTIVE')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Activate</span>
                    </button>
                  )}
                  {c.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(c, 'INACTIVE')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 font-semibold cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Deactivate</span>
                    </button>
                  )}
                  {c.status !== 'SUSPENDED' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(c, 'SUSPENDED')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Suspend</span>
                    </button>
                  )}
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
            totalItems={companies.length}
            itemLabel="companies"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCompany ? `Edit Company — ${editingCompany.name}` : 'Register SaaS Customer Company'}
        maxWidth="max-w-xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSubmit} loading={saving}>
              {editingCompany ? 'Save Changes' : 'Register Company'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Company Name"
              required
              placeholder="e.g. Apex Geotech Solutions"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="Company Code (Optional)"
              placeholder="e.g. APEX-GEO"
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Contact Person"
              placeholder="Primary contact"
              value={form.contact_person}
              onChange={(e) => setForm((p) => ({ ...p, contact_person: e.target.value }))}
            />
            <Input
              label="Company Email"
              type="email"
              placeholder="info@company.com"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            />
            <Input
              label="Phone"
              placeholder="+91 98..."
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>

          <Input
            label="Address"
            placeholder="Office headquarters address"
            value={form.address}
            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
          />

          {!editingCompany && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Initial Company Admin Account (Optional)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Admin Full Name"
                  placeholder="e.g. Rajesh Patel"
                  value={form.admin_name}
                  onChange={(e) => setForm((p) => ({ ...p, admin_name: e.target.value }))}
                />
                <Input
                  label="Admin Login Email"
                  type="email"
                  placeholder="admin@company.com"
                  value={form.admin_email}
                  onChange={(e) => setForm((p) => ({ ...p, admin_email: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Admin Password"
                  type="password"
                  placeholder="Min 8 chars, upper/lower/digit"
                  value={form.admin_password}
                  onChange={(e) => setForm((p) => ({ ...p, admin_password: e.target.value }))}
                />
                <Input
                  label="Admin Phone"
                  placeholder="+91 ..."
                  value={form.admin_phone}
                  onChange={(e) => setForm((p) => ({ ...p, admin_phone: e.target.value }))}
                />
              </div>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
};

export default SuperAdminCompaniesPage;
