import apiClient, { downloadAuthFile } from './apiClient';

const fetchPdfBlob = async (url, fallbackError) => {
  const token = apiClient.getToken();
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!response.ok) {
    const errPayload = await response.json().catch(() => null);
    throw new Error(errPayload?.message || `${fallbackError} (HTTP ${response.status})`);
  }
  return response.blob();
};

const triggerBlobDownload = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};

export const boreholeApi = {
  getBoreholes: async (params = {}) => {
    return apiClient.get('/boreholes', params);
  },

  getBorehole: async (id) => {
    return apiClient.get(`/boreholes/${id}`);
  },

  createBorehole: async (data) => {
    return apiClient.post('/boreholes', data);
  },

  updateBorehole: async (id, data) => {
    return apiClient.put(`/boreholes/${id}`, data);
  },

  deleteBorehole: async (id) => {
    return apiClient.delete(`/boreholes/${id}`);
  },

  // Drilling Layers
  getDrillingLayers: async (id) => {
    return apiClient.get(`/boreholes/${id}/drilling-layers`);
  },

  addDrillingLayer: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/drilling-layers`, data);
  },

  updateDrillingLayer: async (id, layerId, data) => {
    return apiClient.put(`/boreholes/${id}/drilling-layers/${layerId}`, data);
  },

  deleteDrillingLayer: async (id, layerId) => {
    return apiClient.delete(`/boreholes/${id}/drilling-layers/${layerId}`);
  },

  bulkAddDrillingLayers: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/drilling-layers/bulk`, data);
  },

  clearDrillingLayers: async (id) => {
    return apiClient.delete(`/boreholes/${id}/drilling-layers/clear`);
  },

  // Soil & Rock Stratifications (New dedicated table)
  getStratifications: async (id) => {
    return apiClient.get(`/boreholes/${id}/stratifications`);
  },

  addStratification: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/stratifications`, data);
  },

  bulkAddStratifications: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/stratifications/bulk`, data);
  },

  updateStratification: async (id, stratId, data) => {
    return apiClient.put(`/boreholes/${id}/stratifications/${stratId}`, data);
  },

  deleteStratification: async (id, stratId) => {
    return apiClient.delete(`/boreholes/${id}/stratifications/${stratId}`);
  },

  clearStratifications: async (id) => {
    return apiClient.delete(`/boreholes/${id}/stratifications/clear`);
  },

  // SPT Records
  getSPT: async (id) => {
    return apiClient.get(`/boreholes/${id}/spt`);
  },

  addSPT: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/spt`, data);
  },

  updateSPT: async (id, sptId, data) => {
    return apiClient.put(`/boreholes/${id}/spt/${sptId}`, data);
  },

  deleteSPT: async (id, sptId) => {
    return apiClient.delete(`/boreholes/${id}/spt/${sptId}`);
  },

  // Groundwater
  getGroundwater: async (id) => {
    return apiClient.get(`/boreholes/${id}/groundwater`);
  },

  addGroundwater: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/groundwater`, data);
  },

  updateGroundwater: async (id, gwId, data) => {
    return apiClient.put(`/boreholes/${id}/groundwater/${gwId}`, data);
  },

  deleteGroundwater: async (id, gwId) => {
    return apiClient.delete(`/boreholes/${id}/groundwater/${gwId}`);
  },

  // Documents
  getDocuments: async (id) => {
    return apiClient.get(`/boreholes/${id}/documents`);
  },

  uploadDocument: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/documents`, data);
  },

  deleteDocument: async (id, docId) => {
    return apiClient.delete(`/boreholes/${id}/documents/${docId}`);
  },

  // Photos
  getPhotos: async (id) => {
    return apiClient.get(`/boreholes/${id}/photos`);
  },

  uploadPhoto: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/photos`, data);
  },

  deletePhoto: async (id, photoId) => {
    return apiClient.delete(`/boreholes/${id}/photos/${photoId}`);
  },

  // PDF & RFI Generation
  getPdfData: async (id) => {
    return apiClient.get(`/boreholes/${id}/pdf-data`);
  },

  updatePdfMetadata: async (id, data) => {
    return apiClient.put(`/boreholes/${id}/pdf-metadata`, data);
  },

  fetchBorelogPdfBlobUrl: async (id) => {
    const blob = await fetchPdfBlob(
      `${apiClient.baseURL}/boreholes/${id}/generate-borelog-pdf`,
      'Failed to load Borehole Log PDF preview'
    );
    return window.URL.createObjectURL(blob);
  },

  fetchRfiPdfBlobUrl: async (id, params = {}) => {
    const url = new URL(`${apiClient.baseURL}/boreholes/${id}/generate-rfi-pdf`);
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, value);
      }
    });
    const blob = await fetchPdfBlob(url.toString(), 'Failed to load RFI PDF preview');
    return window.URL.createObjectURL(blob);
  },

  downloadBorelogPdf: async (id, filename = 'borehole_log.pdf') => {
    const blob = await fetchPdfBlob(
      `${apiClient.baseURL}/boreholes/${id}/generate-borelog-pdf`,
      'Failed to generate Borehole Log PDF'
    );
    triggerBlobDownload(blob, filename);
  },

  downloadRfiPdf: async (id, filename = 'rfi_sheet.pdf', params = {}) => {
    const urlObj = new URL(`${apiClient.baseURL}/boreholes/${id}/generate-rfi-pdf`);
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        urlObj.searchParams.append(key, value);
      }
    });
    const blob = await fetchPdfBlob(urlObj.toString(), 'Failed to generate RFI PDF');
    triggerBlobDownload(blob, filename);
  },

  // Excel Templates & Uploads
  uploadSamplesExcel: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.upload(`/boreholes/${id}/upload-samples-excel`, formData);
  },

  downloadSamplesTemplate: async (id, filename = 'samples_template.xlsx') => {
    return downloadAuthFile(`/boreholes/${id}/samples-template`, filename);
  },

  uploadStrataExcel: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.upload(`/boreholes/${id}/upload-strata-excel`, formData);
  },

  downloadStrataTemplate: async (id, filename = 'strata_template.xlsx') => {
    return downloadAuthFile(`/boreholes/${id}/strata-template`, filename);
  },

  // Field Permeability Tests (IS 5529 Part-1 2013 RA 2019)
  getPermeabilityTests: async (id) => {
    return apiClient.get(`/boreholes/${id}/permeability-tests`);
  },

  createPermeabilityTest: async (id, data) => {
    return apiClient.post(`/boreholes/${id}/permeability-tests`, data);
  },

  updatePermeabilityTest: async (id, testId, data) => {
    return apiClient.put(`/boreholes/${id}/permeability-tests/${testId}`, data);
  },

  deletePermeabilityTest: async (id, testId) => {
    return apiClient.delete(`/boreholes/${id}/permeability-tests/${testId}`);
  }
};

