import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Building2, RefreshCw, Edit2, Layers } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { ListPageHero, LIST_CARD_CLASS, LIST_CODE_PILL_CLASS } from '../../components/ui/ListPageShell';
import { useApp } from '../../context/AppContext';

export const SuperAdminRolesPage = () => {
  const { addToast } = useApp();
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingRole, setEditingRole] = useState(null);
  const [descriptionInput, setDescriptionInput] = useState('');
  const [permsText, setPermsText] = useState('');
  const [saving, setSaving] = useState(false);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getRoles();
      setRoles(res?.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to load platform roles', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const openEdit = (role) => {
    setEditingRole(role);
    setDescriptionInput(role.description || '');
    setPermsText((role.permissions || []).join(', '));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingRole) return;
    setSaving(true);
    try {
      const permissions = permsText
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      await adminApi.updateRole(editingRole.id, {
        description: descriptionInput,
        permissions
      });
      addToast(`Updated permissions for ${editingRole.code}`, 'success');
      setEditingRole(null);
      await loadRoles();
    } catch (err) {
      addToast(err.message || 'Failed to update role', 'error');
    } finally {
      setSaving(false);
    }
  };

  const platformRoles = roles.filter((r) => (r.scope || '').toUpperCase() === 'PLATFORM' || r.code === 'SUPER_ADMIN');
  const companyRoles = roles.filter((r) => !platformRoles.includes(r));

  const renderRoleCard = (r, isPlatform) => (
    <div key={r.id} className={`${LIST_CARD_CLASS} p-4 space-y-3`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 text-sm">{r.name}</span>
            <span
              className={
                isPlatform
                  ? 'px-2.5 py-0.5 rounded-md bg-[#0B192C] text-white text-xs font-semibold'
                  : LIST_CODE_PILL_CLASS
              }
            >
              {r.code}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">{r.description || 'No description configured.'}</p>
        </div>

        <button
          type="button"
          onClick={() => openEdit(r)}
          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
          title="Edit role permissions"
        >
          <Edit2 className="w-4 h-4" />
        </button>
      </div>

      <div className="pt-2 border-t border-slate-100">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
          Assigned Permission Keys ({(r.permissions || []).length})
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(r.permissions || []).length === 0 ? (
            <span className="text-xs text-slate-400 italic">Default role guards</span>
          ) : (
            r.permissions.map((perm) => (
              <span
                key={perm}
                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
              >
                {perm}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={ShieldCheck}
        title="Platform & Company Roles"
        subtitle="Platform owner privileges are strictly isolated from company-level employee roles."
        headerRight={
          <button
            type="button"
            onClick={loadRoles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
        stats={[
          { label: 'Total Roles', value: roles.length, icon: Layers, tone: 'blue' },
          { label: 'Platform Roles', value: platformRoles.length, icon: ShieldCheck, tone: 'indigo' },
          { label: 'Company Roles', value: companyRoles.length, icon: Building2, tone: 'green' }
        ]}
      />

      {loading ? (
        <div className={`${LIST_CARD_CLASS} p-10 text-center text-xs text-slate-400`}>
          Loading roles matrix...
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              Platform-Level Roles (SaaS Owner Only)
            </h2>
            <div className="grid grid-cols-1 gap-3">
              {platformRoles.map((r) => renderRoleCard(r, true))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-blue-600" />
              Company-Level Roles (Assignable Within Tenant Companies)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {companyRoles.map((r) => renderRoleCard(r, false))}
            </div>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(editingRole)}
        onClose={() => setEditingRole(null)}
        title={editingRole ? `Edit Role — ${editingRole.code}` : 'Edit Role'}
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditingRole(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSave} loading={saving}>
              Save Permissions
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <Input
            label="Role Description"
            value={descriptionInput}
            onChange={(e) => setDescriptionInput(e.target.value)}
          />
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Permission Keys (comma-separated)
            </label>
            <textarea
              rows={4}
              value={permsText}
              onChange={(e) => setPermsText(e.target.value)}
              className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default SuperAdminRolesPage;
