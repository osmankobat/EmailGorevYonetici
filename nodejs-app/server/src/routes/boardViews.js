import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { logAction } from './actionHistory.js';

const router = Router();

// GET /boards/:boardId/views
router.get('/:boardId/views', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const views = await prisma.boardView.findMany({
      where: { boardId },
      orderBy: { orderIndex: 'asc' }
    });
    res.json(views);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:boardId/views
router.post('/:boardId/views', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { title, type, groupById, calendarDateProp, coverImageProp, visibleProperties } = req.body;
    if (!title || !type) return res.status(400).json({ error: 'Başlık ve tür gereklidir' });

    const maxOrder = await prisma.boardView.aggregate({
      where: { boardId },
      _max: { orderIndex: true }
    });

    const view = await prisma.boardView.create({
      data: {
        boardId,
        title,
        type,
        groupById: groupById || null,
        calendarDateProp: calendarDateProp || null,
        coverImageProp: coverImageProp || null,
        visibleProperties: visibleProperties ? JSON.stringify(visibleProperties) : null,
        orderIndex: (maxOrder._max.orderIndex || 0) + 1
      }
    });
    logAction(boardId, req.user.id, 'create', 'view', view.id, null, { title: view.title, type: view.type });
    res.status(201).json(view);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/views/reorder — MUST be before /:boardId/views/:id
router.put('/:boardId/views/reorder', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const { viewIds } = req.body;
    if (!Array.isArray(viewIds)) return res.status(400).json({ error: 'viewIds dizisi gereklidir' });

    await prisma.$transaction(
      viewIds.map((id, index) =>
        prisma.boardView.update({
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

// GET /boards/:boardId/views/:id
router.get('/:boardId/views/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const view = await prisma.boardView.findFirst({
      where: { id: Number(req.params.id), boardId }
    });
    if (!view) return res.status(404).json({ error: 'Görünüm bulunamadı' });
    res.json(view);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:boardId/views/:id
router.put('/:boardId/views/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const {
      title, type, visibleProperties, filter, sortRules,
      groupById, cardOrder, columnWidths, calendarDateProp,
      hiddenGroups, wipLimits, columnOrder, coverImageProp,
      rowHeight, calculations
    } = req.body;

    const view = await prisma.boardView.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(title !== undefined && { title }),
        ...(type !== undefined && { type }),
        ...(visibleProperties !== undefined && { visibleProperties: typeof visibleProperties === 'string' ? visibleProperties : JSON.stringify(visibleProperties) }),
        ...(filter !== undefined && { filter: typeof filter === 'string' ? filter : JSON.stringify(filter) }),
        ...(sortRules !== undefined && { sortRules: typeof sortRules === 'string' ? sortRules : JSON.stringify(sortRules) }),
        ...(groupById !== undefined && { groupById }),
        ...(cardOrder !== undefined && { cardOrder: typeof cardOrder === 'string' ? cardOrder : JSON.stringify(cardOrder) }),
        ...(columnWidths !== undefined && { columnWidths: typeof columnWidths === 'string' ? columnWidths : JSON.stringify(columnWidths) }),
        ...(calendarDateProp !== undefined && { calendarDateProp }),
        ...(hiddenGroups !== undefined && { hiddenGroups: typeof hiddenGroups === 'string' ? hiddenGroups : JSON.stringify(hiddenGroups) }),
        ...(wipLimits !== undefined && { wipLimits: typeof wipLimits === 'string' ? wipLimits : JSON.stringify(wipLimits) }),
        ...(columnOrder !== undefined && { columnOrder: typeof columnOrder === 'string' ? columnOrder : JSON.stringify(columnOrder) }),
        ...(coverImageProp !== undefined && { coverImageProp }),
        ...(rowHeight !== undefined && { rowHeight }),
        ...(calculations !== undefined && { calculations: typeof calculations === 'string' ? calculations : JSON.stringify(calculations) })
      }
    });
    logAction(boardId, req.user.id, 'update', 'view', view.id, null, { title: view.title });
    res.json(view);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Görünüm bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:boardId/views/:id
router.delete('/:boardId/views/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.boardId);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Yetkiniz yok' });

    const viewCount = await prisma.boardView.count({ where: { boardId } });
    if (viewCount <= 1) return res.status(400).json({ error: 'Son görünüm silinemez' });

    const delView = await prisma.boardView.findUnique({ where: { id: Number(req.params.id) }, select: { title: true } });
    await prisma.boardView.delete({ where: { id: Number(req.params.id) } });
    logAction(boardId, req.user.id, 'delete', 'view', Number(req.params.id), { title: delView?.title }, null);
    res.json({ message: 'Görünüm silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Görünüm bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

export default router;
