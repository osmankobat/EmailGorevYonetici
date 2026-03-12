import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { logAction } from './actionHistory.js';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure multer for card attachments
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.resolve(__dirname, '../../uploads/cards');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
    cb(null, `${uniqueSuffix}-${file.originalname}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    cb(null, true); // Allow all file types
  }
});

const router = Router();

// GET /boards/:boardId/cards/:cardId/attachments
router.get('/:boardId/cards/:cardId/attachments', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const attachments = await prisma.cardAttachment.findMany({
      where: { cardId: Number(req.params.cardId) },
      orderBy: { uploadedAt: 'desc' }
    });
    res.json(attachments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/cards/:cardId/attachments
router.post('/:boardId/cards/:cardId/attachments', authenticate, upload.single('file'), async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const cardId = Number(req.params.cardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    if (!req.file) return res.status(400).json({ error: 'Dosya gereklidir' });

    const attachment = await prisma.cardAttachment.create({
      data: {
        cardId,
        filename: req.file.originalname,
        filePath: `/uploads/cards/${req.file.filename}`,
        fileSize: req.file.size,
        fileType: req.file.mimetype,
        uploadedById: req.user.id,
        description: req.body.description || null
      }
    });

    logAction(boardId, req.user.id, 'attach', 'card', cardId, null, { filename: attachment.filename });
    res.status(201).json(attachment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:boardId/cards/:cardId/attachments/:attachmentId
router.delete('/:boardId/cards/:cardId/attachments/:attachmentId', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const attachment = await prisma.cardAttachment.findUnique({
      where: { id: Number(req.params.attachmentId) }
    });
    if (!attachment) return res.status(404).json({ error: 'Dosya bulunamadı' });

    // Delete physical file
    const filePath = path.resolve(__dirname, '../..', attachment.filePath.replace(/^\//, ''));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await prisma.cardAttachment.delete({ where: { id: attachment.id } });
    logAction(boardId, req.user.id, 'detach', 'card', Number(req.params.cardId), { filename: attachment.filename }, null);

    res.json({ message: 'Dosya silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Dosya bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

export default router;
