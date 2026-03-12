import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { importTasksSchema } from '../middleware/zodSchemas.js';

const router = Router();

// Export tasks as JSON
router.get('/tasks/json', authenticate, async (req, res) => {
  try {
    const tasks = await prisma.task.findMany({
      include: {
        subtasks: true,
        notes: true,
        taskTags: { include: { tag: true } },
        assignee: { select: { username: true, fullName: true, email: true } },
        createdBy: { select: { username: true, fullName: true, email: true } }
      }
    });

    const exportData = {
      exportedAt: new Date().toISOString(),
      version: '1.0',
      tasks: tasks.map(task => ({
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        category: task.category,
        startDate: task.startDate,
        dueDate: task.dueDate,
        source: task.source,
        assignee: task.assignee ? (task.assignee.fullName || task.assignee.username) : null,
        createdBy: task.createdBy ? (task.createdBy.fullName || task.createdBy.username) : null,
        completedAt: task.completedAt,
        progress: task.progress,
        estimatedHours: task.estimatedHours,
        tags: task.taskTags.map(tt => tt.tag.name),
        subtasks: task.subtasks.map(st => ({
          title: st.title,
          completed: st.completed
        })),
        notes: task.notes.map(n => ({
          content: n.content,
          noteType: n.noteType
        }))
      }))
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=tasks-export-${Date.now()}.json`);
    res.json(exportData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Export tasks as CSV
router.get('/tasks/csv', authenticate, async (req, res) => {
  try {
    const tasks = await prisma.task.findMany({
      include: {
        taskTags: { include: { tag: true } },
        assignee: { select: { username: true, fullName: true, email: true } },
        createdBy: { select: { username: true, fullName: true, email: true } }
      }
    });

    const headers = ['Başlık', 'Açıklama', 'Durum', 'Öncelik', 'Kategori', 'Başlangıç Tarihi', 'Bitiş Tarihi', 'Kaynak', 'Atanan Kişi', 'Oluşturan', 'İlerleme', 'Etiketler'];
    const rows = tasks.map(task => [
      `"${(task.title || '').replace(/"/g, '""')}"`,
      `"${(task.description || '').replace(/"/g, '""')}"`,
      task.status,
      task.priority,
      task.category,
      task.startDate ? new Date(task.startDate).toLocaleDateString('tr-TR') : '',
      task.dueDate ? new Date(task.dueDate).toLocaleDateString('tr-TR') : '',
      task.source || '',
      task.assignee ? (task.assignee.fullName || task.assignee.username) : '',
      task.createdBy ? (task.createdBy.fullName || task.createdBy.username) : '',
      task.progress,
      task.taskTags.map(tt => tt.tag.name).join(', ')
    ]);

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=tasks-export-${Date.now()}.csv`);
    res.send('\uFEFF' + csv); // BOM for Excel UTF-8
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Import tasks from JSON
router.post('/tasks/json', authenticate, zodValidate(importTasksSchema), async (req, res) => {
  try {
    const { tasks } = req.body;
    
    if (!Array.isArray(tasks)) {
      return res.status(400).json({ error: 'Geçersiz format' });
    }

    let imported = 0;
    let errors = [];

    for (const taskData of tasks) {
      try {
        // Create task
        const task = await prisma.task.create({
          data: {
            title: taskData.title,
            description: taskData.description || '',
            status: taskData.status || 'pending',
            priority: taskData.priority || 'medium',
            category: taskData.category || 'general',
            dueDate: taskData.dueDate ? new Date(taskData.dueDate) : null,
            progress: taskData.progress || 0,
            estimatedHours: taskData.estimatedHours || 0,
            assigneeId: req.user.id,
            source: 'import'
          }
        });

        // Create subtasks
        if (taskData.subtasks?.length > 0) {
          await prisma.subTask.createMany({
            data: taskData.subtasks.map((st, i) => ({
              taskId: task.id,
              title: st.title,
              completed: st.completed || false,
              orderIndex: i
            }))
          });
        }

        // Create notes
        if (taskData.notes?.length > 0) {
          await prisma.taskNote.createMany({
            data: taskData.notes.map(n => ({
              taskId: task.id,
              content: n.content,
              noteType: n.noteType || 'general',
              createdById: req.user.id
            }))
          });
        }

        // Handle tags
        if (taskData.tags?.length > 0) {
          for (const tagName of taskData.tags) {
            let tag = await prisma.tag.findUnique({ where: { name: tagName } });
            if (!tag) {
              tag = await prisma.tag.create({ data: { name: tagName } });
            }
            await prisma.taskTag.create({
              data: { taskId: task.id, tagId: tag.id }
            });
          }
        }

        imported++;
      } catch (e) {
        errors.push({ title: taskData.title, error: e.message });
      }
    }

    res.json({ imported, errors, total: tasks.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
