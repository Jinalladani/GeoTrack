import apiClient from './apiClient';

export const authApi = {
  login: async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    if (res.data?.token) {
      localStorage.setItem('geotrack_token', res.data.token);
      localStorage.setItem('geotrack_user', JSON.stringify(res.data.user));
    }
    return res;
  },

  getMe: async () => {
    return apiClient.get('/auth/me');
  },

  getRoles: async () => {
    return apiClient.get('/auth/roles');
  },

  changePassword: async (currentPassword, newPassword) => {
    const res = await apiClient.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword
    });
    if (res.data?.token) {
      localStorage.setItem('geotrack_token', res.data.token);
      localStorage.setItem('geotrack_user', JSON.stringify(res.data.user));
    }
    return res;
  },

  refreshToken: async () => {
    const res = await apiClient.post('/auth/refresh');
    if (res.data?.token) {
      localStorage.setItem('geotrack_token', res.data.token);
    }
    return res;
  },

  logout: async () => {
    try {
      if (localStorage.getItem('geotrack_token')) {
        await apiClient.post('/auth/logout');
      }
    } catch {
      // Ignore network/expiry errors on logout; still clear local session state
    } finally {
      localStorage.removeItem('geotrack_token');
      localStorage.removeItem('geotrack_user');
      localStorage.removeItem('geotrack_role');
    }
  }
};
