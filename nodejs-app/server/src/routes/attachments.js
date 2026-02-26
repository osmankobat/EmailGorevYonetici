import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Upload directory - use absolute path relative to server root
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.png', '.jpg', '.jpeg', '.gif', '.txt', '.zip', '.sql', '.csv', '.json', '.xml', '.rar', '.7z'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Desteklenmeyen dosya türü'));
    }
  }
});

// Get attachments for a task
router.get('/task/:taskId', authenticate, async (req, res) => {
  try {
    const attachments = await prisma.taskAttachment.findMany({
      where: { taskId: parseInt(req.params.taskId) },
      orderBy: { uploadedAt: 'desc' }
    });
    res.json(attachments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload attachment
router.post('/task/:taskId', authenticate, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Dosya gerekli' });
    }

    const attachment = await prisma.taskAttachment.create({
      data: {
        taskId: parseInt(req.params.taskId),
        filename: req.file.originalname,
        filePath: req.file.filename,
        fileSize: req.file.size,
        fileType: req.file.mimetype,
        uploadedBy: req.user.email,
        description: req.body.description || ''
      }
    });

    res.status(201).json(attachment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Download attachment
router.get('/download/:id', authenticate, async (req, res) => {
  try {
    const attachment = await prisma.taskAttachment.findUnique({
      where: { id: parseInt(req.params.id) }
    });

    if (!attachment) {
      return res.status(404).json({ error: 'Dosya bulunamadı' });
    }

    const filePath = path.join(uploadDir, attachment.filePath);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Dosya bulunamadı' });
    }

    res.download(filePath, attachment.filename);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete attachment
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const attachment = await prisma.taskAttachment.findUnique({
      where: { id: parseInt(req.params.id) }
    });

    if (!attachment) {
      return res.status(404).json({ error: 'Dosya bulunamadı' });
    }

    // Delete file
    const filePath = path.join(uploadDir, attachment.filePath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Delete record
    await prisma.taskAttachment.delete({ where: { id: parseInt(req.params.id) } });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
