import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { logAction } from './actionHistory.js';

const router = Router();

// GET /boards/:boardId/properties
router.get('/:boardId/properties', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const properties = await prisma.boardProperty.findMany({
      where: { boardId },
      orderBy: { orderIndex: 'asc' }
    });
    res.json(properties);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/properties
router.post('/:boardId/properties', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { name, type, options } = req.body;
    if (!name || !type) return res.status(400).json({ error: 'Ad ve tür gereklidir' });

    const validTypes = ['text', 'number', 'email', 'phone', 'url', 'select', 'multiSelect', 'date', 'dateTime', 'checkbox', 'person', 'createdTime', 'createdBy', 'updatedTime', 'updatedBy'];
    if (!validTypes.includes(type)) return res.status(400).json({ error: 'Geçersiz alan türü' });

    const maxOrder = await prisma.boardProperty.aggregate({
      where: { boardId },
      _max: { orderIndex: true }
    });

    const property = await prisma.boardProperty.create({
      data: {
        boardId,
        name,
        type,
        options: options ? (typeof options === 'string' ? options : JSON.stringify(options)) : null,
        orderIndex: (maxOrder._max.orderIndex || 0) + 1
      }
    });
    logAction(boardId, req.user.id, 'create', 'property', property.id, null, { name: property.name, type: property.type });
    res.status(201).json(property);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/properties/:id
router.put('/:boardId/properties/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { name, type, options } = req.body;

    const oldProp = await prisma.boardProperty.findUnique({ where: { id: Number(req.params.id) }, select: { name: true, type: true } });
    const property = await prisma.boardProperty.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(name !== undefined && { name }),
        ...(type !== undefined && { type }),
        ...(options !== undefined && { options: typeof options === 'string' ? options : JSON.stringify(options) })
      }
    });
    logAction(boardId, req.user.id, 'update', 'property', property.id, { name: oldProp?.name }, { name: property.name });
    res.json(property);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Alan bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:boardId/properties/:id
router.delete('/:boardId/properties/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const delProp = await prisma.boardProperty.findUnique({ where: { id: Number(req.params.id) }, select: { name: true } });
    await prisma.boardProperty.delete({ where: { id: Number(req.params.id) } });
    logAction(boardId, req.user.id, 'delete', 'property', Number(req.params.id), { name: delProp?.name }, null);
    res.json({ message: 'Alan silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Alan bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/properties/reorder
router.put('/:boardId/properties/reorder', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { propertyIds } = req.body;
    if (!Array.isArray(propertyIds)) return res.status(400).json({ error: 'propertyIds dizisi gereklidir' });

    await prisma.$transaction(
      propertyIds.map((id, index) =>
        prisma.boardProperty.update({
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
