const getBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    const normalized = envUrl.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
    return normalized.endsWith('/api') ? normalized : `${normalized}/api`;
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000/api';
    }
    if (hostname && !hostname.startsWith('127.')) {
      return `http://${hostname}:5000/api`;
    }
  }

  return 'http://localhost:5000/api';
};

const API_BASE_URL = getBaseUrl();

class ApiClient {
  constructor(baseURL) {
    this.baseURL = baseURL;
  }

  getToken() {
    try {
      return localStorage.getItem('geotrack_token');
    } catch {
      return null;
    }
  }

  async request(endpoint, options = {}) {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    let url;
    try {
      url = new URL(this.baseURL + cleanEndpoint);
    } catch {
      url = new URL(this.baseURL + cleanEndpoint, window.location.origin);
    }

    // Append query params if provided
    if (options.params) {
      Object.entries(options.params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.append(key, value);
        }
      });
    }

    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const config = {
      ...options,
      headers
    };

    if (options.body && typeof options.body === 'object') {
      config.body = JSON.stringify(options.body);
    }

    try {
      const response = await fetch(url.toString(), config);
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401 && !cleanEndpoint.includes('/auth/login')) {
          try {
            localStorage.removeItem('geotrack_token');
            localStorage.removeItem('geotrack_user');
          } catch {}
          if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
        }
        const detailList = data?.errors && typeof data.errors === 'object'
          ? Object.entries(data.errors).map(([k, v]) => `${k}: ${v}`).join(', ')
          : '';
        const fullMsg = detailList
          ? `${data.message || 'Validation error'}: ${detailList}`
          : (data.message || `Request failed with status ${response.status}`);
        const error = new Error(fullMsg);
        error.status = response.status;
        error.errors = data.errors || {};
        throw error;
      }

      return data;
    } catch (error) {
      console.error(`API Error on [${options.method || 'GET'}] ${endpoint}:`, error);
      throw error;
    }
  }

  get(endpoint, params = {}) {
    return this.request(endpoint, { method: 'GET', params });
  }

  post(endpoint, body = {}) {
    return this.request(endpoint, { method: 'POST', body });
  }

  put(endpoint, body = {}) {
    return this.request(endpoint, { method: 'PUT', body });
  }

  delete(endpoint, params = {}) {
    return this.request(endpoint, { method: 'DELETE', params });
  }

  async upload(endpoint, formData) {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    let url;
    try {
      url = new URL(this.baseURL + cleanEndpoint);
    } catch {
      url = new URL(this.baseURL + cleanEndpoint, window.location.origin);
    }

    const headers = {};
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: formData
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401 && !cleanEndpoint.includes('/auth/login')) {
          try {
            localStorage.removeItem('geotrack_token');
            localStorage.removeItem('geotrack_user');
          } catch {}
          if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
        }
        const error = new Error(data.message || `Upload failed with status ${response.status}`);
        error.status = response.status;
        throw error;
      }
      return data;
    } catch (error) {
      console.error(`Upload error on ${endpoint}:`, error);
      throw error;
    }
  }
}

export const resolveFileUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('http://') || url.startsWith('https://') || url === '#') {
    return url;
  }
  const root = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${root}${url.startsWith('/') ? '' : '/'}${url}`;
};

export const fetchBlobUrl = async (url) => {
  if (!url || url === '#') throw new Error('Invalid file URL');
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;
  const fullUrl = resolveFileUrl(url);
  const token = apiClient.getToken();
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const response = await fetch(fullUrl, { headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch file (${response.status})`);
  }
  const blob = await response.blob();
  return window.URL.createObjectURL(blob);
};

export const downloadAuthFile = async (url, filename = 'download') => {
  if (!url || url === '#') throw new Error('File URL is unavailable');
  const fullUrl = url.startsWith('/api/') ? `${API_BASE_URL.replace(/\/api\/?$/, '')}${url}` : url.startsWith('http') ? url : `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
  const token = apiClient.getToken();
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const response = await fetch(fullUrl, { headers });
  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status}`);
  }
  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.URL.revokeObjectURL(blobUrl);
};

export const apiClient = new ApiClient(API_BASE_URL);
export default apiClient;
