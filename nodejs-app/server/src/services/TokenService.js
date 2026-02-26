import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import prisma from '../lib/prisma.js';

class TokenService {
  generateAccessToken(user, rememberMe = false) {
    return jwt.sign(
      { id: user.id, email: user.email, role: user.role, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: rememberMe ? '7d' : '15m' }
    );
  }

  generateRefreshToken() {
    return crypto.randomBytes(64).toString('hex');
  }

  async createRefreshToken(userId, deviceInfo, ipAddress, userAgent) {
    const token = this.generateRefreshToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await prisma.refreshToken.create({
      data: { userId, token, deviceInfo, ipAddress, userAgent, expiresAt }
    });

    return token;
  }

  async validateRefreshToken(token) {
    const refreshToken = await prisma.refreshToken.findUnique({
      where: { token },
      include: { user: true }
    });

    if (!refreshToken || refreshToken.isRevoked || refreshToken.expiresAt < new Date()) {
      return null;
    }

    return refreshToken.user;
  }

  async revokeToken(token) {
    await prisma.refreshToken.updateMany({
      where: { token },
      data: { isRevoked: true }
    });
  }

  async revokeAllUserTokens(userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true }
    });
  }

  async getUserSessions(userId) {
    return prisma.refreshToken.findMany({
      where: { userId, isRevoked: false, expiresAt: { gt: new Date() } },
      select: { id: true, deviceInfo: true, ipAddress: true, createdAt: true },
      orderBy: { createdAt: 'desc' }
    });
  }

  async revokeSession(userId, sessionId) {
    const session = await prisma.refreshToken.findFirst({
      where: { id: sessionId, userId }
    });

    if (!session) throw new Error('Session not found');

    await prisma.refreshToken.update({
      where: { id: sessionId },
      data: { isRevoked: true }
    });
  }

  // Cleanup expired tokens (run periodically)
  async cleanupExpiredTokens() {
    await prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } }
    });
  }
}

export default new TokenService();
