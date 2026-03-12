import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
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

// Upload directory for project files
const __filename2 = fileURLToPath(import.meta.url);
const __dirname2 = path.dirname(__filename2);
const projectUploadDir = path.resolve(__dirname2, '../../uploads/projects');
if (!fs.existsSync(projectUploadDir)) {
  fs.mkdirSync(projectUploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, projectUploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB for project files
  fileFilter: (req, file, cb) => {
    cb(null, true); // Allow all file types for projects
  }
});

// Helper: log project activity
async function logProjectActivity(projectId, userId, action, details) {
  return prisma.projectActivity.create({
    data: { projectId, userId, action, details }
  });
}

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

    await logProjectActivity(project.id, req.user.id, 'created', `Proje "${name}" oluşturuldu`);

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

    await logProjectActivity(project.id, req.user.id, 'updated', `Proje güncellendi`);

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
    const projectId = parseInt(req.params.id);
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return res.status(404).json({ error: 'Proje bulunamadı' });

    // Delete project attachment files from disk
    const attachments = await prisma.projectAttachment.findMany({ where: { projectId } });
    for (const att of attachments) {
      const filePath = path.join(projectUploadDir, att.filePath);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch { /* no-op */ }
      }
    }

    // Remove project reference from tasks first
    await prisma.task.updateMany({
      where: { projectId },
      data: { projectId: null }
    });

    await prisma.project.delete({ where: { id: projectId } });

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
    const projectId = parseInt(req.params.id);

    const member = await prisma.projectMember.create({
      data: {
        projectId,
        userId: parseInt(userId),
        role: role || 'member'
      },
      include: {
        user: { select: { id: true, username: true, fullName: true, email: true } }
      }
    });

    await logProjectActivity(projectId, req.user.id, 'member_added',
      `${member.user.fullName || member.user.username} projeye eklendi`);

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
    const projectId = parseInt(req.params.id);
    const targetUserId = parseInt(req.params.userId);

    const member = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
      include: { user: { select: { fullName: true, username: true } } }
    });

    await prisma.projectMember.delete({
      where: { projectId_userId: { projectId, userId: targetUserId } }
    });

    if (member) {
      await logProjectActivity(projectId, req.user.id, 'member_removed',
        `${member.user.fullName || member.user.username} projeden çıkarıldı`);
    }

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
    const projectId = parseInt(req.params.id);

    const task = await prisma.task.update({
      where: { id: parseInt(taskId) },
      data: { projectId }
    });

    await logProjectActivity(projectId, req.user.id, 'task_added', `"${task.title}" görevi projeye eklendi`);

    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Remove task from project
router.delete('/:id/tasks/:taskId', authenticate, async (req, res) => {
  try {
    const projectId = parseInt(req.params.id);
    const task = await prisma.task.update({
      where: { id: parseInt(req.params.taskId) },
      data: { projectId: null }
    });

    await logProjectActivity(projectId, req.user.id, 'task_removed', `"${task.title}" görevi projeden çıkarıldı`);

    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Project File Attachments ─────────────────────────────────

// Get project attachments
router.get('/:id/attachments', authenticate, async (req, res) => {
  try {
    const attachments = await prisma.projectAttachment.findMany({
      where: { projectId: parseInt(req.params.id) },
      include: {
        uploadedBy: { select: { id: true, username: true, fullName: true } }
      },
      orderBy: { uploadedAt: 'desc' }
    });
    res.json(attachments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload project attachment
router.post('/:id/attachments', authenticate, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Dosya gerekli' });
    }

    const projectId = parseInt(req.params.id);

    const attachment = await prisma.projectAttachment.create({
      data: {
        projectId,
        filename: req.file.originalname,
        filePath: req.file.filename,
        fileSize: req.file.size,
        fileType: req.file.mimetype,
        uploadedById: req.user.id,
        description: req.body.description || ''
      },
      include: {
        uploadedBy: { select: { id: true, username: true, fullName: true } }
      }
    });

    await logProjectActivity(projectId, req.user.id, 'file_uploaded',
      `"${req.file.originalname}" dosyası yüklendi`);

    res.status(201).json(attachment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Download project attachment
router.get('/attachments/download/:attachId', authenticate, async (req, res) => {
  try {
    const attachment = await prisma.projectAttachment.findUnique({
      where: { id: parseInt(req.params.attachId) }
    });

    if (!attachment) {
      return res.status(404).json({ error: 'Dosya bulunamadı' });
    }

    const filePath = path.join(projectUploadDir, attachment.filePath);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Dosya bulunamadı' });
    }

    // Safe Content-Disposition header
    const asciiName = attachment.filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    const encodedName = encodeURIComponent(attachment.filename.replace(/"/g, '')).replace(/'/g, '%27');
    res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`);

    res.download(filePath, attachment.filename);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete project attachment
router.delete('/:id/attachments/:attachId', authenticate, async (req, res) => {
  try {
    const projectId = parseInt(req.params.id);
    const attachment = await prisma.projectAttachment.findUnique({
      where: { id: parseInt(req.params.attachId) }
    });

    if (!attachment) {
      return res.status(404).json({ error: 'Dosya bulunamadı' });
    }

    // Delete file from disk
    const filePath = path.join(projectUploadDir, attachment.filePath);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { /* no-op */ }
    }

    await prisma.projectAttachment.delete({ where: { id: attachment.id } });

    await logProjectActivity(projectId, req.user.id, 'file_deleted',
      `"${attachment.filename}" dosyası silindi`);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Project Activity Log ─────────────────────────────────────

// Get project activity log
router.get('/:id/activities', authenticate, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const activities = await prisma.projectActivity.findMany({
      where: { projectId: parseInt(req.params.id) },
      include: {
        user: { select: { id: true, username: true, fullName: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    res.json(activities);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Post manual activity note
router.post('/:id/activities', authenticate, async (req, res) => {
  try {
    const { details } = req.body;
    if (!details?.trim()) {
      return res.status(400).json({ error: 'Açıklama gerekli' });
    }

    const activity = await prisma.projectActivity.create({
      data: {
        projectId: parseInt(req.params.id),
        userId: req.user.id,
        action: 'note',
        details: details.trim()
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } }
      }
    });

    res.status(201).json(activity);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
