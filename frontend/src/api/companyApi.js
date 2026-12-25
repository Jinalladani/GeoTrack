import apiClient from './apiClient';

export const companyApi = {
  getProfile: () => apiClient.get('/company/profile'),
  updateProfile: (data) => apiClient.put('/company/profile', data),
};

export default companyApi;
