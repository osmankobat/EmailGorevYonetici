import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';
import { cardService } from '../services/CardService.js';
import { calculationService } from '../services/CalculationService.js';
import { logAction } from './actionHistory.js';
import crypto from 'crypto';

const router = Router();

// GET /boards - List boards the user can access
router.get('/', authenticate, async (req, res) => {
  try {
    const { projectId } = req.query;
    const where = {
      isTemplate: false,
      OR: [
        { createdById: req.user.id },
        { members: { some: { userId: req.user.id } } },
        { isPublic: true }
      ]
    };
    if (projectId) where.projectId = Number(projectId);

    const boards = await prisma.board.findMany({
      where,
      include: {
        createdBy: { select: { id: true, username: true, fullName: true } },
        project: { select: { id: true, name: true, color: true } },
        _count: { select: { cards: true, members: true, views: true } }
      },
      orderBy: { updatedAt: 'desc' }
    });
    res.json(boards);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /boards/templates - List board templates
router.get('/templates', authenticate, async (req, res) => {
  try {
    const templates = await prisma.board.findMany({
      where: { isTemplate: true },
      include: {
        properties: { orderBy: { orderIndex: 'asc' } },
        views: { orderBy: { orderIndex: 'asc' } },
        _count: { select: { cardTemplates: true } }
      },
      orderBy: { title: 'asc' }
    });
    res.json(templates);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards - Create a new board
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, description, icon, projectId } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Başlık gereklidir' });
    }
    const board = await boardService.createBoard({
      title: title.trim(),
      description,
      icon,
      projectId: projectId ? Number(projectId) : null,
      userId: req.user.id
    });
    logAction(board.id, req.user.id, 'create', 'board', board.id, null, { title: board.title });
    res.status(201).json(board);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/from-template/:templateId - Create board from template
router.post('/from-template/:templateId', authenticate, async (req, res) => {
  try {
    const { title, projectId } = req.body;
    const board = await boardService.createFromTemplate(
      Number(req.params.templateId),
      req.user.id,
      { title, projectId: projectId ? Number(projectId) : null }
    );
    logAction(board.id, req.user.id, 'create_from_template', 'board', board.id, null, { title: board.title });
    res.status(201).json(board);
  } catch (error) {
    if (error.message === 'Şablon bulunamadı') {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

// GET /boards/:id - Get board detail
router.get('/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Bu panoya erişiminiz yok' });

    const board = await boardService.getBoard(boardId);
    if (!board) return res.status(404).json({ error: 'Pano bulunamadı' });

    res.json({ ...board, userRole: role });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /boards/:id - Update board
router.put('/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role || role === 'viewer') return res.status(403).json({ error: 'Düzenleme yetkiniz yok' });

    const { title, description, icon, showDescription, isPublic } = req.body;
    const oldBoard = await prisma.board.findUnique({ where: { id: boardId }, select: { title: true } });
    const board = await prisma.board.update({
      where: { id: boardId },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(icon !== undefined && { icon }),
        ...(showDescription !== undefined && { showDescription }),
        ...(isPublic !== undefined && { isPublic })
      }
    });
    logAction(boardId, req.user.id, 'update', 'board', boardId, { title: oldBoard?.title }, { title: board.title });
    res.json(board);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Pano bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:id - Delete board
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (role !== 'admin') return res.status(403).json({ error: 'Silme yetkiniz yok' });

    const delBoard = await prisma.board.findUnique({ where: { id: boardId }, select: { title: true } });
    await prisma.board.delete({ where: { id: boardId } });
    logAction(boardId, req.user.id, 'delete', 'board', boardId, { title: delBoard?.title }, null);
    res.json({ message: 'Pano silindi' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Pano bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:id/duplicate - Duplicate board
router.post('/:id/duplicate', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const board = await boardService.duplicateBoard(boardId, req.user.id);
    logAction(board.id, req.user.id, 'duplicate', 'board', board.id, null, { title: board.title });
    res.status(201).json(board);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:id/share - Generate share token
router.post('/:id/share', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (role !== 'admin') return res.status(403).json({ error: 'Paylaşım yetkiniz yok' });

    const shareToken = crypto.randomBytes(32).toString('hex');
    const board = await prisma.board.update({
      where: { id: boardId },
      data: { shareToken, isPublic: true }
    });
    logAction(boardId, req.user.id, 'share', 'board', boardId, null, { shared: true });
    res.json({ shareToken: board.shareToken });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:id/share - Remove share token
router.delete('/:id/share', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (role !== 'admin') return res.status(403).json({ error: 'Yetkiniz yok' });

    await prisma.board.update({
      where: { id: boardId },
      data: { shareToken: null, isPublic: false }
    });
    logAction(boardId, req.user.id, 'unshare', 'board', boardId, { shared: true }, { shared: false });
    res.json({ message: 'Paylaşım kaldırıldı' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /boards/shared/:token - Public board access
router.get('/shared/:token', async (req, res) => {
  try {
    const board = await prisma.board.findUnique({
      where: { shareToken: req.params.token },
      include: {
        properties: { orderBy: { orderIndex: 'asc' } },
        views: { orderBy: { orderIndex: 'asc' } },
        cards: {
          where: { isArchived: false },
          include: {
            propertyValues: true,
            createdBy: { select: { id: true, username: true, fullName: true } }
          },
          orderBy: { orderIndex: 'asc' }
        },
        createdBy: { select: { id: true, username: true, fullName: true } },
        project: { select: { id: true, name: true, color: true } }
      }
    });
    if (!board) return res.status(404).json({ error: 'Pano bulunamadı' });
    res.json({ ...board, userRole: 'viewer' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Members ---
// GET /boards/:id/members
router.get('/:id/members', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const members = await prisma.boardMember.findMany({
      where: { boardId },
      include: { user: { select: { id: true, username: true, fullName: true, email: true } } }
    });
    res.json(members);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/:id/members
router.post('/:id/members', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (role !== 'admin') return res.status(403).json({ error: 'Üye ekleme yetkiniz yok' });

    const { userId, memberRole } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId gereklidir' });

    const member = await prisma.boardMember.upsert({
      where: { boardId_userId: { boardId, userId: Number(userId) } },
      create: { boardId, userId: Number(userId), role: memberRole || 'editor' },
      update: { role: memberRole || 'editor' },
      include: { user: { select: { id: true, username: true, fullName: true, email: true } } }
    });
    logAction(boardId, req.user.id, 'add_member', 'board', boardId, null, { userId: Number(userId), role: memberRole || 'editor' });
    res.status(201).json(member);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /boards/:id/members/:userId
router.delete('/:id/members/:userId', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (role !== 'admin') return res.status(403).json({ error: 'Üye silme yetkiniz yok' });

    await prisma.boardMember.delete({
      where: { boardId_userId: { boardId, userId: Number(req.params.userId) } }
    });
    logAction(boardId, req.user.id, 'remove_member', 'board', boardId, { userId: Number(req.params.userId) }, null);
    res.json({ message: 'Üye kaldırıldı' });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Üye bulunamadı' });
    res.status(500).json({ error: error.message });
  }
});

// --- Calculations ---
// GET /boards/:id/calculations?viewId=
router.get('/:id/calculations', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const viewId = req.query.viewId ? Number(req.query.viewId) : null;
    const result = await cardService.processCardsForView(boardId, viewId);
    if (!result) return res.status(404).json({ error: 'Pano bulunamadı' });

    const calculations = result.view?.calculations
      ? calculationService.computeAllForView(result.cards, result.view.calculations)
      : {};

    res.json(calculations);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
