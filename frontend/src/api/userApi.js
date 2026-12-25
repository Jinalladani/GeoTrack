import apiClient from './apiClient';

export const userApi = {
  getUsers: (params = {}) => apiClient.get('/users', params),
  getUser: (id) => apiClient.get(`/users/${id}`),
  createUser: (data) => apiClient.post('/users', data),
  updateUser: (id, data) => apiClient.put(`/users/${id}`, data),
  toggleUserStatus: (id) => apiClient.post(`/users/${id}/toggle-status`, {}),
  deleteUser: (id) => apiClient.delete(`/users/${id}`),
  getRoles: () => apiClient.get('/roles'),
  getSiteManagers: () => apiClient.get('/users/site-managers'),
  getProjectManagers: () => apiClient.get('/users/project-managers')
};

export default userApi;
