import React from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Mail, Phone, MapPin, UserCheck, Briefcase, Calendar } from 'lucide-react';

export const ClientDetailsModal = ({ isOpen, onClose, client, onEdit }) => {
  if (!client) return null;

  const projects = client.projects || [];
  const initials = client.name ? client.name.substring(0, 2).toUpperCase() : 'CL';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={client.name}
      subtitle="Client Organization Profile & Projects"
      maxWidth="max-w-2xl"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          {onEdit && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onClose();
                onEdit(client);
              }}
            >
              Edit Client
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-6">
        {/* Top Info Card */}
        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                {initials}
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">{client.name}</h4>
                <p className="text-xs text-slate-500">{client.address || 'Client Organization'}</p>
              </div>
            </div>
            <StatusBadge status={client.is_active ? 'Active' : 'Inactive'} size="sm" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-600 border-t border-slate-200/80">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Contact: <strong className="text-slate-800">{client.contact_person || 'Not Specified'}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Phone: <strong className="text-slate-800">{client.phone || 'N/A'}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Email: <strong className="text-slate-800">{client.email || 'N/A'}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Created: <strong className="text-slate-800">{client.created_at ? client.created_at.substring(0, 10) : 'N/A'}</strong></span>
            </div>
          </div>

          {client.address && (
            <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-start gap-2 text-xs text-slate-600">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>Office Address: <span className="text-slate-800">{client.address}</span></span>
            </div>
          )}
        </div>

        {/* Associated Projects Section */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-blue-600" />
              Associated Projects ({projects.length})
            </h4>
          </div>

          {projects.length === 0 ? (
            <div className="text-center py-6 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              <Briefcase className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs text-slate-500 font-medium">No projects currently linked to this client</p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-100 text-[11px] font-semibold text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">PROJECT CODE</th>
                    <th className="py-2.5 px-3">PROJECT NAME</th>
                    <th className="py-2.5 px-3">LOCATION</th>
                    <th className="py-2.5 px-3">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {projects.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-900">{p.project_code}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">{p.project_name}</td>
                      <td className="py-2.5 px-3 text-slate-500">{p.location || 'N/A'}</td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={p.status} size="xs" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
