import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import {
  createProjectSchema,
  updateProjectSchema,
  projectMemberSchema,
  projectTaskSchema
} from '../middleware/zodSchemas.js';

const router = Router();

/**
 * @swagger
 * /api/projects:
 *   get:
 *     summary: Get all projects the user owns or is a member of
 *     tags: [Projects]
 *     responses:
 *       200:
 *         description: List of projects with task statistics
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 allOf:
 *                   - $ref: '#/components/schemas/Project'
 *                   - type: object
 *                     properties:
 *                       stats:
 *                         type: object
 *                         properties:
 *                           total:
 *                             type: integer
 *                           pending:
 *                             type: integer
 *                           in_progress:
 *                             type: integer
 *                           completed:
 *                             type: integer
 *       500:
 *         description: Server error
 */
// Get all projects
router.get('/', authenticate, async (req, res) => {
  try {
    const projects = await prisma.project.findMany({
      where: {
        OR: [
          { ownerId: req.user.id },
          { members: { some: { userId: req.user.id } } }
        ]
      },
      include: {
        owner: { select: { id: true, username: true, fullName: true } },
        members: {
          include: {
            user: { select: { id: true, username: true, fullName: true } }
          }
        },
        _count: { select: { tasks: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    // Add task statistics
    const projectsWithStats = await Promise.all(projects.map(async (project) => {
      const taskStats = await prisma.task.groupBy({
        by: ['status'],
        where: { projectId: project.id },
        _count: true
      });

      const stats = {
        total: project._count.tasks,
        pending: 0,
        in_progress: 0,
        completed: 0
      };

      taskStats.forEach(s => {
        stats[s.status] = s._count;
      });

      return { ...project, stats };
    }));

    res.json(projectsWithStats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/projects/{id}:
 *   get:
 *     summary: Get a single project with its tasks
 *     tags: [Projects]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Project ID
 *     responses:
 *       200:
 *         description: Project details with tasks and members
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Project'
 *       404:
 *         description: Project not found
 *       500:
 *         description: Server error
 */
// Get single project with tasks
router.get('/:id', authenticate, async (req, res) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: parseInt(req.params.id) },
      include: {
        owner: { select: { id: true, username: true, fullName: true, email: true } },
        members: {
          include: {
            user: { select: { id: true, username: true, fullName: true, email: true } }
          }
        },
        tasks: {
          include: {
            assignee: { select: { id: true, username: true, fullName: true } },
            taskTags: { include: { tag: true } }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!project) {
      return res.status(404).json({ error: 'Proje bulunamadı' });
    }

    res.json(project);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/projects:
 *   post:
 *     summary: Create a new project
 *     tags: [Projects]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               color:
 *                 type: string
 *                 default: '#3B82F6'
 *               startDate:
 *                 type: string
 *                 format: date-time
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Project created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Project'
 *       400:
 *         description: Project name is required
 *       500:
 *         description: Server error
 */
// Create project
router.post('/', authenticate, zodValidate(createProjectSchema), async (req, res) => {
  try {
    const { name, description, color, startDate, endDate } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Proje adı gerekli' });
    }

    const project = await prisma.project.create({
      data: {
        name,
        description,
        color: color || '#3B82F6',
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        ownerId: req.user.id
      },
      include: {
        owner: { select: { id: true, username: true, fullName: true } }
      }
    });

    res.status(201).json(project);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/projects/{id}:
 *   put:
 *     summary: Update an existing project
 *     tags: [Projects]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Project ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               color:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [active, planning, on-hold, completed]
 *               startDate:
 *                 type: string
 *                 format: date-time
 *               endDate:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       200:
 *         description: Project updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Project'
 *       404:
 *         description: Project not found
 *       500:
 *         description: Server error
 */
// Update project
router.put('/:id', authenticate, zodValidate(updateProjectSchema), async (req, res) => {
  try {
    const { name, description, color, status, startDate, endDate } = req.body;

    const project = await prisma.project.update({
      where: { id: parseInt(req.params.id) },
      data: {
        name,
        description,
        color,
        status,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null
      },
      include: {
        owner: { select: { id: true, username: true, fullName: true } },
        _count: { select: { tasks: true } }
      }
    });

    res.json(project);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Proje bulunamadı' });
    }
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/projects/{id}:
 *   delete:
 *     summary: Delete a project (unlinks tasks first)
 *     tags: [Projects]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Project ID
 *     responses:
 *       200:
 *         description: Project deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *       404:
 *         description: Project not found
 *       500:
 *         description: Server error
 */
// Delete project
router.delete('/:id', authenticate, async (req, res) => {
  try {
    // Remove project reference from tasks first
    await prisma.task.updateMany({
      where: { projectId: parseInt(req.params.id) },
      data: { projectId: null }
    });

    await prisma.project.delete({
      where: { id: parseInt(req.params.id) }
    });

    res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Proje bulunamadı' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Add member to project
router.post('/:id/members', authenticate, zodValidate(projectMemberSchema), async (req, res) => {
  try {
    const { userId, role } = req.body;

    const member = await prisma.projectMember.create({
      data: {
        projectId: parseInt(req.params.id),
        userId: parseInt(userId),
        role: role || 'member'
      },
      include: {
        user: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });

    res.status(201).json(member);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ error: 'Kullanıcı zaten üye' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Remove member from project
router.delete('/:id/members/:userId', authenticate, async (req, res) => {
  try {
    await prisma.projectMember.delete({
      where: {
        projectId_userId: {
          projectId: parseInt(req.params.id),
          userId: parseInt(req.params.userId)
        }
      }
    });

    res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Üye bulunamadı' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Add task to project
router.post('/:id/tasks', authenticate, zodValidate(projectTaskSchema), async (req, res) => {
  try {
    const { taskId } = req.body;

    const task = await prisma.task.update({
      where: { id: parseInt(taskId) },
      data: { projectId: parseInt(req.params.id) }
    });

    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Remove task from project
router.delete('/:id/tasks/:taskId', authenticate, async (req, res) => {
  try {
    const task = await prisma.task.update({
      where: { id: parseInt(req.params.taskId) },
      data: { projectId: null }
    });

    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
