import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { authenticate, authorize } from '../middleware/auth.js';
import TokenService from '../services/TokenService.js';
import OtpService from '../services/OtpService.js';
import { emailService } from '../services/EmailService.js';
import { zodValidate } from '../middleware/zodValidation.js';
import {
  registerSchema,
  loginSchema,
  verifyOtpSchema,
  changePasswordSchema,
  updateProfileSchema,
  forgotPasswordSchema,
  resetPasswordSchema
} from '../middleware/zodSchemas.js';

const router = Router();

// Helper: mask email for display
function maskEmail(email) {
  const [name, domain] = email.split('@');
  const masked = name.charAt(0) + '***' + (name.length > 1 ? name.charAt(name.length - 1) : '');
  return `${masked}@${domain}`;
}

// Helper: issue tokens and set cookies
async function issueTokens(res, user, req) {
  const rememberMe = req.body?.rememberMe || false;
  const accessToken = TokenService.generateAccessToken(user, rememberMe);
  const refreshToken = await TokenService.createRefreshToken(
    user.id,
    req.body?.deviceInfo,
    req.ip,
    req.headers['user-agent']
  );

  const accessMaxAge = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 15 * 60 * 1000;
  const refreshMaxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

  res.cookie('accessToken', accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: accessMaxAge
  });

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: refreshMaxAge
  });
}

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, username, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *                 minLength: 8
 *               fullName:
 *                 type: string
 *     responses:
 *       200:
 *         description: User registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Email or username already exists
 *       500:
 *         description: Server error
 */
// Register
router.post('/register', zodValidate(registerSchema), async (req, res) => {
  try {
    const { email, username, password, fullName } = req.body;

    const exists = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] }
    });

    if (exists) {
      return res.status(400).json({ error: 'Email veya kullanıcı adı zaten mevcut' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: { email, username, passwordHash, fullName }
    });

    await issueTokens(res, user, req);

    res.json({ user: { id: user.id, email: user.email, username: user.username, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Login with email and password
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful or 2FA required
 *         content:
 *           application/json:
 *             schema:
 *               oneOf:
 *                 - type: object
 *                   properties:
 *                     user:
 *                       $ref: '#/components/schemas/User'
 *                 - type: object
 *                   properties:
 *                     requires2FA:
 *                       type: boolean
 *                     tempToken:
 *                       type: string
 *                     maskedEmail:
 *                       type: string
 *       401:
 *         description: Invalid email or password
 *       403:
 *         description: Account deactivated
 *       500:
 *         description: Server error
 */
// Login
router.post('/login', zodValidate(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !await bcrypt.compare(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Geçersiz email veya şifre' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Hesabınız deaktif edilmiş' });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() }
    });

    // Check if 2FA is enabled
    if (user.twoFactorEnabled) {
      // Rate limit OTP generation
      const recentCount = await OtpService.countRecentOtps(user.id, 15 * 60 * 1000);
      if (recentCount >= 5) {
        return res.status(429).json({ error: 'Çok fazla doğrulama kodu istendi. 15 dakika sonra tekrar deneyin.' });
      }

      const code = await OtpService.generateOtp(user.id);
      await emailService.sendOtpEmail(user.email, user.fullName || user.username, code);

      // Generate a short-lived temp token for 2FA verification
      const tempToken = jwt.sign(
        { userId: user.id, purpose: '2fa' },
        process.env.JWT_SECRET,
        { expiresIn: '5m' }
      );

      return res.json({
        requires2FA: true,
        tempToken,
        maskedEmail: maskEmail(user.email)
      });
    }

    // No 2FA - issue tokens directly
    await issueTokens(res, user, req);

    res.json({ user: { id: user.id, email: user.email, username: user.username, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/verify-otp:
 *   post:
 *     summary: Verify OTP code for two-factor authentication
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tempToken, code]
 *             properties:
 *               tempToken:
 *                 type: string
 *                 description: Temporary token received from login response
 *               code:
 *                 type: string
 *                 description: OTP code sent to user email
 *     responses:
 *       200:
 *         description: OTP verified, user authenticated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Missing fields or invalid OTP
 *       401:
 *         description: Expired or invalid token
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 */
// Verify OTP (2FA)
router.post('/verify-otp', zodValidate(verifyOtpSchema), async (req, res) => {
  try {
    const { tempToken, code } = req.body;

    if (!tempToken || !code) {
      return res.status(400).json({ error: 'Token ve doğrulama kodu gerekli' });
    }

    let decoded;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Doğrulama süresi doldu. Lütfen tekrar giriş yapın.' });
    }

    if (decoded.purpose !== '2fa') {
      return res.status(401).json({ error: 'Geçersiz token' });
    }

    const result = await OtpService.verifyOtp(decoded.userId, code);

    if (!result.valid) {
      return res.status(400).json({ error: result.error });
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });

    if (!user) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    }

    await issueTokens(res, user, req);

    res.json({ user: { id: user.id, email: user.email, username: user.username, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Resend OTP
router.post('/resend-otp', async (req, res) => {
  try {
    const { tempToken } = req.body;

    if (!tempToken) {
      return res.status(400).json({ error: 'Token gerekli' });
    }

    let decoded;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Doğrulama süresi doldu. Lütfen tekrar giriş yapın.' });
    }

    if (decoded.purpose !== '2fa') {
      return res.status(401).json({ error: 'Geçersiz token' });
    }

    // Rate limit
    const recentCount = await OtpService.countRecentOtps(decoded.userId, 15 * 60 * 1000);
    if (recentCount >= 5) {
      return res.status(429).json({ error: 'Çok fazla doğrulama kodu istendi. 15 dakika sonra tekrar deneyin.' });
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });

    if (!user) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    }

    const code = await OtpService.generateOtp(user.id);
    await emailService.sendOtpEmail(user.email, user.fullName || user.username, code);

    res.json({ success: true, maskedEmail: maskEmail(user.email) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Refresh access token using refresh token cookie
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: New access token issued
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       401:
 *         description: Missing or invalid refresh token
 *       500:
 *         description: Server error
 */
// Refresh token
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.cookies;

    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token gerekli' });
    }

    const user = await TokenService.validateRefreshToken(refreshToken);

    if (!user) {
      return res.status(401).json({ error: 'Geçersiz veya süresi dolmuş token' });
    }

    const accessToken = TokenService.generateAccessToken(user);

    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000
    });

    res.json({ user: { id: user.id, email: user.email, username: user.username, role: user.role } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Logout current session
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Logged out successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *       500:
 *         description: Server error
 */
// Logout
router.post('/logout', authenticate, async (req, res) => {
  try {
    const { refreshToken } = req.cookies;

    if (refreshToken) {
      await TokenService.revokeToken(refreshToken);
    }

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Logout all devices
router.post('/logout-all', authenticate, async (req, res) => {
  try {
    await TokenService.revokeAllUserTokens(req.user.id);

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get active sessions
router.get('/sessions', authenticate, async (req, res) => {
  try {
    const sessions = await TokenService.getUserSessions(req.user.id);
    res.json(sessions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Revoke specific session
router.delete('/sessions/:id', authenticate, async (req, res) => {
  try {
    await TokenService.revokeSession(req.user.id, parseInt(req.params.id));
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Get current authenticated user profile
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Current user data
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       401:
 *         description: Invalid session
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error
 */
// Get current user
router.get('/me', authenticate, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Gecersiz oturum' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, username: true, fullName: true, role: true, createdAt: true, twoFactorEnabled: true }
    });

    if (!user) {
      return res.status(404).json({ error: 'Kullanici bulunamadi' });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/profile:
 *   put:
 *     summary: Update current user profile
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fullName:
 *                 type: string
 *     responses:
 *       200:
 *         description: Profile updated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       500:
 *         description: Server error
 */
// Update profile
router.put('/profile', authenticate, zodValidate(updateProfileSchema), async (req, res) => {
  try {
    const { fullName } = req.body;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { fullName },
      select: { id: true, email: true, username: true, fullName: true, role: true }
    });

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/password:
 *   put:
 *     summary: Change current user password
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       200:
 *         description: Password changed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *       400:
 *         description: Current password is incorrect
 *       500:
 *         description: Server error
 */
// Change password
router.put('/password', authenticate, zodValidate(changePasswordSchema), async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    if (!await bcrypt.compare(currentPassword, user.passwordHash)) {
      return res.status(400).json({ error: 'Mevcut şifre yanlış' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Forgot password - send reset email
router.post('/forgot-password', zodValidate(forgotPasswordSchema), async (req, res) => {
  try {
    const { email } = req.body;

    // Always respond success to avoid user enumeration
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.json({ success: true, message: 'Eğer bu email kayıtlıysa sıfırlama bağlantısı gönderildi.' });
    }

    // Invalidate old tokens
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, used: false },
      data: { used: true }
    });

    const crypto = await import('crypto');
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 saat

    await prisma.passwordResetToken.create({
      data: { userId: user.id, token, expiresAt }
    });

    await emailService.sendPasswordResetEmail(user.email, user.fullName || user.username, token);

    res.json({ success: true, message: 'Eğer bu email kayıtlıysa sıfırlama bağlantısı gönderildi.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Reset password with token
router.post('/reset-password', zodValidate(resetPasswordSchema), async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { token },
      include: { user: true }
    });

    if (!resetToken || resetToken.used || resetToken.expiresAt < new Date()) {
      return res.status(400).json({ error: 'Geçersiz veya süresi dolmuş bağlantı.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: resetToken.userId },
      data: { passwordHash }
    });

    await prisma.passwordResetToken.update({
      where: { id: resetToken.id },
      data: { used: true }
    });

    // Tüm oturumları iptal et
    await TokenService.revokeAllUserTokens(resetToken.userId);

    res.json({ success: true, message: 'Şifreniz başarıyla sıfırlandı.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get AI settings
router.get('/ai-settings', authenticate, authorize('admin'), async (req, res) => {
  try {
    res.json({
      provider: process.env.AI_PROVIDER || 'gemini',
      hasGeminiKey: !!process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes('your-'),
      hasOpenaiKey: !!process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('your-'),
      geminiKeyMasked: process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes('your-')
        ? process.env.GEMINI_API_KEY.substring(0, 10) + '...' + process.env.GEMINI_API_KEY.slice(-4)
        : '',
      openaiKeyMasked: process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('your-')
        ? process.env.OPENAI_API_KEY.substring(0, 7) + '...' + process.env.OPENAI_API_KEY.slice(-4)
        : ''
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update AI settings
router.put('/ai-settings', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { provider, geminiKey, openaiKey } = req.body;

    if (provider) process.env.AI_PROVIDER = provider;
    if (geminiKey) process.env.GEMINI_API_KEY = geminiKey;
    if (openaiKey) process.env.OPENAI_API_KEY = openaiKey;

    // .env dosyasını güncelle
    const fs = await import('fs');
    const path = await import('path');
    const { fileURLToPath } = await import('url');
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const envPath = path.resolve(__dirname, '../../.env');

    let envContent = fs.readFileSync(envPath, 'utf8');

    if (provider) {
      envContent = envContent.replace(/^AI_PROVIDER=.*/m, `AI_PROVIDER=${provider}`);
    }
    if (geminiKey) {
      envContent = envContent.replace(/^GEMINI_API_KEY=.*/m, `GEMINI_API_KEY=${geminiKey}`);
    }
    if (openaiKey) {
      envContent = envContent.replace(/^OPENAI_API_KEY=.*/m, `OPENAI_API_KEY=${openaiKey}`);
    }

    fs.writeFileSync(envPath, envContent);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// List all active users (for task assignment dropdowns - available to all authenticated users)
router.get('/users', authenticate, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true
      },
      orderBy: { fullName: 'asc' }
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── API Key Management ──────────────────────────────────────

// GET /api/auth/api-keys - List user's API keys
router.get('/api-keys', authenticate, async (req, res) => {
  try {
    const keys = await prisma.apiKey.findMany({
      where: { userId: req.user.id },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        permissions: true,
        lastUsedAt: true,
        expiresAt: true,
        isRevoked: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(keys);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/api-keys - Create new API key
router.post('/api-keys', authenticate, async (req, res) => {
  try {
    const { name, permissions = 'read_write', expiresIn } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'API key adi zorunludur' });
    }

    if (!['read_write', 'read_only'].includes(permissions)) {
      return res.status(400).json({ error: 'Gecersiz yetki tipi. read_write veya read_only olmali' });
    }

    // Max 10 active keys per user
    const activeCount = await prisma.apiKey.count({
      where: { userId: req.user.id, isRevoked: false }
    });

    if (activeCount >= 10) {
      return res.status(400).json({ error: 'Maksimum 10 aktif API key olusturabilirsiniz' });
    }

    // Generate key: etm_ + 48 random bytes hex
    const rawKey = 'etm_' + crypto.randomBytes(48).toString('hex');
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const keyPrefix = rawKey.substring(0, 12);

    // Calculate expiry
    let expiresAt = null;
    if (expiresIn === '30d') expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    else if (expiresIn === '90d') expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    else if (expiresIn === '1y') expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    const apiKey = await prisma.apiKey.create({
      data: {
        userId: req.user.id,
        name: name.trim(),
        keyHash,
        keyPrefix,
        permissions,
        expiresAt
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        permissions: true,
        expiresAt: true,
        createdAt: true
      }
    });

    res.status(201).json({
      ...apiKey,
      key: rawKey,
      warning: 'Bu anahtari simdi kaydedin. Tekrar gosterilemez.'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/auth/api-keys/:id - Revoke API key
router.delete('/api-keys/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Gecersiz API key ID' });

    const apiKey = await prisma.apiKey.findFirst({
      where: { id, userId: req.user.id }
    });

    if (!apiKey) {
      return res.status(404).json({ error: 'API key bulunamadi' });
    }

    await prisma.apiKey.update({
      where: { id },
      data: { isRevoked: true }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
