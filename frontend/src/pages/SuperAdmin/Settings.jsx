import React, { useCallback, useEffect, useState } from 'react';
import { Settings, ShieldCheck, Save, KeyRound } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { authApi } from '../../api/authApi';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ListPageHero, LIST_CARD_CLASS } from '../../components/ui/ListPageShell';
import { useApp } from '../../context/AppContext';

export const SuperAdminSettingsPage = () => {
  const { addToast, currentUser, setCurrentUser } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState({
    full_name: '',
    email: '',
    phone: ''
  });
  const [settingsList, setSettingsList] = useState([]);
  const [settingsValues, setSettingsValues] = useState({});

  const [pwForm, setPwForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [pwSaving, setPwSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSettings();
      if (res?.data) {
        setProfile(res.data.profile || {});
        const rows = res.data.settings || [];
        setSettingsList(rows);
        const valMap = {};
        rows.forEach((r) => {
          valMap[r.key] = r.value;
        });
        setSettingsValues(valMap);
      }
    } catch (err) {
      addToast(err.message || 'Failed to load platform settings', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminApi.updateSettings({
        profile: {
          full_name: profile.full_name,
          phone: profile.phone
        },
        settings: settingsValues
      });
      if (res?.data?.profile && currentUser) {
        const updatedUser = { ...currentUser, full_name: res.data.profile.full_name, phone: res.data.profile.phone };
        setCurrentUser(updatedUser);
        localStorage.setItem('geotrack_user', JSON.stringify(updatedUser));
      }
      addToast('Super Admin profile and platform settings saved', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (!pwForm.current_password || !pwForm.new_password) {
      addToast('Current and new password are required', 'error');
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      addToast('New passwords do not match', 'error');
      return;
    }
    setPwSaving(true);
    try {
      await authApi.changePassword(pwForm.current_password, pwForm.new_password);
      addToast('Super Admin password updated successfully', 'success');
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
    } catch (err) {
      addToast(err.message || 'Password update failed', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={Settings}
        title="Platform Settings"
        subtitle="Manage software owner profile, global application defaults, and platform security configuration."
      />

      {loading ? (
        <div className={`${LIST_CARD_CLASS} p-10 text-center text-xs text-slate-400`}>
          Loading platform configuration...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={handleSaveSettings} className={`${LIST_CARD_CLASS} p-5 space-y-5`}>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Owner Profile &amp; General Settings</h2>
            </div>

            <div className="space-y-3">
              <Input
                label="Super Admin Name"
                required
                value={profile.full_name || ''}
                onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))}
              />
              <Input label="Super Admin Email" value={profile.email || ''} disabled />
              <Input
                label="Phone"
                value={profile.phone || ''}
                onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Platform Parameters
              </h3>
              {settingsList.map((s) => {
                const val = settingsValues[s.key];
                const isBool = typeof val === 'boolean';
                return (
                  <div key={s.key} className="space-y-1">
                    {isBool ? (
                      <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                        <div>
                          <span className="text-xs font-semibold text-slate-800 block">{s.key}</span>
                          <span className="text-xs text-slate-500">{s.description}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => setSettingsValues((prev) => ({ ...prev, [s.key]: e.target.checked }))}
                          className="w-4 h-4 accent-blue-600"
                        />
                      </label>
                    ) : (
                      <Input
                        label={`${s.key} (${s.category})`}
                        value={val ?? ''}
                        onChange={(e) => setSettingsValues((prev) => ({ ...prev, [s.key]: e.target.value }))}
                        placeholder={s.description}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" size="sm" icon={Save} loading={saving}>
                Save Platform Settings
              </Button>
            </div>
          </form>

          <form onSubmit={handlePasswordChange} className={`${LIST_CARD_CLASS} p-5 space-y-4 h-fit`}>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Super Admin Security &amp; Password</h2>
            </div>

            <p className="text-xs text-slate-500">
              Changing your password immediately revokes older active JWT sessions via token version rotation.
            </p>

            <Input
              label="Current Password"
              type="password"
              required
              value={pwForm.current_password}
              onChange={(e) => setPwForm((p) => ({ ...p, current_password: e.target.value }))}
            />
            <Input
              label="New Strong Password"
              type="password"
              required
              placeholder="Min 8 chars, upper, lower, and digit"
              value={pwForm.new_password}
              onChange={(e) => setPwForm((p) => ({ ...p, new_password: e.target.value }))}
            />
            <Input
              label="Confirm New Password"
              type="password"
              required
              value={pwForm.confirm_password}
              onChange={(e) => setPwForm((p) => ({ ...p, confirm_password: e.target.value }))}
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="outline" size="sm" loading={pwSaving}>
                Update Super Admin Password
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default SuperAdminSettingsPage;
