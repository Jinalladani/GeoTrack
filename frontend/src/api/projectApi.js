import apiClient from './apiClient';

export const projectApi = {
  getProjects: async (params = {}) => {
    return apiClient.get('/projects', params);
  },

  getProject: async (id) => {
    return apiClient.get(`/projects/${id}`);
  },

  createProject: async (data) => {
    return apiClient.post('/projects', data);
  },

  updateProject: async (id, data) => {
    return apiClient.put(`/projects/${id}`, data);
  },

  deleteProject: async (id) => {
    return apiClient.delete(`/projects/${id}`);
  },

  getProjectDashboard: async (id) => {
    return apiClient.get(`/projects/${id}/dashboard`);
  },

  getProjectDocuments: async (id) => {
    return apiClient.get(`/projects/${id}/documents`);
  },

  uploadProjectDocument: async (id, data) => {
    return apiClient.post(`/projects/${id}/documents`, data);
  },

  deleteProjectDocument: async (id, docId) => {
    return apiClient.delete(`/projects/${id}/documents/${docId}`);
  }
};

