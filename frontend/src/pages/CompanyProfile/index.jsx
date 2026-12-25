import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Mail,
  Phone,
  MapPin,
  UserCheck,
  Users,
  Briefcase,
  ShieldCheck,
  Save,
  Upload,
  Trash2,
  RefreshCw,
  FileText,
  Loader2
} from 'lucide-react';
import { companyApi } from '../../api/companyApi';
import { useApp } from '../../context/AppContext';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import AuthImage from '../../components/ui/AuthImage';
import {
  ListPageHero,
  LIST_CARD_CLASS,
  LIST_CODE_PILL_CLASS
} from '../../components/ui/ListPageShell';

const INITIAL_FORM = {
  name: '',
  contact_person: '',
  email: '',
  phone: '',
  address: '',
  logo_url: '',
  logo_file_name: ''
};

export const CompanyProfilePage = () => {
  const { addToast } = useApp();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await companyApi.getProfile();
      const data = res?.data || res;
      if (data && data.id) {
        setProfile(data);
        setForm({
          name: data.name || '',
          contact_person: data.contact_person || '',
          email: data.email || '',
          phone: data.phone || '',
          address: data.address || '',
          logo_url: data.logo_url || '',
          logo_file_name: ''
        });
      }
    } catch (err) {
      addToast(err?.message || 'Failed to load company profile', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast('Logo image must be 5 MB or smaller', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        logo_url: String(reader.result || ''),
        logo_file_name: file.name
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      addToast('Company name is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        contact_person: form.contact_person.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        logo_url: form.logo_url || null,
        logo_file_name: form.logo_file_name || undefined
      };
      const res = await companyApi.updateProfile(payload);
      const updated = res?.data || res;
      if (updated && updated.id) {
        setProfile(updated);
        setForm((prev) => ({
          ...prev,
          name: updated.name || prev.name,
          logo_url: updated.logo_url || '',
          logo_file_name: ''
        }));
      }
      addToast('Company profile updated successfully', 'success');
    } catch (err) {
      addToast(err?.message || 'Failed to update company profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !profile) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center text-slate-500 shadow-2xs">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600 mb-2" />
        <p className="text-xs font-semibold text-slate-700">Loading company profile...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 w-full">
      <ListPageHero
        icon={Building2}
        title="Company Profile"
        subtitle="Manage your organization identity, official contact details, and PDF investigation agency branding."
        stats={[
          { label: 'Company Code', value: profile?.code || '-', icon: ShieldCheck, tone: 'blue' },
          { label: 'Team Members', value: profile?.users_count ?? 0, icon: Users, tone: 'indigo' },
          { label: 'Projects', value: profile?.projects_count ?? 0, icon: Briefcase, tone: 'green' },
          { label: 'Account Status', value: profile?.status || 'ACTIVE', icon: UserCheck, tone: 'amber' }
        ]}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={RefreshCw}
            onClick={loadProfile}
            className="text-xs"
          >
            Refresh
          </Button>
        }
      />

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Branding & Summary Card */}
        <div className="lg:col-span-4 space-y-4">
          <div className={`${LIST_CARD_CLASS} p-5 space-y-4`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Organization Logo</h2>
              <StatusBadge status={profile?.status || 'ACTIVE'} size="xs" />
            </div>

            <div className="border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/70 p-6 flex flex-col items-center justify-center text-center gap-3">
              {form.logo_url ? (
                <AuthImage
                  src={form.logo_url}
                  alt={form.name || 'Company Logo'}
                  className="max-h-24 w-auto object-contain rounded-lg border border-slate-200 bg-white p-1.5 shadow-2xs"
                  fallback={
                    <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                      <Building2 className="w-8 h-8" />
                    </div>
                  }
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <Building2 className="w-8 h-8" />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-2xs transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{form.logo_url ? 'Change Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>

                {form.logo_url && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, logo_url: '', logo_file_name: '' }))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400">PNG, JPG, WEBP up to 5 MB</p>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Tenant Code</span>
                <span className={LIST_CODE_PILL_CLASS}>{profile?.code || 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Primary Admin</span>
                <span className="font-semibold text-slate-800">{profile?.admin_name || profile?.contact_person || '-'}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3">
            <FileText className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs text-blue-900 space-y-1">
              <p className="font-bold">PDF Investigation Agency Branding</p>
              <p className="text-blue-800/90 leading-relaxed">
                Your <strong>Company Name</strong> is automatically printed as the Investigation Agency on generated Borehole Log PDFs and RFI PDFs across all company projects.
              </p>
            </div>
          </div>
        </div>

        {/* Right: Editable Organization Details */}
        <div className={`lg:col-span-8 ${LIST_CARD_CLASS} p-5 sm:p-6 space-y-5`}>
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Organization Details</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Keep your company contact details and official address up to date. Account code and billing status are managed by Platform Admin.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                Company / Investigation Agency Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. GeoTrack Engineering Pvt. Ltd."
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">Contact Person</label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={form.contact_person}
                  onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                  placeholder="Primary representative"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">Official Company Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="info@company.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">Phone Number</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">Company Code (Read-Only)</label>
              <input
                type="text"
                disabled
                value={profile?.code || ''}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-500 cursor-not-allowed"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1.5">Office Address</label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <textarea
                  rows={3}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Registered office street, city, state, postal code"
                  className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              icon={Save}
              loading={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl"
            >
              Save Company Profile
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
