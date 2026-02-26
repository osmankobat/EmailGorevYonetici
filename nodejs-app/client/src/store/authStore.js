import { create } from 'zustand';
import api from '../services/api';

export const useAuthStore = create((set, get) => ({
  user: null,
  isAuthenticated: false,
  loading: true,

  // 2FA state
  pendingTwoFactor: false,
  tempToken: null,
  twoFactorEmail: null,

  login: async (email, password, deviceInfo, rememberMe = false) => {
    const { data } = await api.post('/auth/login', { email, password, deviceInfo, rememberMe });

    if (data.requires2FA) {
      set({
        pendingTwoFactor: true,
        tempToken: data.tempToken,
        twoFactorEmail: data.maskedEmail
      });
      return data;
    }

    set({ user: data.user, isAuthenticated: true, pendingTwoFactor: false, tempToken: null, twoFactorEmail: null });
    return data;
  },

  verifyOtp: async (code) => {
    const { tempToken } = get();
    const { data } = await api.post('/auth/verify-otp', { tempToken, code });
    set({ user: data.user, isAuthenticated: true, pendingTwoFactor: false, tempToken: null, twoFactorEmail: null });
    return data;
  },

  resendOtp: async () => {
    const { tempToken } = get();
    const { data } = await api.post('/auth/resend-otp', { tempToken });
    return data;
  },

  cancelTwoFactor: () => {
    set({ pendingTwoFactor: false, tempToken: null, twoFactorEmail: null });
  },

  register: async (userData) => {
    const { data } = await api.post('/auth/register', userData);
    set({ user: data.user, isAuthenticated: true });
    return data;
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    }
    set({ user: null, isAuthenticated: false, pendingTwoFactor: false, tempToken: null, twoFactorEmail: null });
  },

  logoutAll: async () => {
    try {
      await api.post('/auth/logout-all');
    } catch (error) {
      console.error('Logout all error:', error);
    }
    set({ user: null, isAuthenticated: false });
  },

  checkAuth: async () => {
    try {
      const { data } = await api.get('/auth/me');
      set({ user: data, isAuthenticated: true, loading: false });
    } catch (error) {
      set({ user: null, isAuthenticated: false, loading: false });
    }
  },

  getSessions: async () => {
    const { data } = await api.get('/auth/sessions');
    return data;
  },

  revokeSession: async (sessionId) => {
    await api.delete(`/auth/sessions/${sessionId}`);
  }
}));
