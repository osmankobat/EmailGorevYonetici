import { Router } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createUserSchema, updateUserSchema, adminResetPasswordSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Middleware: Admin only
const adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Bu işlem için admin yetkisi gerekli' });
  }
  next();
};

// Get all users (admin only)
router.get('/', authenticate, adminOnly, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        twoFactorEnabled: true,
        createdAt: true,
        lastLogin: true,
        _count: {
          select: {
            tasks: true,
            assignedTasks: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single user (admin only)
router.get('/:id', authenticate, adminOnly, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: parseInt(req.params.id) },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        twoFactorEnabled: true,
        createdAt: true,
        lastLogin: true,
        _count: {
          select: {
            tasks: true,
            assignedTasks: true,
            comments: true,
            timeEntries: true
          }
        }
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create user (admin only)
router.post('/', authenticate, adminOnly, zodValidate(createUserSchema), async (req, res) => {
  try {
    const { email, username, password, fullName, role } = req.body;

    if (!email || !username || !password) {
      return res.status(400).json({ error: 'Email, kullanıcı adı ve şifre zorunludur' });
    }

    const exists = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] }
    });

    if (exists) {
      return res.status(400).json({ error: 'Email veya kullanıcı adı zaten mevcut' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        username,
        passwordHash,
        fullName,
        role: role || 'user'
      },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true
      }
    });

    res.status(201).json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update user (admin only)
router.put('/:id', authenticate, adminOnly, zodValidate(updateUserSchema), async (req, res) => {
  try {
    const { fullName, role, isActive, twoFactorEnabled } = req.body;
    const userId = parseInt(req.params.id);

    // Prevent admin from deactivating themselves
    if (userId === req.user.id && isActive === false) {
      return res.status(400).json({ error: 'Kendinizi deaktif edemezsiniz' });
    }

    // Prevent changing own role
    if (userId === req.user.id && role && role !== req.user.role) {
      return res.status(400).json({ error: 'Kendi rolünüzü değiştiremezsiniz' });
    }

    const updateData = {};
    if (fullName !== undefined) updateData.fullName = fullName;
    if (role !== undefined) updateData.role = role;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (twoFactorEnabled !== undefined) updateData.twoFactorEnabled = twoFactorEnabled;

    const user = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        twoFactorEnabled: true,
        createdAt: true,
        lastLogin: true
      }
    });

    res.json(user);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Reset user password (admin only)
router.put('/:id/password', authenticate, adminOnly, zodValidate(adminResetPasswordSchema), async (req, res) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Şifre en az 6 karakter olmalıdır' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: parseInt(req.params.id) },
      data: { passwordHash }
    });

    res.json({ success: true, message: 'Şifre başarıyla sıfırlandı' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Delete user (admin only)
router.delete('/:id', authenticate, adminOnly, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);

    // Prevent admin from deleting themselves
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Kendinizi silemezsiniz' });
    }

    await prisma.user.delete({
      where: { id: userId }
    });

    res.json({ success: true, message: 'Kullanıcı silindi' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    }
    res.status(500).json({ error: error.message });
  }
});

export default router;
