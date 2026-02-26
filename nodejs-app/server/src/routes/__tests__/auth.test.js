/**
 * Comprehensive integration tests for auth routes (/api/auth)
 *
 * Covers: register, login, OTP verify/resend, refresh, logout,
 *         logout-all, sessions, revoke session, /me, profile, password.
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

// ---------------------------------------------------------------------------
// Mocks – must be declared before the modules that depend on them are imported
// ---------------------------------------------------------------------------

// Prisma
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    otpCode: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
  },
}));

// TokenService
jest.unstable_mockModule('../../services/TokenService.js', () => ({
  __esModule: true,
  default: {
    generateAccessToken: jest.fn(),
    createRefreshToken: jest.fn(),
    validateRefreshToken: jest.fn(),
    revokeToken: jest.fn(),
    revokeAllUserTokens: jest.fn(),
    getUserSessions: jest.fn(),
    revokeSession: jest.fn(),
  },
}));

// OtpService
jest.unstable_mockModule('../../services/OtpService.js', () => ({
  __esModule: true,
  default: {
    generateOtp: jest.fn(),
    verifyOtp: jest.fn(),
    countRecentOtps: jest.fn(),
  },
}));

// EmailService
jest.unstable_mockModule('../../services/EmailService.js', () => ({
  __esModule: true,
  emailService: {
    sendOtpEmail: jest.fn(),
  },
  default: {
    sendOtpEmail: jest.fn(),
  },
}));

// bcryptjs
jest.unstable_mockModule('bcryptjs', () => ({
  __esModule: true,
  default: {
    hash: jest.fn(),
    compare: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Dynamic imports (after mocks are registered)
// ---------------------------------------------------------------------------
const { default: prisma } = await import('../../lib/prisma.js');
const { default: TokenService } = await import('../../services/TokenService.js');
const { default: OtpService } = await import('../../services/OtpService.js');
const { emailService } = await import('../../services/EmailService.js');
const { default: bcrypt } = await import('bcryptjs');
const { default: authRouter } = await import('../auth.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-testing';

/** Build a minimal Express app that mounts the auth router. */
function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRouter);
  return app;
}

/** Create a valid JWT access token for authenticated routes. */
function createAccessToken(payload = {}) {
  const defaults = { id: 1, email: 'test@test.com', username: 'testuser', role: 'user' };
  return jwt.sign({ ...defaults, ...payload }, JWT_SECRET, { expiresIn: '1h' });
}

/** Minimal user object returned by prisma. */
function mockUser(overrides = {}) {
  return {
    id: 1,
    email: 'test@test.com',
    username: 'testuser',
    passwordHash: 'hashed-password',
    fullName: 'Test User',
    role: 'user',
    isActive: true,
    twoFactorEnabled: false,
    createdAt: new Date('2024-01-01'),
    lastLogin: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Test suites
// ---------------------------------------------------------------------------

describe('Auth Routes (/api/auth)', () => {
  let app;

  beforeEach(() => {
    app = createApp();
    jest.clearAllMocks();
  });

  // =========================================================================
  // 1. REGISTER
  // =========================================================================
  describe('POST /api/auth/register', () => {
    const registerPayload = {
      email: 'new@test.com',
      username: 'newuser',
      password: 'SecurePass123!',
      fullName: 'New User',
    };

    it('should register a new user and return user data with cookies', async () => {
      prisma.user.findFirst.mockResolvedValue(null); // no existing user
      bcrypt.hash.mockResolvedValue('hashed-pw');
      const created = mockUser({
        id: 10,
        email: 'new@test.com',
        username: 'newuser',
        fullName: 'New User',
      });
      prisma.user.create.mockResolvedValue(created);
      TokenService.generateAccessToken.mockReturnValue('access-token-abc');
      TokenService.createRefreshToken.mockResolvedValue('refresh-token-xyz');

      const res = await request(app)
        .post('/api/auth/register')
        .send(registerPayload)
        .expect(200);

      expect(res.body.user).toEqual({
        id: 10,
        email: 'new@test.com',
        username: 'newuser',
        role: 'user',
      });

      // Cookies should be set
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const cookieStr = cookies.join(';');
      expect(cookieStr).toContain('accessToken=access-token-abc');
      expect(cookieStr).toContain('refreshToken=refresh-token-xyz');

      // Verify prisma calls
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { OR: [{ email: 'new@test.com' }, { username: 'newuser' }] },
      });
      expect(bcrypt.hash).toHaveBeenCalledWith('SecurePass123!', 10);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          email: 'new@test.com',
          username: 'newuser',
          passwordHash: 'hashed-pw',
          fullName: 'New User',
        },
      });
    });

    it('should return 400 when email or username already exists', async () => {
      prisma.user.findFirst.mockResolvedValue(mockUser());

      const res = await request(app)
        .post('/api/auth/register')
        .send(registerPayload)
        .expect(400);

      expect(res.body.error).toContain('zaten mevcut');
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should return 500 on unexpected errors', async () => {
      prisma.user.findFirst.mockRejectedValue(new Error('DB down'));

      const res = await request(app)
        .post('/api/auth/register')
        .send(registerPayload)
        .expect(500);

      expect(res.body.error).toBe('DB down');
    });
  });

  // =========================================================================
  // 2. LOGIN
  // =========================================================================
  describe('POST /api/auth/login', () => {
    const loginPayload = { email: 'test@test.com', password: 'correct-password' };

    it('should login successfully without 2FA and return user + cookies', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue(user);
      TokenService.generateAccessToken.mockReturnValue('access-tok');
      TokenService.createRefreshToken.mockResolvedValue('refresh-tok');

      const res = await request(app)
        .post('/api/auth/login')
        .send(loginPayload)
        .expect(200);

      expect(res.body.user).toEqual({
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        role: 'user',
      });

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const cookieStr = cookies.join(';');
      expect(cookieStr).toContain('accessToken=access-tok');
      expect(cookieStr).toContain('refreshToken=refresh-tok');

      // lastLogin should be updated
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1 },
          data: { lastLogin: expect.any(Date) },
        })
      );
    });

    it('should return requires2FA when twoFactorEnabled is true', async () => {
      const user = mockUser({ twoFactorEnabled: true });
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue(user);
      OtpService.countRecentOtps.mockResolvedValue(0);
      OtpService.generateOtp.mockResolvedValue('123456');
      emailService.sendOtpEmail.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/auth/login')
        .send(loginPayload)
        .expect(200);

      expect(res.body.requires2FA).toBe(true);
      expect(res.body.tempToken).toBeDefined();
      expect(res.body.maskedEmail).toBeDefined();
      // maskedEmail format: first char + *** + last char @ domain
      expect(res.body.maskedEmail).toMatch(/^t\*\*\*t@test\.com$/);

      // Verify OTP was generated and emailed
      expect(OtpService.generateOtp).toHaveBeenCalledWith(1);
      expect(emailService.sendOtpEmail).toHaveBeenCalledWith(
        'test@test.com',
        'Test User',
        '123456'
      );

      // Verify the tempToken decodes correctly
      const decoded = jwt.verify(res.body.tempToken, JWT_SECRET);
      expect(decoded.userId).toBe(1);
      expect(decoded.purpose).toBe('2fa');
    });

    it('should return 429 when OTP rate limit is exceeded during 2FA login', async () => {
      const user = mockUser({ twoFactorEnabled: true });
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue(user);
      OtpService.countRecentOtps.mockResolvedValue(5); // At limit

      const res = await request(app)
        .post('/api/auth/login')
        .send(loginPayload)
        .expect(429);

      expect(res.body.error).toContain('fazla');
      expect(OtpService.generateOtp).not.toHaveBeenCalled();
    });

    it('should return 401 when user is not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/auth/login')
        .send(loginPayload)
        .expect(401);

      expect(res.body.error).toContain('email');
    });

    it('should return 401 when password is wrong', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser());
      bcrypt.compare.mockResolvedValue(false);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@test.com', password: 'wrong' })
        .expect(401);

      expect(res.body.error).toContain('email');
    });

    it('should return 403 when user account is deactivated', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser({ isActive: false }));
      bcrypt.compare.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/auth/login')
        .send(loginPayload)
        .expect(403);

      expect(res.body.error).toContain('deaktif');
    });

    it('should return 500 on unexpected errors', async () => {
      prisma.user.findUnique.mockRejectedValue(new Error('Connection lost'));

      const res = await request(app)
        .post('/api/auth/login')
        .send(loginPayload)
        .expect(500);

      expect(res.body.error).toBe('Connection lost');
    });
  });

  // =========================================================================
  // 3. VERIFY OTP
  // =========================================================================
  describe('POST /api/auth/verify-otp', () => {
    function createTempToken(userId = 1) {
      return jwt.sign({ userId, purpose: '2fa' }, JWT_SECRET, { expiresIn: '5m' });
    }

    it('should verify OTP and return user + cookies on success', async () => {
      const tempToken = createTempToken(1);
      const user = mockUser();
      OtpService.verifyOtp.mockResolvedValue({ valid: true });
      prisma.user.findUnique.mockResolvedValue(user);
      TokenService.generateAccessToken.mockReturnValue('new-access');
      TokenService.createRefreshToken.mockResolvedValue('new-refresh');

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ tempToken, code: '123456' })
        .expect(200);

      expect(res.body.user).toEqual({
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        role: 'user',
      });

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const cookieStr = cookies.join(';');
      expect(cookieStr).toContain('accessToken=new-access');
      expect(cookieStr).toContain('refreshToken=new-refresh');

      expect(OtpService.verifyOtp).toHaveBeenCalledWith(1, '123456');
    });

    it('should return 400 when tempToken or code is missing', async () => {
      const res1 = await request(app)
        .post('/api/auth/verify-otp')
        .send({ code: '123456' })
        .expect(400);
      expect(res1.body.error).toContain('Token');

      const res2 = await request(app)
        .post('/api/auth/verify-otp')
        .send({ tempToken: 'some-token' })
        .expect(400);
      expect(res2.body.error).toContain('Token');

      const res3 = await request(app)
        .post('/api/auth/verify-otp')
        .send({})
        .expect(400);
      expect(res3.body.error).toContain('Token');
    });

    it('should return 401 when tempToken is expired', async () => {
      const expired = jwt.sign(
        { userId: 1, purpose: '2fa' },
        JWT_SECRET,
        { expiresIn: '-1s' }
      );

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ tempToken: expired, code: '123456' })
        .expect(401);

      expect(res.body.error).toContain('doldu');
    });

    it('should return 401 when tempToken purpose is not 2fa', async () => {
      const wrongPurpose = jwt.sign(
        { userId: 1, purpose: 'password-reset' },
        JWT_SECRET,
        { expiresIn: '5m' }
      );

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ tempToken: wrongPurpose, code: '123456' })
        .expect(401);

      expect(res.body.error).toContain('token');
    });

    it('should return 400 when OTP code is invalid', async () => {
      const tempToken = createTempToken(1);
      OtpService.verifyOtp.mockResolvedValue({
        valid: false,
        error: 'Gecersiz kod. 4 deneme hakkiniz kaldi.',
      });

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ tempToken, code: '000000' })
        .expect(400);

      expect(res.body.error).toContain('Gecersiz');
    });

    it('should return 404 when user is not found after OTP verification', async () => {
      const tempToken = createTempToken(999);
      OtpService.verifyOtp.mockResolvedValue({ valid: true });
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/auth/verify-otp')
        .send({ tempToken, code: '123456' })
        .expect(404);

      expect(res.body.error).toContain('bulunamad');
    });
  });

  // =========================================================================
  // 4. RESEND OTP
  // =========================================================================
  describe('POST /api/auth/resend-otp', () => {
    function createTempToken(userId = 1) {
      return jwt.sign({ userId, purpose: '2fa' }, JWT_SECRET, { expiresIn: '5m' });
    }

    it('should resend OTP successfully', async () => {
      const tempToken = createTempToken(1);
      const user = mockUser();
      OtpService.countRecentOtps.mockResolvedValue(1);
      prisma.user.findUnique.mockResolvedValue(user);
      OtpService.generateOtp.mockResolvedValue('654321');
      emailService.sendOtpEmail.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/auth/resend-otp')
        .send({ tempToken })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.maskedEmail).toBeDefined();
      expect(OtpService.generateOtp).toHaveBeenCalledWith(1);
      expect(emailService.sendOtpEmail).toHaveBeenCalledWith(
        'test@test.com',
        'Test User',
        '654321'
      );
    });

    it('should return 400 when tempToken is missing', async () => {
      const res = await request(app)
        .post('/api/auth/resend-otp')
        .send({})
        .expect(400);

      expect(res.body.error).toContain('Token');
    });

    it('should return 401 when tempToken is expired', async () => {
      const expired = jwt.sign(
        { userId: 1, purpose: '2fa' },
        JWT_SECRET,
        { expiresIn: '-1s' }
      );

      const res = await request(app)
        .post('/api/auth/resend-otp')
        .send({ tempToken: expired })
        .expect(401);

      expect(res.body.error).toContain('doldu');
    });

    it('should return 401 when tempToken purpose is wrong', async () => {
      const bad = jwt.sign({ userId: 1, purpose: 'other' }, JWT_SECRET, { expiresIn: '5m' });

      const res = await request(app)
        .post('/api/auth/resend-otp')
        .send({ tempToken: bad })
        .expect(401);

      expect(res.body.error).toContain('token');
    });

    it('should return 429 when rate limited', async () => {
      const tempToken = createTempToken(1);
      OtpService.countRecentOtps.mockResolvedValue(5);

      const res = await request(app)
        .post('/api/auth/resend-otp')
        .send({ tempToken })
        .expect(429);

      expect(res.body.error).toContain('fazla');
      expect(OtpService.generateOtp).not.toHaveBeenCalled();
    });

    it('should return 404 when user not found', async () => {
      const tempToken = createTempToken(999);
      OtpService.countRecentOtps.mockResolvedValue(0);
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/auth/resend-otp')
        .send({ tempToken })
        .expect(404);

      expect(res.body.error).toContain('bulunamad');
    });

    it('should use username as fallback when fullName is null', async () => {
      const tempToken = createTempToken(1);
      const user = mockUser({ fullName: null });
      OtpService.countRecentOtps.mockResolvedValue(0);
      prisma.user.findUnique.mockResolvedValue(user);
      OtpService.generateOtp.mockResolvedValue('111111');
      emailService.sendOtpEmail.mockResolvedValue(true);

      await request(app)
        .post('/api/auth/resend-otp')
        .send({ tempToken })
        .expect(200);

      expect(emailService.sendOtpEmail).toHaveBeenCalledWith(
        'test@test.com',
        'testuser', // falls back to username
        '111111'
      );
    });
  });

  // =========================================================================
  // 5. REFRESH TOKEN
  // =========================================================================
  describe('POST /api/auth/refresh', () => {
    it('should issue a new access token when a valid refresh token cookie is present', async () => {
      const user = mockUser();
      TokenService.validateRefreshToken.mockResolvedValue(user);
      TokenService.generateAccessToken.mockReturnValue('new-access-token');

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=valid-refresh-token')
        .expect(200);

      expect(res.body.user).toEqual({
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        role: 'user',
      });

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      expect(cookies.join(';')).toContain('accessToken=new-access-token');

      expect(TokenService.validateRefreshToken).toHaveBeenCalledWith('valid-refresh-token');
      expect(TokenService.generateAccessToken).toHaveBeenCalledWith(user);
    });

    it('should return 401 when no refresh token cookie is present', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .expect(401);

      expect(res.body.error).toContain('Refresh token');
    });

    it('should return 401 when refresh token is invalid or expired', async () => {
      TokenService.validateRefreshToken.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=invalid-token')
        .expect(401);

      expect(res.body.error).toContain('token');
    });

    it('should return 500 on unexpected errors', async () => {
      TokenService.validateRefreshToken.mockRejectedValue(new Error('Redis timeout'));

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=some-token')
        .expect(500);

      expect(res.body.error).toBe('Redis timeout');
    });
  });

  // =========================================================================
  // 6. LOGOUT
  // =========================================================================
  describe('POST /api/auth/logout', () => {
    it('should revoke token and clear cookies', async () => {
      const token = createAccessToken();
      TokenService.revokeToken.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', `accessToken=${token}; refreshToken=rt-123`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(TokenService.revokeToken).toHaveBeenCalledWith('rt-123');

      // Cookies should be cleared
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const cookieStr = cookies.join(';');
      // Cleared cookies have empty value or past expiry
      expect(cookieStr).toContain('accessToken=;');
      expect(cookieStr).toContain('refreshToken=;');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should succeed even without refresh token cookie (just clears cookies)', async () => {
      const token = createAccessToken();

      const res = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(TokenService.revokeToken).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 7. LOGOUT ALL
  // =========================================================================
  describe('POST /api/auth/logout-all', () => {
    it('should revoke all tokens for user and clear cookies', async () => {
      const token = createAccessToken({ id: 5 });
      TokenService.revokeAllUserTokens.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/auth/logout-all')
        .set('Cookie', `accessToken=${token}; refreshToken=rt-abc`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(TokenService.revokeAllUserTokens).toHaveBeenCalledWith(5);

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const cookieStr = cookies.join(';');
      expect(cookieStr).toContain('accessToken=;');
      expect(cookieStr).toContain('refreshToken=;');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/auth/logout-all')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 8. SESSIONS
  // =========================================================================
  describe('GET /api/auth/sessions', () => {
    it('should return list of active sessions for the user', async () => {
      const token = createAccessToken({ id: 3 });
      const sessions = [
        { id: 1, deviceInfo: 'Chrome', ipAddress: '127.0.0.1', createdAt: new Date() },
        { id: 2, deviceInfo: 'Firefox', ipAddress: '10.0.0.1', createdAt: new Date() },
      ];
      TokenService.getUserSessions.mockResolvedValue(sessions);

      const res = await request(app)
        .get('/api/auth/sessions')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body[0].deviceInfo).toBe('Chrome');
      expect(TokenService.getUserSessions).toHaveBeenCalledWith(3);
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .get('/api/auth/sessions')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return empty array when no sessions exist', async () => {
      const token = createAccessToken();
      TokenService.getUserSessions.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/auth/sessions')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body).toEqual([]);
    });
  });

  // =========================================================================
  // 9. REVOKE SESSION
  // =========================================================================
  describe('DELETE /api/auth/sessions/:id', () => {
    it('should revoke a specific session', async () => {
      const token = createAccessToken({ id: 2 });
      TokenService.revokeSession.mockResolvedValue(undefined);

      const res = await request(app)
        .delete('/api/auth/sessions/7')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(TokenService.revokeSession).toHaveBeenCalledWith(2, 7);
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .delete('/api/auth/sessions/1')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 when session does not exist', async () => {
      const token = createAccessToken({ id: 2 });
      TokenService.revokeSession.mockRejectedValue(new Error('Session not found'));

      const res = await request(app)
        .delete('/api/auth/sessions/999')
        .set('Cookie', `accessToken=${token}`)
        .expect(500);

      expect(res.body.error).toBe('Session not found');
    });

    it('should parse the session id param as integer', async () => {
      const token = createAccessToken({ id: 1 });
      TokenService.revokeSession.mockResolvedValue(undefined);

      await request(app)
        .delete('/api/auth/sessions/42')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(TokenService.revokeSession).toHaveBeenCalledWith(1, 42);
    });
  });

  // =========================================================================
  // 10. GET CURRENT USER (/me)
  // =========================================================================
  describe('GET /api/auth/me', () => {
    it('should return the authenticated user profile', async () => {
      const token = createAccessToken({ id: 7 });
      const user = {
        id: 7,
        email: 'me@test.com',
        username: 'meuser',
        fullName: 'Me User',
        role: 'admin',
        createdAt: new Date('2024-06-15'),
        twoFactorEnabled: true,
      };
      prisma.user.findUnique.mockResolvedValue(user);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.id).toBe(7);
      expect(res.body.email).toBe('me@test.com');
      expect(res.body.username).toBe('meuser');
      expect(res.body.fullName).toBe('Me User');
      expect(res.body.role).toBe('admin');
      expect(res.body.twoFactorEnabled).toBe(true);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 7 },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          role: true,
          createdAt: true,
          twoFactorEnabled: true,
        },
      });
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 404 when user does not exist in DB', async () => {
      const token = createAccessToken({ id: 999 });
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `accessToken=${token}`)
        .expect(404);

      expect(res.body.error).toContain('bulunamadi');
    });

    it('should handle userId from different JWT claim shapes', async () => {
      // The route checks req.user?.id || req.user?.userId
      const tokenWithUserId = jwt.sign(
        { userId: 11, email: 'alt@test.com', role: 'user' },
        JWT_SECRET,
        { expiresIn: '1h' }
      );
      const user = {
        id: 11,
        email: 'alt@test.com',
        username: 'altuser',
        fullName: null,
        role: 'user',
        createdAt: new Date(),
        twoFactorEnabled: false,
      };
      prisma.user.findUnique.mockResolvedValue(user);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `accessToken=${tokenWithUserId}`)
        .expect(200);

      expect(res.body.id).toBe(11);
    });
  });

  // =========================================================================
  // 11. UPDATE PROFILE
  // =========================================================================
  describe('PUT /api/auth/profile', () => {
    it('should update the fullName and return updated user', async () => {
      const token = createAccessToken({ id: 1 });
      const updated = {
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        fullName: 'Updated Name',
        role: 'user',
      };
      prisma.user.update.mockResolvedValue(updated);

      const res = await request(app)
        .put('/api/auth/profile')
        .set('Cookie', `accessToken=${token}`)
        .send({ fullName: 'Updated Name' })
        .expect(200);

      expect(res.body.fullName).toBe('Updated Name');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { fullName: 'Updated Name' },
        select: { id: true, email: true, username: true, fullName: true, role: true },
      });
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .put('/api/auth/profile')
        .send({ fullName: 'Nope' })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should handle empty fullName (set to undefined)', async () => {
      const token = createAccessToken({ id: 1 });
      const updated = {
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        fullName: null,
        role: 'user',
      };
      prisma.user.update.mockResolvedValue(updated);

      const res = await request(app)
        .put('/api/auth/profile')
        .set('Cookie', `accessToken=${token}`)
        .send({})
        .expect(200);

      expect(res.body.fullName).toBeNull();
    });
  });

  // =========================================================================
  // 12. CHANGE PASSWORD
  // =========================================================================
  describe('PUT /api/auth/password', () => {
    it('should change password when current password is correct', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      bcrypt.hash.mockResolvedValue('new-hashed-pw');
      prisma.user.update.mockResolvedValue(user);

      const res = await request(app)
        .put('/api/auth/password')
        .set('Cookie', `accessToken=${token}`)
        .send({ currentPassword: 'old-pass', newPassword: 'NewPass123!' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(bcrypt.compare).toHaveBeenCalledWith('old-pass', 'hashed-password');
      expect(bcrypt.hash).toHaveBeenCalledWith('NewPass123!', 10);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { passwordHash: 'new-hashed-pw' },
      });
    });

    it('should return 400 when current password is wrong', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockResolvedValue(mockUser());
      bcrypt.compare.mockResolvedValue(false);

      const res = await request(app)
        .put('/api/auth/password')
        .set('Cookie', `accessToken=${token}`)
        .send({ currentPassword: 'wrong', newPassword: 'NewPass123!' })
        .expect(400);

      expect(res.body.error).toContain('yanl');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .put('/api/auth/password')
        .send({ currentPassword: 'a', newPassword: 'b' })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on unexpected errors', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockRejectedValue(new Error('DB read error'));

      const res = await request(app)
        .put('/api/auth/password')
        .set('Cookie', `accessToken=${token}`)
        .send({ currentPassword: 'a', newPassword: 'b' })
        .expect(500);

      expect(res.body.error).toBe('DB read error');
    });
  });

  // =========================================================================
  // 13. AUTH MIDDLEWARE INTEGRATION
  // =========================================================================
  describe('Auth middleware integration', () => {
    it('should accept token via Authorization header (Bearer)', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'test@test.com',
        username: 'testuser',
        fullName: 'Test',
        role: 'user',
        createdAt: new Date(),
        twoFactorEnabled: false,
      });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.id).toBe(1);
    });

    it('should reject expired access tokens', async () => {
      const expired = jwt.sign(
        { id: 1, email: 'a@b.com', role: 'user' },
        JWT_SECRET,
        { expiresIn: '-1h' }
      );

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `accessToken=${expired}`)
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should reject tokens signed with wrong secret', async () => {
      const badToken = jwt.sign(
        { id: 1, email: 'a@b.com', role: 'user' },
        'wrong-secret',
        { expiresIn: '1h' }
      );

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', `accessToken=${badToken}`)
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 14. EDGE CASES & CROSS-CUTTING
  // =========================================================================
  describe('Edge cases', () => {
    it('register: cookies are httpOnly and sameSite strict', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      bcrypt.hash.mockResolvedValue('h');
      prisma.user.create.mockResolvedValue(mockUser());
      TokenService.generateAccessToken.mockReturnValue('at');
      TokenService.createRefreshToken.mockResolvedValue('rt');

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'e@e.com', username: 'u', password: 'p', fullName: 'F' })
        .expect(200);

      const cookies = res.headers['set-cookie'];
      const cookieStr = cookies.join(';');
      expect(cookieStr.toLowerCase()).toContain('httponly');
      expect(cookieStr.toLowerCase()).toContain('samesite=strict');
    });

    it('login: should pass deviceInfo, ip, user-agent to createRefreshToken', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue(user);
      TokenService.generateAccessToken.mockReturnValue('at');
      TokenService.createRefreshToken.mockResolvedValue('rt');

      await request(app)
        .post('/api/auth/login')
        .set('User-Agent', 'TestAgent/1.0')
        .send({
          email: 'test@test.com',
          password: 'p',
          deviceInfo: 'Chrome on Mac',
        })
        .expect(200);

      expect(TokenService.createRefreshToken).toHaveBeenCalledWith(
        1,
        'Chrome on Mac',
        expect.any(String), // ip
        'TestAgent/1.0'
      );
    });

    it('login: uses username as fallback for sendOtpEmail when fullName is null', async () => {
      const user = mockUser({ twoFactorEnabled: true, fullName: null });
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue(user);
      OtpService.countRecentOtps.mockResolvedValue(0);
      OtpService.generateOtp.mockResolvedValue('999999');
      emailService.sendOtpEmail.mockResolvedValue(true);

      await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@test.com', password: 'p' })
        .expect(200);

      expect(emailService.sendOtpEmail).toHaveBeenCalledWith(
        'test@test.com',
        'testuser', // fallback to username
        '999999'
      );
    });

    it('refresh: does NOT issue a new refreshToken (only accessToken)', async () => {
      const user = mockUser();
      TokenService.validateRefreshToken.mockResolvedValue(user);
      TokenService.generateAccessToken.mockReturnValue('fresh-access');

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=old-rt')
        .expect(200);

      // Only accessToken cookie should be set, not a new refreshToken
      const cookies = res.headers['set-cookie'];
      const cookieStr = cookies.join(';');
      expect(cookieStr).toContain('accessToken=fresh-access');
      // createRefreshToken should NOT have been called
      expect(TokenService.createRefreshToken).not.toHaveBeenCalled();
    });

    it('maskEmail should mask correctly for various email formats', async () => {
      // Test with single-char name: "a@test.com" -> "a***@test.com"
      const user = mockUser({
        twoFactorEnabled: true,
        email: 'a@domain.com',
      });
      prisma.user.findUnique.mockResolvedValue(user);
      bcrypt.compare.mockResolvedValue(true);
      prisma.user.update.mockResolvedValue(user);
      OtpService.countRecentOtps.mockResolvedValue(0);
      OtpService.generateOtp.mockResolvedValue('000000');
      emailService.sendOtpEmail.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'a@domain.com', password: 'p' })
        .expect(200);

      expect(res.body.maskedEmail).toBe('a***@domain.com');
    });
  });
});
