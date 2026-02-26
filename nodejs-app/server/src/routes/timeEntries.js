import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { startTimerSchema, manualTimeEntrySchema } from '../middleware/zodSchemas.js';

const router = Router();

// Get time entries for a task
router.get('/task/:taskId', authenticate, async (req, res) => {
  try {
    const entries = await prisma.timeEntry.findMany({
      where: { taskId: parseInt(req.params.taskId) },
      orderBy: { startTime: 'desc' },
      include: { user: { select: { username: true, fullName: true } } }
    });
    res.json(entries);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get running timer for user
router.get('/running', authenticate, async (req, res) => {
  try {
    const entry = await prisma.timeEntry.findFirst({
      where: { userId: req.user.id, isRunning: true },
      include: { task: { select: { id: true, title: true } } }
    });
    res.json(entry);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start timer
router.post('/start', authenticate, zodValidate(startTimerSchema), async (req, res) => {
  try {
    // Stop any running timer first, with duration calculation
    const runningEntries = await prisma.timeEntry.findMany({
      where: { userId: req.user.id, isRunning: true }
    });

    for (const running of runningEntries) {
      const endTime = new Date();
      const durationMinutes = Math.round((endTime - new Date(running.startTime)) / 60000);
      await prisma.timeEntry.update({
        where: { id: running.id },
        data: { isRunning: false, endTime, durationMinutes }
      });
    }

    const entry = await prisma.timeEntry.create({
      data: {
        taskId: parseInt(req.body.taskId),
        userId: req.user.id,
        startTime: new Date(),
        description: req.body.description || '',
        isRunning: true
      },
      include: { task: { select: { id: true, title: true } } }
    });
    res.status(201).json(entry);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Stop timer
router.post('/stop/:id', authenticate, async (req, res) => {
  try {
    const entry = await prisma.timeEntry.findUnique({ where: { id: parseInt(req.params.id) } });
    if (!entry) return res.status(404).json({ error: 'Kayıt bulunamadı' });

    const endTime = new Date();
    const durationMinutes = Math.round((endTime - new Date(entry.startTime)) / 60000);

    const updated = await prisma.timeEntry.update({
      where: { id: parseInt(req.params.id) },
      data: { endTime, durationMinutes, isRunning: false }
    });

    // Update task actual hours
    const totalMinutes = await prisma.timeEntry.aggregate({
      where: { taskId: entry.taskId },
      _sum: { durationMinutes: true }
    });

    await prisma.task.update({
      where: { id: entry.taskId },
      data: { actualHours: (totalMinutes._sum.durationMinutes || 0) / 60 }
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Manual time entry
router.post('/manual', authenticate, zodValidate(manualTimeEntrySchema), async (req, res) => {
  try {
    const { taskId, startTime, endTime, description } = req.body;
    const start = new Date(startTime);
    const end = new Date(endTime);
    const durationMinutes = Math.round((end - start) / 60000);

    const entry = await prisma.timeEntry.create({
      data: {
        taskId: parseInt(taskId),
        userId: req.user.id,
        startTime: start,
        endTime: end,
        durationMinutes,
        description: description || '',
        isRunning: false
      }
    });

    // Update task actual hours
    const totalMinutes = await prisma.timeEntry.aggregate({
      where: { taskId: parseInt(taskId) },
      _sum: { durationMinutes: true }
    });

    await prisma.task.update({
      where: { id: parseInt(taskId) },
      data: { actualHours: (totalMinutes._sum.durationMinutes || 0) / 60 }
    });

    res.status(201).json(entry);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete time entry
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const entry = await prisma.timeEntry.findUnique({ where: { id: parseInt(req.params.id) } });
    if (!entry) return res.status(404).json({ error: 'Kayıt bulunamadı' });

    await prisma.timeEntry.delete({ where: { id: parseInt(req.params.id) } });

    // Update task actual hours
    const totalMinutes = await prisma.timeEntry.aggregate({
      where: { taskId: entry.taskId },
      _sum: { durationMinutes: true }
    });

    await prisma.task.update({
      where: { id: entry.taskId },
      data: { actualHours: (totalMinutes._sum.durationMinutes || 0) / 60 }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
