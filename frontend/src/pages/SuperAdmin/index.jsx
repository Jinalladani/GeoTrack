import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Database,
  Building2,
  Users,
  CreditCard,
  Activity,
  RefreshCw,
  ArrowRight,
  BarChart3
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  ListPageHero,
  LIST_CARD_CLASS,
  LIST_CODE_PILL_CLASS
} from '../../components/ui/ListPageShell';
import { useApp } from '../../context/AppContext';

export const SuperAdminPage = () => {
  const { addToast } = useApp();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getOverview();
      if (res?.data) setOverview(res.data);
    } catch (err) {
      addToast(err.message || 'Failed to load SaaS platform overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const counts = overview?.counts || {};
  const recentCompanies = overview?.recent_companies || [];
  const recentActivities = overview?.recent_activities || [];

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={ShieldCheck}
        title="SaaS Platform Overview"
        subtitle="Platform-wide companies, customer admin accounts, and subscription readiness."
        headerRight={
          <>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                overview?.database === 'healthy'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              DB: {loading ? 'Checking...' : (overview?.database || 'unknown').toUpperCase()}
            </span>
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </>
        }
        stats={[
          { label: 'Registered Companies', value: counts.companies_total ?? 0, icon: Building2, tone: 'blue' },
          { label: 'Company Admins', value: counts.company_admins_total ?? 0, icon: Users, tone: 'indigo' },
          { label: 'Active Users', value: counts.users_active ?? 0, icon: BarChart3, tone: 'green' },
          { label: 'Subscription Phase', value: 'Coming Soon', icon: CreditCard, tone: 'amber' }
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={LIST_CARD_CLASS}>
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/90 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Recent Registered Companies</h2>
            </div>
            <Link
              to="/super-admin/companies"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-[13px]">
            {recentCompanies.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">No companies registered yet.</div>
            ) : (
              recentCompanies.map((c) => (
                <div key={c.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-blue-50/35 transition">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 truncate">{c.name}</span>
                      {c.code && <span className={LIST_CODE_PILL_CLASS}>{c.code}</span>}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      Admin: {c.admin_name || c.contact_person || '—'} · {c.admin_email || c.email || '—'}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={c.status} size="xs" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className={LIST_CARD_CLASS}>
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/90 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Recent Platform Activities</h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {counts.audit_logs_total ?? 0} total events
            </span>
          </div>
          <div className="divide-y divide-slate-100 text-[13px]">
            {recentActivities.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">No recent activities recorded.</div>
            ) : (
              recentActivities.map((log) => (
                <div key={log.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-blue-50/35 transition">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={LIST_CODE_PILL_CLASS}>{log.action}</span>
                      <span className="font-semibold text-slate-700 truncate">{log.entity_type}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">By {log.actor || 'System'}</div>
                  </div>
                  <span className="text-xs text-slate-400 whitespace-nowrap tabular-nums">
                    {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminPage;
