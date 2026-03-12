import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { cardService } from '../services/CardService.js';
import { logAction } from './actionHistory.js';

const router = Router();

// GET /boards/:boardId/cards
router.get('/:boardId/cards', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const { viewId, archived } = req.query;

    if (viewId) {
      const result = await cardService.processCardsForView(boardId, Number(viewId));
      if (!result) return res.status(404).json({ error: 'Pano bulunamadı' });
      return res.json(result);
    }

    const cards = await prisma.card.findMany({
      where: {
        boardId,
        isArchived: archived === 'true'
      },
      include: {
        propertyValues: true,
        createdBy: { select: { id: true, username: true, fullName: true, email: true } },
        contentBlocks: { orderBy: { orderIndex: 'asc' } }
      },
      orderBy: { orderIndex: 'asc' }
    });
    res.json(cards);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/cards
router.post('/:boardId/cards', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { title, icon, properties, groupValue, groupPropertyId } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ error: 'Başlık gereklidir' });

    const maxOrder = await prisma.card.aggregate({
      where: { boardId },
      _max: { orderIndex: true }
    });

    const card = await prisma.$transaction(async (tx) => {
      const newCard = await tx.card.create({
        data: {
          boardId,
          title: title.trim(),
          icon: icon || null,
          orderIndex: (maxOrder._max.orderIndex || 0) + 1,
          createdById: req.user.id
        }
      });

      // Set group property value if provided
      if (groupPropertyId && groupValue) {
        await tx.cardPropertyValue.create({
          data: {
            cardId: newCard.id,
            propertyId: Number(groupPropertyId),
            value: groupValue
          }
        });
      }

      // Set additional properties
      if (properties && typeof properties === 'object') {
        for (const [propId, value] of Object.entries(properties)) {
          if (Number(propId) === Number(groupPropertyId)) continue;
          await tx.cardPropertyValue.upsert({
            where: { cardId_propertyId: { cardId: newCard.id, propertyId: Number(propId) } },
            create: { cardId: newCard.id, propertyId: Number(propId), value: String(value) },
            update: { value: String(value) }
          });
        }
      }

      return tx.card.findUnique({
        where: { id: newCard.id },
        include: {
          propertyValues: true,
          createdBy: { select: { id: true, username: true, fullName: true, email: true } }
        }
      });
    });

    logAction(boardId, req.user.id, 'create', 'card', card.id, null, { title: card.title });
    res.status(201).json(card);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/cards/from-task/:taskId
router.post('/:boardId/cards/from-task/:taskId', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const taskId = Number(req.params.taskId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });

    const existing = await prisma.card.findFirst({ where: { boardId, taskId } });
    if (existing) return res.status(400).json({ error: 'Bu görev zaten bu panoda bir karta bağlı' });

    const maxOrder = await prisma.card.aggregate({
      where: { boardId },
      _max: { orderIndex: true }
    });

    const card = await prisma.card.create({
      data: {
        boardId,
        taskId,
        title: task.title,
        orderIndex: (maxOrder._max.orderIndex || 0) + 1,
        createdById: req.user.id
      },
      include: {
        propertyValues: true,
        task: true,
        createdBy: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });
    logAction(boardId, req.user.id, 'create', 'card', card.id, null, { title: card.title, taskId });
    res.status(201).json(card);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// === STATIC routes MUST come before parameterized /:id routes ===

// PUT /boards/:boardId/cards/reorder — MUST be before /:boardId/cards/:id
router.put('/:boardId/cards/reorder', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { cardOrders } = req.body;
    if (!Array.isArray(cardOrders)) return res.status(400).json({ error: 'cardOrders dizisi gereklidir' });

    await prisma.$transaction(
      cardOrders.map(({ id, orderIndex }) =>
        prisma.card.update({
          where: { id: Number(id) },
          data: { orderIndex: Number(orderIndex) }
        })
      )
    );
    res.json({ message: 'Sıralama güncellendi' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /boards/:boardId/cards/search?q= — Card search within board
router.get('/:boardId/cards/search', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const { q } = req.query;
    if (!q || !q.trim()) return res.json([]);

    const searchTerm = q.trim().toLowerCase();

    const cards = await prisma.card.findMany({
      where: {
        boardId,
        isArchived: false,
        title: { contains: searchTerm }
      },
      include: {
        propertyValues: true,
        createdBy: { select: { id: true, username: true, fullName: true, email: true } }
      },
      orderBy: { orderIndex: 'asc' },
      take: 50
    });
    res.json(cards);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// === PARAMETERIZED routes (with :id / :cardId) ===

// GET /boards/:boardId/cards/:id
router.get('/:boardId/cards/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const card = await prisma.card.findFirst({
      where: { id: Number(req.params.id), boardId },
      include: {
        propertyValues: { include: { property: true } },
        contentBlocks: { orderBy: { orderIndex: 'asc' } },
        task: true,
        createdBy: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });
    if (!card) return res.status(404).json({ error: 'Kart bulunamadı' });
    res.json(card);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/cards/:id
router.put('/:boardId/cards/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { title, icon, coverImage, taskId } = req.body;
    const oldCard = await prisma.card.findUnique({ where: { id: Number(req.params.id) } });
    const card = await prisma.card.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(title !== undefined && { title }),
        ...(icon !== undefined && { icon }),
        ...(coverImage !== undefined && { coverImage }),
        ...(taskId !== undefined && { taskId })
      },
      include: {
        propertyValues: true,
        task: true,
        createdBy: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });
    logAction(boardId, req.user.id, 'update', 'card', card.id, { title: oldCard?.title }, { title: card.title });
    res.json(card);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Kart bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:boardId/cards/:id
router.delete('/:boardId/cards/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const deletedCard = await prisma.card.findUnique({ where: { id: Number(req.params.id) } });
    await prisma.card.delete({ where: { id: Number(req.params.id) } });
    logAction(boardId, req.user.id, 'delete', 'card', Number(req.params.id), { title: deletedCard?.title }, null);
    res.json({ message: 'Kart silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Kart bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/cards/:id/archive
router.put('/:boardId/cards/:id/archive', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { isArchived } = req.body;
    const card = await prisma.card.update({
      where: { id: Number(req.params.id) },
      data: { isArchived: isArchived !== false },
      include: {
        propertyValues: true,
        createdBy: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });
    logAction(boardId, req.user.id, isArchived !== false ? 'archive' : 'unarchive', 'card', card.id, null, { title: card.title });
    res.json(card);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Kart bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/cards/:id/duplicate — Duplicate a card
router.post('/:boardId/cards/:id/duplicate', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const cardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const source = await prisma.card.findFirst({
      where: { id: cardId, boardId },
      include: {
        propertyValues: true,
        contentBlocks: { orderBy: { orderIndex: 'asc' } }
      }
    });
    if (!source) return res.status(404).json({ error: 'Kart bulunamadı' });

    const maxOrder = await prisma.card.aggregate({
      where: { boardId },
      _max: { orderIndex: true }
    });

    const card = await prisma.$transaction(async (tx) => {
      const newCard = await tx.card.create({
        data: {
          boardId,
          title: `${source.title} (Kopya)`,
          icon: source.icon,
          coverImage: source.coverImage,
          orderIndex: (maxOrder._max.orderIndex || 0) + 1,
          createdById: req.user.id
        }
      });

      // Copy property values
      for (const pv of source.propertyValues) {
        await tx.cardPropertyValue.create({
          data: {
            cardId: newCard.id,
            propertyId: pv.propertyId,
            value: pv.value
          }
        });
      }

      // Copy content blocks
      for (const block of source.contentBlocks) {
        await tx.cardContentBlock.create({
          data: {
            cardId: newCard.id,
            type: block.type,
            content: block.content,
            orderIndex: block.orderIndex
          }
        });
      }

      return tx.card.findUnique({
        where: { id: newCard.id },
        include: {
          propertyValues: true,
          createdBy: { select: { id: true, username: true, fullName: true, email: true } }
        }
      });
    });

    logAction(boardId, req.user.id, 'duplicate', 'card', card.id, null, { title: card.title, sourceCardId: cardId });
    res.status(201).json(card);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/cards/:cardId/properties/:propertyId
router.put('/:boardId/cards/:cardId/properties/:propertyId', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const cardId = Number(req.params.cardId);
    const propertyId = Number(req.params.propertyId);
    const { value } = req.body;

    const oldPv = await prisma.cardPropertyValue.findUnique({ where: { cardId_propertyId: { cardId, propertyId } } });
    const pv = await prisma.cardPropertyValue.upsert({
      where: { cardId_propertyId: { cardId, propertyId } },
      create: { cardId, propertyId, value: value !== undefined ? String(value) : null },
      update: { value: value !== undefined ? String(value) : null }
    });
    logAction(boardId, req.user.id, 'update', 'card', cardId, { propertyId, value: oldPv?.value }, { propertyId, value: pv.value });
    res.json(pv);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/cards/:cardId/properties - Bulk set property values
router.put('/:boardId/cards/:cardId/properties', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const cardId = Number(req.params.cardId);
    const { properties } = req.body;
    if (!properties || typeof properties !== 'object') {
      return res.status(400).json({ error: 'properties nesnesi gereklidir' });
    }

    const results = await prisma.$transaction(
      Object.entries(properties).map(([propId, value]) =>
        prisma.cardPropertyValue.upsert({
          where: { cardId_propertyId: { cardId, propertyId: Number(propId) } },
          create: { cardId, propertyId: Number(propId), value: value !== undefined && value !== null ? String(value) : null },
          update: { value: value !== undefined && value !== null ? String(value) : null }
        })
      )
    );
    logAction(boardId, req.user.id, 'update', 'card', cardId, null, { properties });
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
