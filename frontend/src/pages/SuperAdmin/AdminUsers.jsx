import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  Users,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  Building2,
  CheckCircle2,
  PauseCircle,
  Layers
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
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

export const SuperAdminUsersPage = () => {
  const { addToast } = useApp();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getCompanyAdmins({
        search: search || undefined,
        status: statusFilter || undefined
      });
      setAdmins(res?.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to load Company Admin users', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, addToast]);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const stats = useMemo(() => {
    let active = 0;
    let inactive = 0;
    const companiesSet = new Set();
    for (const a of admins) {
      if (a.is_active) active++;
      else inactive++;
      if (a.company_id || a.company_name) companiesSet.add(a.company_id || a.company_name);
    }
    return { total: admins.length, active, inactive, companies: companiesSet.size };
  }, [admins]);

  const totalPages = Math.ceil(admins.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedAdmins = admins.slice(startIndex, startIndex + pageSize);

  const handleToggleAccess = async (adminRow) => {
    try {
      await adminApi.toggleCompanyAdminStatus(adminRow.id);
      addToast(
        `${adminRow.full_name} account ${adminRow.is_active ? 'deactivated' : 'activated'}`,
        'info'
      );
      await loadAdmins();
    } catch (err) {
      addToast(err.message || 'Failed to update access status', 'error');
    }
  };

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={Users}
        title="Company Admin Users"
        subtitle="Registered Company Admin accounts mapped to their customer organization."
        stats={[
          { label: 'Total Admins', value: stats.total, icon: Users, tone: 'blue' },
          { label: 'Active Accounts', value: stats.active, icon: CheckCircle2, tone: 'green' },
          { label: 'Inactive', value: stats.inactive, icon: PauseCircle, tone: 'amber' },
          { label: 'Companies Represented', value: stats.companies, icon: Building2, tone: 'indigo' }
        ]}
      />

      <ListFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search admin name, email, or company..."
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
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' }
            ]
          }
        ]}
        actions={
          <button
            type="button"
            onClick={loadAdmins}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      {loading ? (
        <div className={`${LIST_CARD_CLASS} p-10 text-center text-xs text-slate-400`}>
          Loading Company Admins...
        </div>
      ) : admins.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No Company Admins Found"
          description="Register a company and provision its Company Admin from the Companies tab."
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          <div className="hidden md:block overflow-x-auto">
            <table className={LIST_TABLE_CLASS}>
              <thead className={LIST_THEAD_CLASS}>
                <tr>
                  <th className={`${LIST_TH_CLASS} text-center w-12`}>#</th>
                  <th className={LIST_TH_CLASS}>Company Admin</th>
                  <th className={LIST_TH_CLASS}>Company</th>
                  <th className={LIST_TH_CLASS}>Company Code</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Account Status</th>
                  <th className={LIST_TH_CLASS}>Last Login</th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Access Control</th>
                </tr>
              </thead>
              <tbody className={LIST_TBODY_CLASS}>
                {paginatedAdmins.map((u, idx) => (
                  <tr key={u.id} className={LIST_TR_CLASS}>
                    <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>
                      {startIndex + idx + 1}
                    </td>
                    <td className={LIST_TD_CLASS}>
                      <div className="font-bold text-slate-900">{u.full_name}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className={LIST_TD_CLASS}>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{u.company_name || '—'}</span>
                      </div>
                    </td>
                    <td className={LIST_TD_CLASS}>
                      <span className={LIST_CODE_PILL_CLASS}>{u.company_code || '—'}</span>
                    </td>
                    <td className={`${LIST_TD_CLASS} text-center`}>
                      <StatusBadge status={u.is_active ? 'Active' : 'Inactive'} size="sm" />
                    </td>
                    <td className={`${LIST_TD_CLASS} text-slate-500`}>
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}
                    </td>
                    <td className={`${LIST_TD_CLASS} text-right`}>
                      <button
                        type="button"
                        onClick={() => handleToggleAccess(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-blue-700 text-xs font-semibold cursor-pointer transition"
                      >
                        {u.is_active ? (
                          <>
                            <ToggleRight className="w-4 h-4 text-blue-600" />
                            <span>Deactivate</span>
                          </>
                        ) : (
                          <>
                            <ToggleLeft className="w-4 h-4 text-slate-400" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
            {paginatedAdmins.map((u) => (
              <div
                key={u.id}
                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-sm truncate">{u.full_name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                  </div>
                  <StatusBadge status={u.is_active ? 'Active' : 'Inactive'} size="xs" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{u.company_name || '—'}</span>
                  </div>
                  <span className={LIST_CODE_PILL_CLASS}>{u.company_code || '—'}</span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                  <span className="text-slate-500">
                    Last login: {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : 'Never'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleAccess(u)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-semibold cursor-pointer transition"
                  >
                    {u.is_active ? (
                      <>
                        <ToggleRight className="w-4 h-4 text-blue-600" />
                        <span>Deactivate</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="w-4 h-4 text-slate-400" />
                        <span>Activate</span>
                      </>
                    )}
                  </button>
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
            totalItems={admins.length}
            itemLabel="admins"
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </div>
  );
};

export default SuperAdminUsersPage;
