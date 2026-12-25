import apiClient from './apiClient';

export const clientApi = {
  getClients: async (params = {}) => {
    return apiClient.get('/clients', params);
  },
  getClient: async (id) => {
    return apiClient.get(`/clients/${id}`);
  },
  createClient: async (data) => {
    return apiClient.post('/clients', data);
  },
  updateClient: async (id, data) => {
    return apiClient.put(`/clients/${id}`, data);
  },
  toggleClientStatus: async (id) => {
    return apiClient.post(`/clients/${id}/toggle-status`, {});
  },
  deleteClient: async (id) => {
    return apiClient.delete(`/clients/${id}`);
  }
};

export default clientApi;
