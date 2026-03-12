import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Get recent activity
router.get('/', authenticate, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;

    // Get recent task changes
    const history = await prisma.taskHistory.findMany({
      take: limit,
      orderBy: { changedAt: 'desc' },
      include: {
        task: { select: { id: true, title: true } },
        changedByUser: { select: { id: true, username: true, fullName: true } }
      }
    });

    // Get recent tasks
    const recentTasks = await prisma.task.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, createdAt: true, status: true }
    });

    // Get recent time entries
    const timeEntries = await prisma.timeEntry.findMany({
      take: 10,
      orderBy: { startTime: 'desc' },
      include: {
        task: { select: { id: true, title: true } },
        user: { select: { username: true } }
      }
    });

    // Combine and sort
    const activities = [
      ...history.map(h => ({
        type: 'change',
        taskId: h.task.id,
        taskTitle: h.task.title,
        description: h.changeDescription || `${h.fieldName}: ${h.oldValue} → ${h.newValue}`,
        user: h.changedByUser
          ? (h.changedByUser.fullName || h.changedByUser.username)
          : h.changedBy,
        timestamp: h.changedAt
      })),
      ...recentTasks.map(t => ({
        type: 'created',
        taskId: t.id,
        taskTitle: t.title,
        description: 'Görev oluşturuldu',
        timestamp: t.createdAt
      })),
      ...timeEntries.filter(te => te.durationMinutes).map(te => ({
        type: 'time',
        taskId: te.task.id,
        taskTitle: te.task.title,
        description: `${te.durationMinutes} dakika çalışıldı`,
        user: te.user?.username,
        timestamp: te.startTime
      }))
    ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, limit);

    res.json(activities);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
