import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import {
  createTaskSchema,
  updateTaskSchema,
  createCommentSchema,
  taskNoteSchema,
  subtaskSchema,
  bulkStatusSchema,
  bulkPrioritySchema,
  bulkDeleteSchema,
  taskFilterCriteriaSchema,
  taskDependencySchema,
  criticalPathSchema
} from '../middleware/zodSchemas.js';
import DependencyService from '../services/DependencyService.js';
import {
  buildFilterWhere,
  createTask,
  updateTask,
  addComment
} from '../services/TaskService.js';

const router = Router();

// ── Task CRUD ────────────────────────────────────────────────

/**
 * @swagger
 * /api/tasks:
 *   get:
 *     summary: Get all tasks with optional filters
 *     tags: [Tasks]
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, in_progress, completed, cancelled]
 *         description: Filter by task status
 *       - in: query
 *         name: source
 *         schema:
 *           type: string
 *           enum: [manual, email, chat, template]
 *         description: Filter by task source
 *       - in: query
 *         name: priority
 *         schema:
 *           type: string
 *           enum: [low, medium, high, urgent]
 *         description: Filter by priority
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter by category
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search in title and description
 *       - in: query
 *         name: view
 *         schema:
 *           type: string
 *           enum: [gantt]
 *         description: Use lightweight projection for Gantt view
 *     responses:
 *       200:
 *         description: List of tasks
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Task'
 *       500:
 *         description: Server error
 */
// Get all tasks
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, priority, category, search, view, source, assigneeId, showHidden } = req.query;

    const where = {};
    const isAdmin = req.user.role === 'admin';

    // Per-user hiding logic:
    // Admin: sees everything (no filter). showHidden param ignored for admin.
    // Non-admin: hide tasks where isHidden=true (admin-hidden) AND tasks in user's TaskUserHidden
    if (!isAdmin) {
      if (showHidden === 'true') {
        // User wants to see their own hidden tasks too - but still hide admin-hidden ones
        where.isHidden = false;
      } else {
        // Default: hide admin-hidden AND user-hidden tasks
        where.AND = [
          { isHidden: false },
          { userHiddenBy: { none: { userId: req.user.id } } }
        ];
      }
    }

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (source) where.source = source;
    if (assigneeId) where.assigneeId = parseInt(assigneeId);
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } }
      ];
    }

    // Lightweight projection for Gantt and similar timeline views
    if (view === 'gantt') {
      const tasks = await prisma.task.findMany({
        where,
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          priority: true,
          progress: true,
          startDate: true,
          dueDate: true,
          createdAt: true,
          estimatedHours: true,
          assigneeId: true,
          projectId: true
        },
        orderBy: { createdAt: 'desc' }
      });

      return res.json(tasks);
    }

    const tasks = await prisma.task.findMany({
      where,
      include: {
        subtasks: true,
        notes: { take: 3, orderBy: { createdAt: 'desc' } },
        taskTags: { include: { tag: true } },
        assignee: { select: { id: true, username: true, fullName: true, email: true } },
        createdBy: { select: { id: true, username: true, fullName: true, email: true } },
        _count: { select: { attachments: true, notes: true } },
        userHiddenBy: {
          where: { userId: req.user.id },
          select: { id: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    // Add isHiddenByMe flag for client
    const tasksWithHiddenFlag = tasks.map(t => ({
      ...t,
      isHiddenByMe: t.userHiddenBy?.length > 0,
      userHiddenBy: undefined
    }));

    res.json(tasksWithHiddenFlag);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   get:
 *     summary: Get a single task by ID
 *     tags: [Tasks]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Task ID
 *     responses:
 *       200:
 *         description: Task details with subtasks, notes, attachments, history, time entries, and tags
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Task'
 *       404:
 *         description: Task not found
 *       500:
 *         description: Server error
 */
// Get single task
router.get('/:id', authenticate, async (req, res) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: parseInt(req.params.id) },
      include: {
        subtasks: { orderBy: { orderIndex: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' }, include: { createdBy: { select: { username: true } } } },
        attachments: true,
        history: {
          orderBy: { changedAt: 'desc' },
          take: 20,
          include: {
            changedByUser: { select: { id: true, username: true, fullName: true } }
          }
        },
        timeEntries: { orderBy: { startTime: 'desc' } },
        taskTags: { include: { tag: true } },
        assignee: { select: { id: true, username: true, fullName: true, email: true } },
        createdBy: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });

    if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });
    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle task hidden status
// Admin: toggles isHidden (global hide - hidden from everyone except admin)
// User: toggles personal hide via TaskUserHidden (hidden only for that user)
router.patch('/:id/toggle-hidden', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const isAdmin = req.user.role === 'admin';
    const existing = await prisma.task.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Görev bulunamadı' });

    if (isAdmin) {
      // Admin: toggle global isHidden flag
      const task = await prisma.task.update({
        where: { id },
        data: { isHidden: !existing.isHidden }
      });

      await prisma.taskHistory.create({
        data: {
          taskId: id,
          version: task.version,
          changeType: 'updated',
          fieldName: 'isHidden',
          oldValue: String(existing.isHidden),
          newValue: String(task.isHidden),
          changedBy: req.user.email,
          changedById: req.user.id
        }
      });

      res.json({ ...task, isHiddenByMe: task.isHidden });
    } else {
      // User: toggle personal hide via TaskUserHidden
      const existingHide = await prisma.taskUserHidden.findUnique({
        where: { taskId_userId: { taskId: id, userId: req.user.id } }
      });

      if (existingHide) {
        // Unhide - remove from personal hidden list
        await prisma.taskUserHidden.delete({
          where: { id: existingHide.id }
        });
        res.json({ ...existing, isHiddenByMe: false });
      } else {
        // Hide - add to personal hidden list
        await prisma.taskUserHidden.create({
          data: { taskId: id, userId: req.user.id }
        });
        res.json({ ...existing, isHiddenByMe: true });
      }
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/tasks:
 *   post:
 *     summary: Create a new task
 *     tags: [Tasks]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [pending, in_progress, completed, cancelled]
 *               priority:
 *                 type: string
 *                 enum: [low, medium, high, urgent]
 *               category:
 *                 type: string
 *               dueDate:
 *                 type: string
 *                 format: date-time
 *               projectId:
 *                 type: integer
 *               assigneeId:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Task created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Task'
 *       500:
 *         description: Server error
 */
// Create task
router.post('/', authenticate, zodValidate(createTaskSchema), async (req, res) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.user.id } });
    const task = await createTask(req.body, currentUser);
    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   put:
 *     summary: Update an existing task
 *     tags: [Tasks]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Task ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [pending, in_progress, completed, cancelled]
 *               priority:
 *                 type: string
 *                 enum: [low, medium, high, urgent]
 *               category:
 *                 type: string
 *               dueDate:
 *                 type: string
 *                 format: date-time
 *               progress:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 100
 *               projectId:
 *                 type: integer
 *               assigneeId:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Task updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Task'
 *       404:
 *         description: Task not found
 *       500:
 *         description: Server error
 */
// Update task
router.put('/:id', authenticate, zodValidate(updateTaskSchema), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const currentUser = await prisma.user.findUnique({ where: { id: req.user.id } });
    const task = await updateTask(id, req.body, currentUser);

    if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });
    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   delete:
 *     summary: Delete a task
 *     tags: [Tasks]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Task ID
 *     responses:
 *       200:
 *         description: Task deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *       500:
 *         description: Server error
 */
// Delete task
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });

    const isAdmin = req.user.role === 'admin';
    const isOwner = task.assigneeId === req.user.id || task.createdById === req.user.id;
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: 'Bu gorevi silme yetkiniz yok' });
    }

    await prisma.task.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Notes & Subtasks ─────────────────────────────────────────

// Add note
router.post('/:id/notes', authenticate, zodValidate(taskNoteSchema), async (req, res) => {
  try {
    const note = await prisma.taskNote.create({
      data: {
        taskId: parseInt(req.params.id),
        content: req.body.content,
        noteType: req.body.noteType || 'general',
        createdById: req.user.id
      }
    });
    res.status(201).json(note);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add subtask
router.post('/:id/subtasks', authenticate, zodValidate(subtaskSchema), async (req, res) => {
  try {
    const subtask = await prisma.subTask.create({
      data: {
        taskId: parseInt(req.params.id),
        title: req.body.title,
        description: req.body.description
      }
    });
    res.status(201).json(subtask);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Edit subtask
router.patch('/subtasks/:id', authenticate, async (req, res) => {
  try {
    const subtaskId = parseInt(req.params.id);
    const { title, description } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Alt görev başlığı gerekli' });
    }

    const subtask = await prisma.subTask.findUnique({ where: { id: subtaskId } });
    if (!subtask) return res.status(404).json({ error: 'Alt görev bulunamadı' });

    const updated = await prisma.subTask.update({
      where: { id: subtaskId },
      data: {
        title: title.trim(),
        ...(description !== undefined && { description: description?.trim() || null })
      }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete subtask
router.delete('/subtasks/:id', authenticate, async (req, res) => {
  try {
    const subtaskId = parseInt(req.params.id);
    const subtask = await prisma.subTask.findUnique({ where: { id: subtaskId } });
    if (!subtask) return res.status(404).json({ error: 'Alt görev bulunamadı' });

    await prisma.subTask.delete({ where: { id: subtaskId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Toggle subtask
router.patch('/subtasks/:id/toggle', authenticate, async (req, res) => {
  try {
    const subtask = await prisma.subTask.findUnique({ where: { id: parseInt(req.params.id) } });
    const updated = await prisma.subTask.update({
      where: { id: parseInt(req.params.id) },
      data: { 
        completed: !subtask.completed,
        completedAt: !subtask.completed ? new Date() : null
      }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Bulk Operations ──────────────────────────────────────────

// Bulk update status
router.post('/bulk/status', authenticate, zodValidate(bulkStatusSchema), async (req, res) => {
  try {
    const { ids, status, completedAt } = req.body;
    
    await prisma.task.updateMany({
      where: { id: { in: ids } },
      data: { status, completedAt: completedAt ? new Date(completedAt) : null }
    });

    res.json({ success: true, updated: ids.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk update priority
router.post('/bulk/priority', authenticate, zodValidate(bulkPrioritySchema), async (req, res) => {
  try {
    const { ids, priority } = req.body;
    
    await prisma.task.updateMany({
      where: { id: { in: ids } },
      data: { priority }
    });

    res.json({ success: true, updated: ids.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk delete
router.post('/bulk/delete', authenticate, zodValidate(bulkDeleteSchema), async (req, res) => {
  try {
    const { ids } = req.body;
    
    await prisma.task.deleteMany({
      where: { id: { in: ids } }
    });

    res.json({ success: true, deleted: ids.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Advanced Filter ──────────────────────────────────────────

// Filter tasks with advanced criteria
router.post('/filter', authenticate, zodValidate(taskFilterCriteriaSchema), async (req, res) => {
  try {
    const where = buildFilterWhere(req.body.criteria, req.user.id);

    const tasks = await prisma.task.findMany({
      where,
      include: {
        subtasks: true,
        notes: { take: 3, orderBy: { createdAt: 'desc' } },
        taskTags: { include: { tag: true } },
        assignee: { select: { id: true, username: true, fullName: true, email: true } },
        createdBy: { select: { id: true, username: true, fullName: true, email: true } },
        _count: { select: { attachments: true, notes: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(tasks);
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Filter error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ── Dependencies ─────────────────────────────────────────────

// Add task dependency
router.post('/:id/dependencies', authenticate, zodValidate(taskDependencySchema), async (req, res) => {
  try {
    const taskId = parseInt(req.params.id);
    const { dependsOnTaskId, type } = req.body;

    const dependency = await DependencyService.addDependency(
      taskId,
      parseInt(dependsOnTaskId),
      type,
      req.user.id
    );

    res.status(201).json(dependency);
  } catch (error) {
    console.error('Add dependency error:', error);
    
    if (error.message.includes('circular dependency')) {
      return res.status(400).json({ error: error.message });
    }
    if (error.message.includes('already exists')) {
      return res.status(409).json({ error: error.message });
    }
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    if (error.message.includes('Invalid dependency type')) {
      return res.status(400).json({ error: error.message });
    }
    
    res.status(500).json({ error: error.message });
  }
});

// Get task dependencies
router.get('/:id/dependencies', authenticate, async (req, res) => {
  try {
    const taskId = parseInt(req.params.id);

    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const [dependencies, dependents] = await Promise.all([
      DependencyService.getDependencies(taskId),
      DependencyService.getDependents(taskId)
    ]);

    res.json({
      taskId,
      dependencies: dependencies.map(d => ({
        id: d.id,
        type: d.type,
        createdAt: d.createdAt,
        task: d.dependsOnTask
      })),
      dependents: dependents.map(d => ({
        id: d.id,
        type: d.type,
        createdAt: d.createdAt,
        task: d.task
      }))
    });
  } catch (error) {
    console.error('Get dependencies error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete task dependency
router.delete('/:id/dependencies/:depId', authenticate, async (req, res) => {
  try {
    const taskId = parseInt(req.params.id);
    const depId = parseInt(req.params.depId);

    const result = await DependencyService.removeDependency(
      taskId,
      depId,
      req.user.id
    );

    res.json(result);
  } catch (error) {
    console.error('Delete dependency error:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    if (error.message.includes('does not belong')) {
      return res.status(400).json({ error: error.message });
    }
    
    res.status(500).json({ error: error.message });
  }
});

// Get blocked tasks
router.get('/:id/blocked-tasks', authenticate, async (req, res) => {
  try {
    const taskId = parseInt(req.params.id);
    const blockedTasks = await DependencyService.getBlockedTasksByTask(taskId);

    res.json({ taskId, blockedTasks });
  } catch (error) {
    console.error('Get blocked tasks error:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    res.status(500).json({ error: error.message });
  }
});

// Calculate critical path
router.post('/critical-path', authenticate, zodValidate(criticalPathSchema), async (req, res) => {
  try {
    const { taskIds } = req.body;

    if (taskIds && !Array.isArray(taskIds)) {
      return res.status(400).json({ error: 'taskIds must be an array' });
    }

    const result = await DependencyService.calculateCriticalPath(
      taskIds ? taskIds.map(id => parseInt(id)) : null
    );

    res.json(result);
  } catch (error) {
    console.error('Calculate critical path error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ── Comments ─────────────────────────────────────────────────

// Get comments for a task
router.get('/:id/comments', authenticate, async (req, res) => {
  try {
    const taskId = parseInt(req.params.id);
    const { page = 1, limit = 20, order = 'desc' } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    if (isNaN(pageNum) || pageNum < 1) {
      return res.status(400).json({ error: 'Invalid page parameter' });
    }
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({ error: 'Invalid limit parameter (must be between 1 and 100)' });
    }
    if (order !== 'asc' && order !== 'desc') {
      return res.status(400).json({ error: 'Invalid order parameter (must be asc or desc)' });
    }

    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const skip = (pageNum - 1) * limitNum;

    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { taskId },
        include: {
          user: {
            select: { id: true, username: true, fullName: true, email: true }
          }
        },
        orderBy: { createdAt: order },
        skip,
        take: limitNum
      }),
      prisma.comment.count({ where: { taskId } })
    ]);

    const commentsWithParsedMentions = comments.map(comment => ({
      ...comment,
      mentions: JSON.parse(comment.mentions || '[]')
    }));

    const totalPages = Math.ceil(total / limitNum);

    res.json({
      data: commentsWithParsedMentions,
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
    console.error('Get comments error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Add comment to task
router.post('/:id/comments', authenticate, zodValidate(createCommentSchema), async (req, res) => {
  try {
    const taskId = parseInt(req.params.id);
    const { content, mentions } = req.body;

    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return res.status(400).json({ error: 'Comment content is required' });
    }
    if (mentions !== undefined && !Array.isArray(mentions)) {
      return res.status(400).json({ error: 'Mentions must be an array' });
    }

    const result = await addComment(taskId, content, mentions, req.user);

    if (!result) {
      return res.status(404).json({ error: 'Task not found' });
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('Add comment error:', error);
    
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    res.status(500).json({ error: error.message });
  }
});

export default router;
