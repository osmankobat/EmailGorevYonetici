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
import userNotesRoutes from './routes/userNotes.js';
import boardsRoutes from './routes/boards.js';
import boardViewsRoutes from './routes/boardViews.js';
import boardPropertiesRoutes from './routes/boardProperties.js';
import cardsRoutes from './routes/cards.js';
import cardBlocksRoutes from './routes/cardBlocks.js';
import boardExportRoutes from './routes/boardExport.js';
import actionHistoryRoutes from './routes/actionHistory.js';
import cardCommentsRoutes from './routes/cardComments.js';
import cardAttachmentsRoutes from './routes/cardAttachments.js';
import externalApiRoutes from './routes/externalApi.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { reminderScheduler } from './services/reminderScheduler.js';
import { emailService } from './services/EmailService.js';
import TokenService from './services/TokenService.js';
import OtpService from './services/OtpService.js';
import { gmailSyncScheduler } from './services/GmailSyncScheduler.js';
import { chatSyncScheduler } from './services/ChatSyncScheduler.js';
import rateLimit from './middleware/rateLimit.js';
import { securityHeaders, xssProtection } from './middleware/security.js';
import { requestLogger } from './middleware/requestLogger.js';
import logger from './lib/logger.js';
import swaggerSpec from './lib/swagger.js';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

// A3: Environment variable validation
const requiredEnvs = ['DATABASE_URL', 'JWT_SECRET'];
for (const key of requiredEnvs) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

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
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key']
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
  message: 'Çok fazla giriş denemesi. 15 dakika sonra tekrar deneyin.',
  skip: (req) => req.method !== 'POST'
}));

app.use('/api/auth/register', rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: 'Çok fazla kayıt denemesi',
  skip: (req) => req.method !== 'POST'
}));

app.use('/api/auth/verify-otp', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Çok fazla doğrulama denemesi. 15 dakika sonra tekrar deneyin.',
  skip: (req) => req.method !== 'POST'
}));

app.use('/api/auth/resend-otp', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Çok fazla kod gönderme isteği. 15 dakika sonra tekrar deneyin.',
  skip: (req) => req.method !== 'POST'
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
app.use('/api/user-notes', userNotesRoutes);
app.use('/api/boards', boardsRoutes);
app.use('/api/boards', boardViewsRoutes);
app.use('/api/boards', boardPropertiesRoutes);
app.use('/api/boards', cardsRoutes);
app.use('/api/card-blocks', cardBlocksRoutes);
app.use('/api/boards', boardExportRoutes);
app.use('/api/boards', actionHistoryRoutes);
app.use('/api/boards', cardCommentsRoutes);
app.use('/api/boards', cardAttachmentsRoutes);

// External API (API key auth, separate rate limit)
app.use('/api/v1', rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: 'API rate limit exceeded. Max 120 requests per minute.'
}), externalApiRoutes);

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

// A1: Not Found + Error Handler (must be AFTER all routes)
app.use('/api/*', notFoundHandler);
app.use(errorHandler);

// Keep interval references for graceful shutdown
let deadlineInterval;
let tokenCleanupInterval;
let otpCleanupInterval;

const server = app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`);
  logger.info('Security: Helmet, Rate Limiting, CSRF Protection enabled');

  // Start reminder scheduler
  reminderScheduler.start();

  // Initialize email service
  emailService.initialize();

  // Start Gmail sync scheduler
  gmailSyncScheduler.start();

  // Start Chat sync scheduler (30s polling + SSE push)
  chatSyncScheduler.start();

  // Check deadline reminders every hour
  deadlineInterval = setInterval(() => emailService.checkDeadlineReminders(), 60 * 60 * 1000);

  // Cleanup expired tokens daily
  tokenCleanupInterval = setInterval(() => TokenService.cleanupExpiredTokens(), 24 * 60 * 60 * 1000);

  // Cleanup expired/used OTP codes every hour
  otpCleanupInterval = setInterval(() => OtpService.cleanupExpiredOtps(), 60 * 60 * 1000);
});

// A2: Graceful shutdown
function gracefulShutdown(signal) {
  logger.info(`${signal} received. Starting graceful shutdown...`);

  server.close(() => {
    logger.info('HTTP server closed');

    // Stop schedulers
    reminderScheduler.stop();
    gmailSyncScheduler.stop();
    chatSyncScheduler.stop();

    // Clear intervals
    clearInterval(deadlineInterval);
    clearInterval(tokenCleanupInterval);
    clearInterval(otpCleanupInterval);

    logger.info('Graceful shutdown complete');
    process.exit(0);
  });

  // Force exit after 10 seconds if graceful shutdown fails
  setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection', { reason: reason?.message || reason, stack: reason?.stack });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { message: error.message, stack: error.stack });
  gracefulShutdown('uncaughtException');
});

