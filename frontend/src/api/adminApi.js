import { apiClient } from './apiClient';

export const adminApi = {
  getOverview: () => apiClient.get('/superadmin/overview'),
  getCompanies: (params = {}) => apiClient.get('/superadmin/companies', params),
  createCompany: (data) => apiClient.post('/superadmin/companies', data),
  updateCompany: (id, data) => apiClient.put(`/superadmin/companies/${id}`, data),
  updateCompanyStatus: (id, status) => apiClient.put(`/superadmin/companies/${id}/status`, { status }),
  getCompanyAdmins: (params = {}) => apiClient.get('/superadmin/users', params),
  toggleCompanyAdminStatus: (id) => apiClient.post(`/superadmin/users/${id}/toggle-status`),
  getRoles: () => apiClient.get('/superadmin/roles'),
  updateRole: (id, data) => apiClient.put(`/superadmin/roles/${id}`, data),
  getSettings: () => apiClient.get('/superadmin/settings'),
  updateSettings: (data) => apiClient.put('/superadmin/settings', data),
  getAuditLogs: (params = {}) => apiClient.get('/superadmin/audit-logs', params),
};
