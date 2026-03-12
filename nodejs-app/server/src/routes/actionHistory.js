import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';

const router = Router();

// GET /boards/:id/history?limit=50&offset=0
router.get('/:id/history', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const offset = Number(req.query.offset) || 0;

    const [history, total] = await Promise.all([
      prisma.actionHistory.findMany({
        where: { boardId },
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit
      }),
      prisma.actionHistory.count({ where: { boardId } })
    ]);

    // Enrich with user info
    const userIds = [...new Set(history.map(h => h.userId))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, username: true, fullName: true }
    });
    const userMap = {};
    users.forEach(u => { userMap[u.id] = u; });

    const enriched = history.map(h => ({
      ...h,
      user: userMap[h.userId] || null,
      oldData: h.oldData ? JSON.parse(h.oldData) : null,
      newData: h.newData ? JSON.parse(h.newData) : null
    }));

    res.json({ history: enriched, total, limit, offset });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

// Utility: log an action (used by other routes)
export async function logAction(boardId, userId, actionType, entityType, entityId, oldData, newData) {
  try {
    await prisma.actionHistory.create({
      data: {
        boardId,
        userId,
        actionType,
        entityType,
        entityId,
        oldData: oldData ? JSON.stringify(oldData) : null,
        newData: newData ? JSON.stringify(newData) : null
      }
    });
  } catch {
    // Non-critical: don't fail the main operation
  }
}
