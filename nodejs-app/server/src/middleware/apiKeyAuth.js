import crypto from 'crypto';
import prisma from '../lib/prisma.js';

export const apiKeyAuth = async (req, res, next) => {
  try {
    let rawKey = null;

    // 1. x-api-key header
    if (req.headers['x-api-key']) {
      rawKey = req.headers['x-api-key'];
    }
    // 2. Authorization: Bearer etm_...
    else if (req.headers.authorization?.startsWith('Bearer etm_')) {
      rawKey = req.headers.authorization.split(' ')[1];
    }

    if (!rawKey || !rawKey.startsWith('etm_')) {
      return res.status(401).json({ error: 'API key gerekli. x-api-key header veya Authorization: Bearer etm_... kullanin.' });
    }

    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const apiKey = await prisma.apiKey.findUnique({
      where: { keyHash },
      include: {
        user: {
          select: { id: true, email: true, username: true, role: true, fullName: true, isActive: true }
        }
      }
    });

    if (!apiKey) {
      return res.status(401).json({ error: 'Gecersiz API key' });
    }

    if (apiKey.isRevoked) {
      return res.status(401).json({ error: 'Bu API key iptal edilmis' });
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Bu API key suresi dolmus' });
    }

    if (!apiKey.user.isActive) {
      return res.status(403).json({ error: 'Kullanici hesabi deaktif' });
    }

    // Set req.user with same shape as JWT middleware
    req.user = {
      id: apiKey.user.id,
      email: apiKey.user.email,
      username: apiKey.user.username,
      role: apiKey.user.role,
      fullName: apiKey.user.fullName
    };

    req.apiKey = {
      id: apiKey.id,
      name: apiKey.name,
      permissions: apiKey.permissions
    };

    // Update lastUsedAt fire-and-forget
    prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() }
    }).catch(() => {});

    next();
  } catch (error) {
    return res.status(500).json({ error: 'API key dogrulama hatasi' });
  }
};

export const requireWriteAccess = (req, res, next) => {
  if (req.apiKey && req.apiKey.permissions === 'read_only') {
    return res.status(403).json({ error: 'Bu API key salt okunur erisime sahip. Yazma islemi icin read_write yetkili bir key kullanin.' });
  }
  next();
};
