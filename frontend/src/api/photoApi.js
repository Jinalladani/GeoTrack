import { apiClient } from './apiClient';

export const photoApi = {
  getPhotos: (params) => apiClient.get('/photos', params),
  uploadPhoto: (data) => apiClient.post('/photos', data),
  createPhoto: (data) => apiClient.post('/photos', data),
  deletePhoto: (id) => apiClient.delete(`/photos/${id}`),
  getDocuments: (params) => apiClient.get('/documents', params),
  uploadDocument: (data) => apiClient.post('/documents', data),
  deleteDocument: (id) => apiClient.delete(`/documents/${id}`)
};
