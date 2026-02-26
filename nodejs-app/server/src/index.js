import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import authRoutes from './routes/auth.js';
import taskRoutes from './routes/tasks.js';
import gmailRoutes from './routes/gmail.js';
import webhookRoutes from './routes/webhook.js';
import statsRoutes from './routes/stats.js';
import timeEntriesRoutes from './routes/timeEntries.js';
import remindersRoutes from './routes/reminders.js';
import notificationsRoutes from './routes/notifications.js';
import attachmentsRoutes from './routes/attachments.js';
import tagsRoutes from './routes/tags.js';
import exportRoutes from './routes/export.js';
import templatesRoutes from './routes/templates.js';
import recurringRoutes from './routes/recurring.js';
import activityRoutes from './routes/activity.js';
import dashboardsRoutes from './routes/dashboards.js';
import filtersRoutes from './routes/filters.js';
import commentsRoutes from './routes/comments.js';
import reportsRoutes from './routes/reports.js';
import usersRoutes from './routes/users.js';
import projectsRoutes from './routes/projects.js';
import gamificationRoutes from './routes/gamification.js';
import googleChatRoutes from './routes/googleChat.js';
import { reminderScheduler } from './services/reminderScheduler.js';
import { emailService } from './services/EmailService.js';
import TokenService from './services/TokenService.js';
import OtpService from './services/OtpService.js';
import { gmailSyncScheduler } from './services/GmailSyncScheduler.js';
import rateLimit from './middleware/rateLimit.js';
import { securityHeaders, xssProtection } from './middleware/security.js';
import { requestLogger } from './middleware/requestLogger.js';
import logger from './lib/logger.js';
import swaggerSpec from './lib/swagger.js';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// CORS - strict configuration (MUST be before rate limiting)
const allowedOrigins = process.env.NODE_ENV === 'production'
  ? [process.env.FRONTEND_URL]
  : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175',
     'http://172.20.100.99:5173', 'http://172.20.100.99:5174', 'http://172.20.100.99:5175'];

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('CORS policy violation'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
    }
  }
}));

app.use(securityHeaders);
app.use(xssProtection);

// Stricter rate limit for auth endpoints (must be before global limiter)
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 30,
  message: 'Çok fazla giriş denemesi. 15 dakika sonra tekrar deneyin.'
}));

app.use('/api/auth/register', rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: 'Çok fazla kayıt denemesi'
}));

app.use('/api/auth/verify-otp', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Çok fazla doğrulama denemesi. 15 dakika sonra tekrar deneyin.'
}));

app.use('/api/auth/resend-otp', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Çok fazla kod gönderme isteği. 15 dakika sonra tekrar deneyin.'
}));

// Rate limiting - global
app.use(rateLimit({
  windowMs: 60 * 1000, // 1 min
  max: 500,
  message: 'Çok fazla istek gönderildi'
}));

app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));

// Ensure UTF-8 charset in all JSON responses
app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return originalJson(body);
  };
  next();
});

// Request logging middleware
app.use(requestLogger);

// Static files for uploads
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/gmail', gmailRoutes);
app.use('/api/webhook', webhookRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/time-entries', timeEntriesRoutes);
app.use('/api/reminders', remindersRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/attachments', attachmentsRoutes);
app.use('/api/tags', tagsRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/templates', templatesRoutes);
app.use('/api/recurring', recurringRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/dashboards', dashboardsRoutes);
app.use('/api/filters', filtersRoutes);
app.use('/api/comments', commentsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/gamification', gamificationRoutes);
app.use('/api/google-chat', googleChatRoutes);

// Swagger API docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Email Task Manager API Docs'
}));
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`);
  logger.info('Security: Helmet, Rate Limiting, CSRF Protection enabled');

  // Start reminder scheduler
  reminderScheduler.start();

  // Initialize email service
  emailService.initialize();

  // Start Gmail sync scheduler
  gmailSyncScheduler.start();

  // Check deadline reminders every hour
  setInterval(() => emailService.checkDeadlineReminders(), 60 * 60 * 1000);

  // Cleanup expired tokens daily
  setInterval(() => TokenService.cleanupExpiredTokens(), 24 * 60 * 60 * 1000);

  // Cleanup expired/used OTP codes every hour
  setInterval(() => OtpService.cleanupExpiredOtps(), 60 * 60 * 1000);
});

