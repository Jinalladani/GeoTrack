import apiClient from './apiClient';

export const sampleApi = {
  getSamples: async (params = {}) => {
    return apiClient.get('/samples', params);
  },

  getSample: async (id) => {
    return apiClient.get(`/samples/${id}`);
  },

  createSample: async (data) => {
    return apiClient.post('/samples', data);
  },

  updateSample: async (id, data) => {
    return apiClient.put(`/samples/${id}`, data);
  },

  deleteSample: async (id) => {
    return apiClient.delete(`/samples/${id}`);
  }
};
