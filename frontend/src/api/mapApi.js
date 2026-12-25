import { apiClient } from './apiClient';

export const mapApi = {
  getMapBoreholes: (params) => apiClient.get('/maps/boreholes', params)
};
