import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const [total, pending, inProgress, completed, byCategory, byPriority, recentTasks] = await Promise.all([
      prisma.task.count(),
      prisma.task.count({ where: { status: 'pending' } }),
      prisma.task.count({ where: { status: 'in_progress' } }),
      prisma.task.count({ where: { status: 'completed' } }),
      prisma.task.groupBy({ by: ['category'], _count: true }),
      prisma.task.groupBy({ by: ['priority'], _count: true }),
      prisma.task.findMany({ take: 5, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, status: true, priority: true, createdAt: true } })
    ]);

    res.json({
      overview: { total, pending, inProgress, completed },
      byCategory: byCategory.map(c => ({ name: c.category, count: c._count })),
      byPriority: byPriority.map(p => ({ name: p.priority, count: p._count })),
      recentTasks
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Reports endpoint
router.get('/reports', authenticate, async (req, res) => {
  try {
    const { period = 'week' } = req.query;
    const now = new Date();
    let startDate;

    switch (period) {
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'year':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    }

    // Previous period for comparison
    const prevStartDate = new Date(startDate.getTime() - (now.getTime() - startDate.getTime()));

    // Summary stats
    const [completed, prevCompleted, totalMinutes, prevTotalMinutes, overdue] = await Promise.all([
      prisma.task.count({ where: { status: 'completed', completedAt: { gte: startDate } } }),
      prisma.task.count({ where: { status: 'completed', completedAt: { gte: prevStartDate, lt: startDate } } }),
      prisma.timeEntry.aggregate({ where: { startTime: { gte: startDate } }, _sum: { durationMinutes: true } }),
      prisma.timeEntry.aggregate({ where: { startTime: { gte: prevStartDate, lt: startDate } }, _sum: { durationMinutes: true } }),
      prisma.task.count({ where: { status: { not: 'completed' }, dueDate: { lt: now } } })
    ]);

    const totalHours = (totalMinutes._sum.durationMinutes || 0) / 60;
    const prevTotalHours = (prevTotalMinutes._sum.durationMinutes || 0) / 60;

    // Daily activity
    const timeEntries = await prisma.timeEntry.findMany({
      where: { startTime: { gte: startDate } },
      select: { startTime: true, durationMinutes: true }
    });

    const completedTasks = await prisma.task.findMany({
      where: { completedAt: { gte: startDate } },
      select: { completedAt: true }
    });

    const dailyMap = new Map();
    const days = Math.ceil((now.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
    
    for (let i = 0; i < Math.min(days, 30); i++) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = date.toISOString().split('T')[0];
      dailyMap.set(key, { date: key, completed: 0, minutes: 0 });
    }

    timeEntries.forEach(entry => {
      const key = new Date(entry.startTime).toISOString().split('T')[0];
      if (dailyMap.has(key)) {
        dailyMap.get(key).minutes += entry.durationMinutes || 0;
      }
    });

    completedTasks.forEach(task => {
      const key = new Date(task.completedAt).toISOString().split('T')[0];
      if (dailyMap.has(key)) {
        dailyMap.get(key).completed += 1;
      }
    });

    const dailyActivity = Array.from(dailyMap.values()).reverse();

    // Time by category
    const taskTimes = await prisma.timeEntry.findMany({
      where: { startTime: { gte: startDate } },
      include: { task: { select: { category: true } } }
    });

    const categoryMap = new Map();
    taskTimes.forEach(entry => {
      const cat = entry.task?.category || 'general';
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + (entry.durationMinutes || 0));
    });

    const timeByCategory = Array.from(categoryMap.entries()).map(([category, minutes]) => ({ category, minutes }));

    // Completion trend
    const completionTrend = dailyActivity.map(d => ({ date: d.date, count: d.completed }));

    // Priority distribution
    const priorityStats = await prisma.task.groupBy({
      by: ['priority'],
      where: { createdAt: { gte: startDate } },
      _count: true
    });

    const priorityDistribution = priorityStats.map(p => ({ priority: p.priority, count: p._count }));

    // Top tasks by time
    const topTasksRaw = await prisma.timeEntry.groupBy({
      by: ['taskId'],
      where: { startTime: { gte: startDate } },
      _sum: { durationMinutes: true },
      _count: true,
      orderBy: { _sum: { durationMinutes: 'desc' } },
      take: 5
    });

    const topTaskIds = topTasksRaw.map(t => t.taskId);
    const topTaskDetails = await prisma.task.findMany({
      where: { id: { in: topTaskIds } },
      select: { id: true, title: true, category: true }
    });

    const topTasks = topTasksRaw.map(t => {
      const task = topTaskDetails.find(td => td.id === t.taskId);
      return {
        id: t.taskId,
        title: task?.title || 'Bilinmeyen',
        category: task?.category || 'general',
        totalMinutes: t._sum.durationMinutes || 0,
        entries: t._count
      };
    });

    // Calculate changes
    const completedChange = prevCompleted > 0 ? Math.round(((completed - prevCompleted) / prevCompleted) * 100) : 0;
    const hoursChange = prevTotalHours > 0 ? Math.round(((totalHours - prevTotalHours) / prevTotalHours) * 100) : 0;

    // Productivity (completed tasks / total tasks ratio)
    const totalTasks = await prisma.task.count({ where: { createdAt: { gte: startDate } } });
    const productivity = totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : 0;

    res.json({
      summary: {
        completed,
        completedChange,
        totalHours: Math.round(totalHours * 10) / 10,
        hoursChange,
        productivity,
        overdue
      },
      dailyActivity,
      timeByCategory,
      completionTrend,
      priorityDistribution,
      topTasks
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
