import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createReminderSchema, updateReminderSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Get reminders for a task
router.get('/task/:taskId', authenticate, async (req, res) => {
  try {
    const reminders = await prisma.taskReminder.findMany({
      where: { taskId: parseInt(req.params.taskId) },
      orderBy: { reminderTime: 'asc' }
    });
    res.json(reminders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get upcoming reminders for user
router.get('/upcoming', authenticate, async (req, res) => {
  try {
    const reminders = await prisma.taskReminder.findMany({
      where: {
        sent: false,
        reminderTime: { gte: new Date() },
        task: { assigneeId: req.user.id }
      },
      include: { task: { select: { id: true, title: true, priority: true } } },
      orderBy: { reminderTime: 'asc' },
      take: 20
    });
    res.json(reminders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create reminder
router.post('/', authenticate, zodValidate(createReminderSchema), async (req, res) => {
  try {
    const { taskId, reminderTime, reminderType, message } = req.body;
    
    const reminder = await prisma.taskReminder.create({
      data: {
        taskId: parseInt(taskId),
        reminderTime: new Date(reminderTime),
        reminderType: reminderType || 'notification',
        message: message || ''
      }
    });
    res.status(201).json(reminder);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update reminder
router.put('/:id', authenticate, zodValidate(updateReminderSchema), async (req, res) => {
  try {
    const { reminderTime, reminderType, message } = req.body;
    
    const reminder = await prisma.taskReminder.update({
      where: { id: parseInt(req.params.id) },
      data: {
        reminderTime: reminderTime ? new Date(reminderTime) : undefined,
        reminderType,
        message
      }
    });
    res.json(reminder);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete reminder
router.delete('/:id', authenticate, async (req, res) => {
  try {
    await prisma.taskReminder.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Mark reminder as sent (for background job)
router.post('/:id/sent', authenticate, async (req, res) => {
  try {
    const reminder = await prisma.taskReminder.update({
      where: { id: parseInt(req.params.id) },
      data: { sent: true, sentAt: new Date() }
    });
    res.json(reminder);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
