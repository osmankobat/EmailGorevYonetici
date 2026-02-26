import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createTagSchema, updateTagSchema, tagTaskSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Get all tags
router.get('/', authenticate, async (req, res) => {
  try {
    const tags = await prisma.tag.findMany({
      include: { _count: { select: { tasks: true } } },
      orderBy: { name: 'asc' }
    });
    res.json(tags);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create tag
router.post('/', authenticate, zodValidate(createTagSchema), async (req, res) => {
  try {
    const { name, color } = req.body;
    
    const existing = await prisma.tag.findUnique({ where: { name } });
    if (existing) {
      return res.status(400).json({ error: 'Bu etiket zaten mevcut' });
    }

    const tag = await prisma.tag.create({
      data: { name, color: color || '#3B82F6' }
    });
    res.status(201).json(tag);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update tag
router.put('/:id', authenticate, zodValidate(updateTagSchema), async (req, res) => {
  try {
    const { name, color } = req.body;
    const tag = await prisma.tag.update({
      where: { id: parseInt(req.params.id) },
      data: { name, color }
    });
    res.json(tag);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete tag
router.delete('/:id', authenticate, async (req, res) => {
  try {
    await prisma.tag.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add tag to task
router.post('/task/:taskId', authenticate, zodValidate(tagTaskSchema), async (req, res) => {
  try {
    const { tagId } = req.body;
    
    const taskTag = await prisma.taskTag.create({
      data: {
        taskId: parseInt(req.params.taskId),
        tagId: parseInt(tagId)
      },
      include: { tag: true }
    });
    res.status(201).json(taskTag);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ error: 'Bu etiket zaten ekli' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Remove tag from task
router.delete('/task/:taskId/:tagId', authenticate, async (req, res) => {
  try {
    await prisma.taskTag.deleteMany({
      where: {
        taskId: parseInt(req.params.taskId),
        tagId: parseInt(req.params.tagId)
      }
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get tags for a task
router.get('/task/:taskId', authenticate, async (req, res) => {
  try {
    const taskTags = await prisma.taskTag.findMany({
      where: { taskId: parseInt(req.params.taskId) },
      include: { tag: true }
    });
    res.json(taskTags.map(tt => tt.tag));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
