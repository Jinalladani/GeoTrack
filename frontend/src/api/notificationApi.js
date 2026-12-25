import { apiClient } from './apiClient';

export const notificationApi = {
  getNotifications: (params) => apiClient.get('/notifications', params),
  markAsRead: (id) => apiClient.put(`/notifications/${id}/read`)
};
