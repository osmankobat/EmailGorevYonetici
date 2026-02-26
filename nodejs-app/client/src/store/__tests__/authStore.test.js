import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuthStore } from '../authStore';

// Mock the api module
vi.mock('../../services/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
  },
}));

import api from '../../services/api';

describe('authStore', () => {
  beforeEach(() => {
    // Reset the store to its initial state before each test
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      loading: true,
      pendingTwoFactor: false,
      tempToken: null,
      twoFactorEmail: null,
    });
    vi.clearAllMocks();
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.loading).toBe(true);
      expect(state.pendingTwoFactor).toBe(false);
      expect(state.tempToken).toBeNull();
      expect(state.twoFactorEmail).toBeNull();
    });
  });

  describe('login', () => {
    it('should authenticate user on successful login without 2FA', async () => {
      const mockUser = { id: '1', email: 'test@example.com', name: 'Test User' };
      api.post.mockResolvedValueOnce({ data: { user: mockUser } });

      const result = await useAuthStore.getState().login('test@example.com', 'password123', {});

      expect(api.post).toHaveBeenCalledWith('/auth/login', {
        email: 'test@example.com',
        password: 'password123',
        deviceInfo: {},
      });

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(state.pendingTwoFactor).toBe(false);
      expect(state.tempToken).toBeNull();
      expect(result.user).toEqual(mockUser);
    });

    it('should set pending 2FA state when login requires 2FA', async () => {
      const mock2FAResponse = {
        requires2FA: true,
        tempToken: 'temp-token-123',
        maskedEmail: 't***@example.com',
      };
      api.post.mockResolvedValueOnce({ data: mock2FAResponse });

      const result = await useAuthStore.getState().login('test@example.com', 'password123', {});

      const state = useAuthStore.getState();
      expect(state.pendingTwoFactor).toBe(true);
      expect(state.tempToken).toBe('temp-token-123');
      expect(state.twoFactorEmail).toBe('t***@example.com');
      expect(state.isAuthenticated).toBe(false);
      expect(state.user).toBeNull();
      expect(result.requires2FA).toBe(true);
    });

    it('should throw error on failed login', async () => {
      const error = new Error('Invalid credentials');
      api.post.mockRejectedValueOnce(error);

      await expect(
        useAuthStore.getState().login('bad@example.com', 'wrong', {})
      ).rejects.toThrow('Invalid credentials');

      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(false);
      expect(state.user).toBeNull();
    });
  });

  describe('verifyOtp', () => {
    it('should authenticate user on successful OTP verification', async () => {
      const mockUser = { id: '1', email: 'test@example.com' };
      // Set pending 2FA state first
      useAuthStore.setState({ pendingTwoFactor: true, tempToken: 'temp-token-123' });

      api.post.mockResolvedValueOnce({ data: { user: mockUser } });

      const result = await useAuthStore.getState().verifyOtp('123456');

      expect(api.post).toHaveBeenCalledWith('/auth/verify-otp', {
        tempToken: 'temp-token-123',
        code: '123456',
      });

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(state.pendingTwoFactor).toBe(false);
      expect(state.tempToken).toBeNull();
      expect(state.twoFactorEmail).toBeNull();
      expect(result.user).toEqual(mockUser);
    });

    it('should throw error on invalid OTP', async () => {
      useAuthStore.setState({ pendingTwoFactor: true, tempToken: 'temp-token-123' });
      api.post.mockRejectedValueOnce(new Error('Invalid OTP'));

      await expect(useAuthStore.getState().verifyOtp('000000')).rejects.toThrow('Invalid OTP');
    });
  });

  describe('resendOtp', () => {
    it('should call resend-otp endpoint with tempToken', async () => {
      useAuthStore.setState({ tempToken: 'temp-token-abc' });
      api.post.mockResolvedValueOnce({ data: { message: 'OTP resent' } });

      const result = await useAuthStore.getState().resendOtp();

      expect(api.post).toHaveBeenCalledWith('/auth/resend-otp', { tempToken: 'temp-token-abc' });
      expect(result.message).toBe('OTP resent');
    });
  });

  describe('cancelTwoFactor', () => {
    it('should reset 2FA state', () => {
      useAuthStore.setState({
        pendingTwoFactor: true,
        tempToken: 'temp-token-123',
        twoFactorEmail: 't***@example.com',
      });

      useAuthStore.getState().cancelTwoFactor();

      const state = useAuthStore.getState();
      expect(state.pendingTwoFactor).toBe(false);
      expect(state.tempToken).toBeNull();
      expect(state.twoFactorEmail).toBeNull();
    });
  });

  describe('register', () => {
    it('should register and authenticate user', async () => {
      const mockUser = { id: '2', email: 'new@example.com', name: 'New User' };
      const userData = { email: 'new@example.com', password: 'pass123', name: 'New User' };
      api.post.mockResolvedValueOnce({ data: { user: mockUser } });

      const result = await useAuthStore.getState().register(userData);

      expect(api.post).toHaveBeenCalledWith('/auth/register', userData);

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(result.user).toEqual(mockUser);
    });

    it('should throw error on failed registration', async () => {
      api.post.mockRejectedValueOnce(new Error('Email already exists'));

      await expect(
        useAuthStore.getState().register({ email: 'exists@example.com', password: '123' })
      ).rejects.toThrow('Email already exists');

      const state = useAuthStore.getState();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe('logout', () => {
    it('should clear user state on logout', async () => {
      useAuthStore.setState({
        user: { id: '1', email: 'test@example.com' },
        isAuthenticated: true,
        pendingTwoFactor: true,
        tempToken: 'some-token',
        twoFactorEmail: 'masked@email.com',
      });
      api.post.mockResolvedValueOnce({});

      await useAuthStore.getState().logout();

      expect(api.post).toHaveBeenCalledWith('/auth/logout');

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.pendingTwoFactor).toBe(false);
      expect(state.tempToken).toBeNull();
      expect(state.twoFactorEmail).toBeNull();
    });

    it('should clear state even if API call fails', async () => {
      useAuthStore.setState({
        user: { id: '1', email: 'test@example.com' },
        isAuthenticated: true,
      });
      api.post.mockRejectedValueOnce(new Error('Network error'));

      await useAuthStore.getState().logout();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe('logoutAll', () => {
    it('should logout from all sessions and clear state', async () => {
      useAuthStore.setState({
        user: { id: '1', email: 'test@example.com' },
        isAuthenticated: true,
      });
      api.post.mockResolvedValueOnce({});

      await useAuthStore.getState().logoutAll();

      expect(api.post).toHaveBeenCalledWith('/auth/logout-all');

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });

    it('should clear state even if logoutAll API call fails', async () => {
      useAuthStore.setState({
        user: { id: '1', email: 'test@example.com' },
        isAuthenticated: true,
      });
      api.post.mockRejectedValueOnce(new Error('Server error'));

      await useAuthStore.getState().logoutAll();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe('checkAuth', () => {
    it('should set user and authenticated on successful check', async () => {
      const mockUser = { id: '1', email: 'test@example.com' };
      api.get.mockResolvedValueOnce({ data: mockUser });

      await useAuthStore.getState().checkAuth();

      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.isAuthenticated).toBe(true);
      expect(state.loading).toBe(false);
    });

    it('should clear user state and set loading false on failed check', async () => {
      api.get.mockRejectedValueOnce(new Error('Unauthorized'));

      await useAuthStore.getState().checkAuth();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.loading).toBe(false);
    });
  });

  describe('getSessions', () => {
    it('should return session list', async () => {
      const mockSessions = [
        { id: 's1', device: 'Chrome', lastActive: '2024-01-01' },
        { id: 's2', device: 'Firefox', lastActive: '2024-01-02' },
      ];
      api.get.mockResolvedValueOnce({ data: mockSessions });

      const sessions = await useAuthStore.getState().getSessions();

      expect(api.get).toHaveBeenCalledWith('/auth/sessions');
      expect(sessions).toEqual(mockSessions);
    });
  });

  describe('revokeSession', () => {
    it('should call delete endpoint with session id', async () => {
      api.delete.mockResolvedValueOnce({});

      await useAuthStore.getState().revokeSession('session-123');

      expect(api.delete).toHaveBeenCalledWith('/auth/sessions/session-123');
    });
  });
});
