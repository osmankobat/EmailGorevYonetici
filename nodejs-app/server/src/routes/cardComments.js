import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { logAction } from './actionHistory.js';

const router = Router();

// GET /boards/:boardId/cards/:cardId/comments
router.get('/:boardId/cards/:cardId/comments', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const cardId = Number(req.params.cardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const comments = await prisma.comment.findMany({
      where: { cardId },
      include: {
        user: { select: { id: true, username: true, fullName: true, email: true } }
      },
      orderBy: { createdAt: 'asc' }
    });

    res.json(comments.map(c => ({
      ...c,
      mentions: JSON.parse(c.mentions || '[]')
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/cards/:cardId/comments
router.post('/:boardId/cards/:cardId/comments', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const cardId = Number(req.params.cardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const { content, mentions } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Yorum içeriği gereklidir' });
    }

    const comment = await prisma.comment.create({
      data: {
        cardId,
        userId: req.user.id,
        content: content.trim(),
        mentions: JSON.stringify(mentions || [])
      },
      include: {
        user: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });

    logAction(boardId, req.user.id, 'comment', 'card', cardId, null, { commentId: comment.id });

    res.status(201).json({
      ...comment,
      mentions: JSON.parse(comment.mentions || '[]')
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/cards/:cardId/comments/:commentId
router.put('/:boardId/cards/:cardId/comments/:commentId', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const commentId = Number(req.params.commentId);
    const existing = await prisma.comment.findUnique({ where: { id: commentId } });
    if (!existing) return res.status(404).json({ error: 'Yorum bulunamadı' });
    if (existing.userId !== req.user.id) return res.status(403).json({ error: 'Sadece kendi yorumunuzu düzenleyebilirsiniz' });

    const { content, mentions } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Yorum içeriği gereklidir' });
    }

    const comment = await prisma.comment.update({
      where: { id: commentId },
      data: {
        content: content.trim(),
        mentions: JSON.stringify(mentions || [])
      },
      include: {
        user: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });

    res.json({
      ...comment,
      mentions: JSON.parse(comment.mentions || '[]')
    });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Yorum bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:boardId/cards/:cardId/comments/:commentId
router.delete('/:boardId/cards/:cardId/comments/:commentId', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const commentId = Number(req.params.commentId);
    const existing = await prisma.comment.findUnique({ where: { id: commentId } });
    if (!existing) return res.status(404).json({ error: 'Yorum bulunamadı' });
    if (existing.userId !== req.user.id && role !== 'admin') {
      return res.status(403).json({ error: 'Sadece kendi yorumunuzu silebilirsiniz' });
    }

    await prisma.comment.delete({ where: { id: commentId } });
    logAction(boardId, req.user.id, 'comment_deleted', 'card', Number(req.params.cardId), { commentId }, null);

    res.json({ message: 'Yorum silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Yorum bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

export default router;
