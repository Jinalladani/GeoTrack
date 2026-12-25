import apiClient from './apiClient';

export const dashboardApi = {
  getDashboardSummary: async (projectId = null) => {
    return apiClient.get('/dashboard', projectId ? { project_id: projectId } : {});
  }
};
