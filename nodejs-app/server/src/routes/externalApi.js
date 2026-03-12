import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { apiKeyAuth, requireWriteAccess } from '../middleware/apiKeyAuth.js';
import { createTask, updateTask } from '../services/TaskService.js';

const router = Router();

// All routes use apiKeyAuth
router.use(apiKeyAuth);

// Task include config for full relations
const taskInclude = {
  subtasks: true,
  notes: { include: { createdBy: { select: { id: true, username: true, fullName: true } } } },
  attachments: true,
  comments: {
    include: { user: { select: { id: true, username: true, fullName: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50
  },
  taskTags: { include: { tag: true } },
  timeEntries: true,
  dependencies: { include: { dependsOnTask: { select: { id: true, title: true, status: true } } } },
  dependedBy: { include: { task: { select: { id: true, title: true, status: true } } } },
  assignee: { select: { id: true, username: true, fullName: true, email: true } },
  createdBy: { select: { id: true, username: true, fullName: true, email: true } },
  project: { select: { id: true, name: true, color: true } }
};

// Helper: transform task to flatten tags
function transformTask(task) {
  const { taskTags, ...rest } = task;
  return {
    ...rest,
    tags: taskTags?.map(tt => tt.tag.name) || []
  };
}

// GET /api/v1/me - Verify key + user info
router.get('/me', (req, res) => {
  res.json({
    user: req.user,
    apiKey: {
      name: req.apiKey.name,
      permissions: req.apiKey.permissions
    }
  });
});

// GET /api/v1/tasks - List tasks (paginated, filterable)
router.get('/tasks', async (req, res) => {
  try {
    const {
      status, priority, category, source,
      search, projectId, dueBefore, dueAfter,
      page = '1', limit = '50',
      sortBy = 'createdAt', sortOrder = 'desc'
    } = req.query;

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 50));
    const skip = (pageNum - 1) * limitNum;

    // Scope: only user's own tasks
    const where = {
      OR: [
        { assigneeId: req.user.id },
        { createdById: req.user.id }
      ],
      isHidden: false
    };

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (source) where.source = source;
    if (projectId) where.projectId = parseInt(projectId);

    if (search) {
      where.AND = [
        {
          OR: [
            { title: { contains: search } },
            { description: { contains: search } }
          ]
        }
      ];
    }

    if (dueBefore || dueAfter) {
      where.dueDate = {};
      if (dueBefore) where.dueDate.lte = new Date(dueBefore);
      if (dueAfter) where.dueDate.gte = new Date(dueAfter);
    }

    // Validate sortBy
    const allowedSortFields = ['createdAt', 'updatedAt', 'dueDate', 'priority', 'status', 'title'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const order = sortOrder === 'asc' ? 'asc' : 'desc';

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        include: taskInclude,
        orderBy: { [sortField]: order },
        skip,
        take: limitNum
      }),
      prisma.task.count({ where })
    ]);

    const totalPages = Math.ceil(total / limitNum);

    res.json({
      data: tasks.map(transformTask),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages,
        hasNext: pageNum < totalPages,
        hasPrev: pageNum > 1
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/tasks/:id - Single task detail
router.get('/tasks/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Gecersiz task ID' });

    const task = await prisma.task.findFirst({
      where: {
        id,
        OR: [
          { assigneeId: req.user.id },
          { createdById: req.user.id }
        ]
      },
      include: taskInclude
    });

    if (!task) {
      return res.status(404).json({ error: 'Gorev bulunamadi' });
    }

    res.json(transformTask(task));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/tasks - Create task
router.post('/tasks', requireWriteAccess, async (req, res) => {
  try {
    const { title, description, dueDate, priority, status, category, assigneeId, projectId, estimatedHours, tags } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title (baslik) zorunludur' });
    }

    const taskData = {
      title: title.trim(),
      source: 'api'
    };

    if (description) taskData.description = description;
    if (dueDate) taskData.dueDate = new Date(dueDate);
    if (priority) taskData.priority = priority;
    if (status) taskData.status = status;
    if (category) taskData.category = category;
    if (assigneeId) taskData.assigneeId = parseInt(assigneeId);
    if (projectId) taskData.projectId = parseInt(projectId);
    if (estimatedHours) taskData.estimatedHours = parseFloat(estimatedHours);

    const task = await createTask(taskData, req.user);

    // Handle tags if provided
    if (tags && Array.isArray(tags) && tags.length > 0) {
      for (const tagName of tags) {
        const tag = await prisma.tag.upsert({
          where: { name: tagName.trim() },
          update: {},
          create: { name: tagName.trim() }
        });
        await prisma.taskTag.create({
          data: { taskId: task.id, tagId: tag.id }
        }).catch(() => {}); // ignore duplicate
      }
    }

    // Re-fetch with full includes
    const fullTask = await prisma.task.findUnique({
      where: { id: task.id },
      include: taskInclude
    });

    res.status(201).json(transformTask(fullTask));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v1/tasks/:id - Update task
router.put('/tasks/:id', requireWriteAccess, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Gecersiz task ID' });

    // Verify ownership
    const existing = await prisma.task.findFirst({
      where: {
        id,
        OR: [
          { assigneeId: req.user.id },
          { createdById: req.user.id }
        ]
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Gorev bulunamadi' });
    }

    const { title, description, dueDate, priority, status, category, assigneeId, projectId, estimatedHours, progress, tags } = req.body;

    const updates = {};
    if (title !== undefined) updates.title = title.trim();
    if (description !== undefined) updates.description = description;
    if (dueDate !== undefined) updates.dueDate = dueDate ? new Date(dueDate) : null;
    if (priority !== undefined) updates.priority = priority;
    if (status !== undefined) updates.status = status;
    if (category !== undefined) updates.category = category;
    if (assigneeId !== undefined) updates.assigneeId = assigneeId ? parseInt(assigneeId) : null;
    if (projectId !== undefined) updates.projectId = projectId ? parseInt(projectId) : null;
    if (estimatedHours !== undefined) updates.estimatedHours = parseFloat(estimatedHours);
    if (progress !== undefined) updates.progress = parseInt(progress);

    if (status === 'completed' && existing.status !== 'completed') {
      updates.completedAt = new Date();
    }

    await updateTask(id, updates, req.user);

    // Handle tags if provided
    if (tags && Array.isArray(tags)) {
      // Remove existing tags
      await prisma.taskTag.deleteMany({ where: { taskId: id } });
      // Add new tags
      for (const tagName of tags) {
        const tag = await prisma.tag.upsert({
          where: { name: tagName.trim() },
          update: {},
          create: { name: tagName.trim() }
        });
        await prisma.taskTag.create({
          data: { taskId: id, tagId: tag.id }
        }).catch(() => {});
      }
    }

    // Re-fetch with full includes
    const fullTask = await prisma.task.findUnique({
      where: { id },
      include: taskInclude
    });

    res.json(transformTask(fullTask));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v1/tasks/:id - Delete task
router.delete('/tasks/:id', requireWriteAccess, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Gecersiz task ID' });

    // Verify ownership
    const existing = await prisma.task.findFirst({
      where: {
        id,
        OR: [
          { assigneeId: req.user.id },
          { createdById: req.user.id }
        ]
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Gorev bulunamadi' });
    }

    await prisma.task.delete({ where: { id } });

    res.json({ success: true, deletedId: id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
