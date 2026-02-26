import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createTemplateSchema, createTaskFromTemplateSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Get all templates
router.get('/', authenticate, async (req, res) => {
  try {
    const templates = await prisma.taskTemplate.findMany({
      orderBy: { name: 'asc' }
    });
    res.json(templates.map(t => ({
      ...t,
      subtasks: t.subtasks ? JSON.parse(t.subtasks) : [],
      tags: t.tags ? JSON.parse(t.tags) : []
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create template
router.post('/', authenticate, zodValidate(createTemplateSchema), async (req, res) => {
  try {
    const { name, description, defaultTitle, defaultDesc, priority, category, estimatedHours, subtasks, tags } = req.body;
    
    const template = await prisma.taskTemplate.create({
      data: {
        name,
        description,
        defaultTitle,
        defaultDesc,
        priority: priority || 'medium',
        category: category || 'general',
        estimatedHours: estimatedHours || 0,
        subtasks: subtasks ? JSON.stringify(subtasks) : null,
        tags: tags ? JSON.stringify(tags) : null,
        createdById: req.user.id
      }
    });
    res.status(201).json(template);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create task from template
router.post('/:id/create-task', authenticate, zodValidate(createTaskFromTemplateSchema), async (req, res) => {
  try {
    const template = await prisma.taskTemplate.findUnique({
      where: { id: parseInt(req.params.id) }
    });

    if (!template) {
      return res.status(404).json({ error: 'Şablon bulunamadı' });
    }

    const { title, dueDate } = req.body;

    // Create task
    const task = await prisma.task.create({
      data: {
        title: title || template.defaultTitle,
        description: template.defaultDesc,
        priority: template.priority,
        category: template.category,
        estimatedHours: template.estimatedHours,
        dueDate: dueDate ? new Date(dueDate) : null,
        assigneeId: req.user.id,
        source: 'template'
      }
    });

    // Create subtasks
    const subtasks = template.subtasks ? JSON.parse(template.subtasks) : [];
    if (subtasks.length > 0) {
      await prisma.subTask.createMany({
        data: subtasks.map((title, i) => ({
          taskId: task.id,
          title,
          orderIndex: i
        }))
      });
    }

    // Add tags
    const tagNames = template.tags ? JSON.parse(template.tags) : [];
    for (const tagName of tagNames) {
      let tag = await prisma.tag.findUnique({ where: { name: tagName } });
      if (!tag) {
        tag = await prisma.tag.create({ data: { name: tagName } });
      }
      await prisma.taskTag.create({
        data: { taskId: task.id, tagId: tag.id }
      });
    }

    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete template
router.delete('/:id', authenticate, async (req, res) => {
  try {
    await prisma.taskTemplate.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
