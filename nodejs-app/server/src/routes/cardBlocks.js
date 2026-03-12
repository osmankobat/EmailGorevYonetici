import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { logAction } from './actionHistory.js';

const router = Router();

// Helper: get card's boardId and check access
async function checkCardAccess(cardId, userId, requireWrite = false) {
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: { boardId: true }
  });
  if (!card) return { card: null, role: null };
  const role = await boardService.canAccess(card.boardId, userId);
  if (!role) return { card, role: null };
  if (requireWrite && role === 'viewer') return { card, role: null };
  return { card, role };
}

// GET /cards/:cardId/blocks
router.get('/:cardId/blocks', authenticate, async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const { card, role } = await checkCardAccess(cardId, req.user.id);
    if (!card) return res.status(404).json({ error: 'Kart bulunamadı' });
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const blocks = await prisma.cardContentBlock.findMany({
      where: { cardId },
      orderBy: { orderIndex: 'asc' }
    });
    res.json(blocks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /cards/:cardId/blocks
router.post('/:cardId/blocks', authenticate, async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const { card, role } = await checkCardAccess(cardId, req.user.id, true);
    if (!card) return res.status(404).json({ error: 'Kart bulunamadı' });
    if (!role) return res.status(403).json({ error: 'Yetkiniz yok' });

    const { type, content } = req.body;
    if (!type) return res.status(400).json({ error: 'Blok türü gereklidir' });

    const validTypes = ['text', 'image', 'divider', 'checkbox'];
    if (!validTypes.includes(type)) return res.status(400).json({ error: 'Geçersiz blok türü' });

    const maxOrder = await prisma.cardContentBlock.aggregate({
      where: { cardId },
      _max: { orderIndex: true }
    });

    const block = await prisma.cardContentBlock.create({
      data: {
        cardId,
        type,
        content: content || null,
        orderIndex: (maxOrder._max.orderIndex || 0) + 1
      }
    });

    logAction(card.boardId, req.user.id, 'create', 'block', block.id, null, { type, cardId });

    res.status(201).json(block);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /cards/:cardId/blocks/:id
router.put('/:cardId/blocks/:id', authenticate, async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const { card, role } = await checkCardAccess(cardId, req.user.id, true);
    if (!card) return res.status(404).json({ error: 'Kart bulunamadı' });
    if (!role) return res.status(403).json({ error: 'Yetkiniz yok' });

    const { type, content } = req.body;
    const oldBlock = await prisma.cardContentBlock.findUnique({ where: { id: Number(req.params.id) } });
    const block = await prisma.cardContentBlock.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(type !== undefined && { type }),
        ...(content !== undefined && { content })
      }
    });

    logAction(card.boardId, req.user.id, 'update', 'block', block.id, oldBlock, block);

    res.json(block);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Blok bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /cards/:cardId/blocks/:id
router.delete('/:cardId/blocks/:id', authenticate, async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const { card, role } = await checkCardAccess(cardId, req.user.id, true);
    if (!card) return res.status(404).json({ error: 'Kart bulunamadı' });
    if (!role) return res.status(403).json({ error: 'Yetkiniz yok' });

    const oldBlock = await prisma.cardContentBlock.findUnique({ where: { id: Number(req.params.id) } });
    await prisma.cardContentBlock.delete({ where: { id: Number(req.params.id) } });

    logAction(card.boardId, req.user.id, 'delete', 'block', Number(req.params.id), oldBlock, null);

    res.json({ message: 'Blok silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Blok bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// PUT /cards/:cardId/blocks/reorder
router.put('/:cardId/blocks/reorder', authenticate, async (req, res) => {
  try {
    const cardId = Number(req.params.cardId);
    const { card, role } = await checkCardAccess(cardId, req.user.id, true);
    if (!card) return res.status(404).json({ error: 'Kart bulunamadı' });
    if (!role) return res.status(403).json({ error: 'Yetkiniz yok' });

    const { blockIds } = req.body;
    if (!Array.isArray(blockIds)) return res.status(400).json({ error: 'blockIds dizisi gereklidir' });

    await prisma.$transaction(
      blockIds.map((id, index) =>
        prisma.cardContentBlock.update({
          where: { id: Number(id) },
          data: { orderIndex: index }
        })
      )
    );
    res.json({ message: 'Sıralama güncellendi' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
