import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createRecurringTaskSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Get all recurring tasks
router.get('/', authenticate, async (req, res) => {
  try {
    const recurring = await prisma.recurringTask.findMany({
      where: { assigneeId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(recurring);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create recurring task
router.post('/', authenticate, zodValidate(createRecurringTaskSchema), async (req, res) => {
  try {
    const { title, description, priority, category, frequency, dayOfWeek, dayOfMonth, time } = req.body;
    
    const nextDue = calculateNextDue(frequency, dayOfWeek, dayOfMonth, time);

    const recurring = await prisma.recurringTask.create({
      data: {
        title,
        description,
        priority: priority || 'medium',
        category: category || 'general',
        frequency,
        dayOfWeek,
        dayOfMonth,
        time,
        nextDue,
        assigneeId: req.user.id
      }
    });
    res.status(201).json(recurring);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle active status
router.patch('/:id/toggle', authenticate, async (req, res) => {
  try {
    const recurring = await prisma.recurringTask.findUnique({
      where: { id: parseInt(req.params.id) }
    });

    if (!recurring) return res.status(404).json({ error: 'Bulunamadi' });
    if (recurring.assigneeId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    const updated = await prisma.recurringTask.update({
      where: { id: parseInt(req.params.id) },
      data: { isActive: !recurring.isActive }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete recurring task
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const recurring = await prisma.recurringTask.findUnique({
      where: { id: parseInt(req.params.id) }
    });

    if (!recurring) return res.status(404).json({ error: 'Bulunamadi' });
    if (recurring.assigneeId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    await prisma.recurringTask.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Process recurring tasks (called by scheduler)
router.post('/process', authenticate, async (req, res) => {
  try {
    const now = new Date();
    const due = await prisma.recurringTask.findMany({
      where: {
        isActive: true,
        nextDue: { lte: now }
      }
    });

    let created = 0;
    for (const recurring of due) {
      // Create task
      await prisma.task.create({
        data: {
          title: recurring.title,
          description: recurring.description,
          priority: recurring.priority,
          category: recurring.category,
          dueDate: recurring.nextDue,
          assigneeId: recurring.assigneeId,
          source: 'recurring'
        }
      });

      // Update next due
      const nextDue = calculateNextDue(recurring.frequency, recurring.dayOfWeek, recurring.dayOfMonth, recurring.time);
      await prisma.recurringTask.update({
        where: { id: recurring.id },
        data: { lastCreated: now, nextDue }
      });

      created++;
    }

    res.json({ processed: created });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function calculateNextDue(frequency, dayOfWeek, dayOfMonth, time) {
  const now = new Date();
  let next = new Date();

  // Set time if provided
  if (time) {
    const [hours, minutes] = time.split(':');
    next.setHours(parseInt(hours), parseInt(minutes), 0, 0);
  } else {
    next.setHours(9, 0, 0, 0); // Default 9 AM
  }

  switch (frequency) {
    case 'daily':
      if (next <= now) next.setDate(next.getDate() + 1);
      break;
    
    case 'weekly':
      const targetDay = dayOfWeek ?? 1; // Default Monday
      const currentDay = next.getDay();
      let daysUntil = targetDay - currentDay;
      if (daysUntil <= 0 || (daysUntil === 0 && next <= now)) {
        daysUntil += 7;
      }
      next.setDate(next.getDate() + daysUntil);
      break;
    
    case 'monthly':
      const targetDate = dayOfMonth ?? 1;
      next.setDate(targetDate);
      if (next <= now) {
        next.setMonth(next.getMonth() + 1);
      }
      break;
  }

  return next;
}

export default router;
