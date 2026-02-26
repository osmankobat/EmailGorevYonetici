import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import prisma from '../lib/prisma.js';

class OtpService {
  generateCode() {
    return crypto.randomInt(100000, 999999).toString();
  }

  async generateOtp(userId) {
    // Invalidate previous unused OTPs
    await prisma.otpCode.updateMany({
      where: { userId, used: false },
      data: { used: true }
    });

    const plainCode = this.generateCode();
    const hashedCode = await bcrypt.hash(plainCode, 10);

    await prisma.otpCode.create({
      data: {
        userId,
        code: hashedCode,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000) // 5 minutes
      }
    });

    return plainCode;
  }

  async verifyOtp(userId, plainCode) {
    const otpRecord = await prisma.otpCode.findFirst({
      where: {
        userId,
        used: false,
        expiresAt: { gt: new Date() }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (!otpRecord) {
      return { valid: false, error: 'Dogrulama kodu bulunamadi veya suresi dolmus' };
    }

    if (otpRecord.attempts >= 5) {
      await prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { used: true }
      });
      return { valid: false, error: 'Cok fazla basarisiz deneme. Yeni kod isteyin.' };
    }

    const isValid = await bcrypt.compare(plainCode, otpRecord.code);

    if (!isValid) {
      await prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { attempts: otpRecord.attempts + 1 }
      });
      return { valid: false, error: `Gecersiz kod. ${4 - otpRecord.attempts} deneme hakkiniz kaldi.` };
    }

    await prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: { used: true }
    });

    return { valid: true };
  }

  async cleanupExpiredOtps() {
    const deleted = await prisma.otpCode.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date() } },
          { used: true }
        ]
      }
    });
    if (deleted.count > 0) {
      console.log(`Cleaned up ${deleted.count} expired/used OTP codes`);
    }
  }

  async countRecentOtps(userId, windowMs = 15 * 60 * 1000) {
    const since = new Date(Date.now() - windowMs);
    return prisma.otpCode.count({
      where: {
        userId,
        createdAt: { gte: since }
      }
    });
  }
}

export default new OtpService();
