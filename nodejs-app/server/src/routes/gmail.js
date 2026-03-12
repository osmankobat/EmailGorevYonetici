import { Router } from 'express';
import { google } from 'googleapis';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { analyzeEmailForTasks } from '../services/aiAnalyzer.js';
import logger from '../lib/logger.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const router = Router();

// File upload setup for Gmail attachments
const __filename_gmail = fileURLToPath(import.meta.url);
const __dirname_gmail = path.dirname(__filename_gmail);
const gmailUploadDir = path.resolve(__dirname_gmail, '../../uploads/gmail');
if (!fs.existsSync(gmailUploadDir)) {
  fs.mkdirSync(gmailUploadDir, { recursive: true });
}

const gmailUpload = multer({
  dest: gmailUploadDir,
  limits: { fileSize: 25 * 1024 * 1024 } // 25MB Gmail limit
});

// Create per-request OAuth2 client (avoids shared state concurrency bugs)
function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI
  );
}

// Express qs parser + karakterini boşluğa çevirir ve Google auth code'unu bozar.
// Ham URL'den code parametresini decodeURIComponent ile çıkararak bu sorunu önleriz.
function getRawCodeFromUrl(req) {
  const queryString = (req.originalUrl || '').split('?')[1] || '';
  const match = queryString.match(/(?:^|&)code=([^&]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function parseUserIdFromState(state) {
  if (typeof state !== 'string') return null;
  const normalized = state.trim();
  if (!/^\d+$/.test(normalized)) return null;

  const userId = Number.parseInt(normalized, 10);
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

function isOAuthInvalidGrant(error) {
  const status = error?.code || error?.response?.status;
  const responseError = error?.response?.data?.error;
  const responseErrorText = typeof responseError === 'string'
    ? responseError
    : responseError?.message || '';
  const msg = [
    error?.message || '',
    responseErrorText,
    error?.response?.data?.error_description || ''
  ]
    .join(' ')
    .toLowerCase();

  return status === 401 || msg.includes('invalid_grant');
}

function mapOAuthCallbackError(error) {
  if (isOAuthInvalidGrant(error)) {
    return 'oauth_invalid_grant';
  }

  const responseError = error?.response?.data?.error;
  if (typeof responseError === 'string' && responseError.trim()) {
    return responseError.trim().toLowerCase();
  }

  return 'oauth_callback_failed';
}

function redirectGmailOAuthError(res, frontendUrl, errorCode) {
  const safeCode = encodeURIComponent(errorCode || 'oauth_callback_failed');
  return res.redirect(`${frontendUrl}/settings?gmail=error&message=${safeCode}`);
}

// Shared sync logic used by both manual sync and scheduler
export async function performSync(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user?.googleCredentials) {
    throw new Error('Gmail baglantisi gerekli');
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials(JSON.parse(user.googleCredentials));

  // Handle token refresh
  oauth2Client.on('tokens', async (tokens) => {
    const current = JSON.parse(user.googleCredentials);
    const updated = { ...current, ...tokens };
    await prisma.user.update({
      where: { id: userId },
      data: { googleCredentials: JSON.stringify(updated) }
    });
  });

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

  const syncRecord = await prisma.emailSync.create({
    data: { userId, status: 'in_progress', emailsProcessed: 0, tasksCreated: 0 }
  });

  try {
    const response = await gmail.users.messages.list({
      userId: 'me',
      maxResults: 20,
      q: 'is:unread -category:promotions -category:social'
    });

    const messages = response.data.messages || [];
    const tasks = [];

    for (const msg of messages.slice(0, 10)) {
      const email = await gmail.users.messages.get({ userId: 'me', id: msg.id });
      const headers = email.data.payload.headers;

      const subject = headers.find(h => h.name === 'Subject')?.value || '';
      const from = headers.find(h => h.name === 'From')?.value || '';
      const body = getEmailBody(email.data.payload);

      const existing = await prisma.task.findUnique({ where: { emailId: msg.id } });
      if (existing) continue;

      // autoTaskCreation kapaliysa bu emaili atla (AI analizi yapma, task olusturma)
      if (!user.gmailAutoTaskCreation) continue;

      const analysis = await analyzeEmailForTasks({ subject, from, body });

      if (analysis.isTask) {
        const task = await prisma.task.create({
          data: {
            title: analysis.title || subject,
            description: analysis.description || body.substring(0, 500),
            emailSubject: subject,
            emailFrom: from,
            emailId: msg.id,
            priority: analysis.priority || 'medium',
            category: analysis.category || 'general',
            dueDate: analysis.dueDate ? new Date(analysis.dueDate) : null,
            confidence: analysis.confidence || 0.5,
            tags: JSON.stringify(analysis.tags || []),
            assigneeId: userId,
            createdById: userId,
            startDate: new Date(),
            source: 'email'
          }
        });
        tasks.push(task);

        // In-app notification for email-created task
        await prisma.notification.create({
          data: {
            userId,
            type: 'task_created',
            taskId: task.id,
            message: `E-postadan yeni görev oluşturuldu: "${task.title}"`
          }
        });
        const { sseManager } = await import('../services/sseManager.js');
        sseManager.broadcast(userId, {
          type: 'notification',
          payload: {
            type: 'task_created',
            taskId: task.id,
            message: `E-postadan yeni görev oluşturuldu: "${task.title}"`
          }
        });
      }
    }

    await prisma.emailSync.update({
      where: { id: syncRecord.id },
      data: {
        emailsProcessed: messages.length,
        tasksCreated: tasks.length,
        status: 'success'
      }
    });

    return { synced: tasks.length, tasks, emailsProcessed: messages.length };
  } catch (error) {
    await prisma.emailSync.update({
      where: { id: syncRecord.id },
      data: { status: 'error', errorMessage: error.message }
    });

    // If token is invalid, clean up credentials
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: userId },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
    }

    throw error;
  }
}

function getEmailBody(payload) {
  return extractMessageDetails(payload).body;
}

function decodeBase64Url(data) {
  if (!data || typeof data !== 'string') return '';
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf-8');
}

function encodeBase64Url(value) {
  return Buffer
    .from(value, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildRawMimeMessage({ from, to, cc, bcc, subject, html, inReplyTo, references }) {
  const mimeLines = [
    `From: ${from}`,
    `To: ${to}`,
  ];
  if (cc) mimeLines.push(`Cc: ${cc}`);
  if (bcc) mimeLines.push(`Bcc: ${bcc}`);
  mimeLines.push(`Subject: ${subject}`);
  if (inReplyTo) mimeLines.push(`In-Reply-To: ${inReplyTo}`);
  if (references) mimeLines.push(`References: ${references}`);
  mimeLines.push(
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    html
  );

  return encodeBase64Url(mimeLines.join('\r\n'));
}

function buildRawMimeWithAttachments({ from, to, cc, bcc, subject, html, attachments = [], inReplyTo, references }) {
  if (!attachments || attachments.length === 0) {
    return buildRawMimeMessage({ from, to, cc, bcc, subject, html, inReplyTo, references });
  }

  const boundary = `boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const parts = [];

  parts.push(`From: ${from}`, `To: ${to}`);
  if (cc) parts.push(`Cc: ${cc}`);
  if (bcc) parts.push(`Bcc: ${bcc}`);
  parts.push(`Subject: ${subject}`);
  if (inReplyTo) parts.push(`In-Reply-To: ${inReplyTo}`);
  if (references) parts.push(`References: ${references}`);
  parts.push(
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    html
  );

  for (const att of attachments) {
    const fileContent = fs.readFileSync(att.path);
    const base64Content = fileContent.toString('base64');
    const safeName = att.originalname.replace(/"/g, '');

    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.mimetype || 'application/octet-stream'}; name="${safeName}"`,
      `Content-Disposition: attachment; filename="${safeName}"`,
      'Content-Transfer-Encoding: base64',
      '',
      base64Content
    );
  }

  parts.push(`--${boundary}--`);

  return encodeBase64Url(parts.join('\r\n'));
}

function walkParts(part, visitor) {
  if (!part) return;
  visitor(part);
  if (Array.isArray(part.parts)) {
    part.parts.forEach((child) => walkParts(child, visitor));
  }
}

function findHeader(headers = [], name = '') {
  return headers.find((h) => String(h?.name || '').toLowerCase() === name.toLowerCase())?.value || null;
}

function extractMessageDetails(payload = {}) {
  let plainText = '';
  let htmlText = '';
  const attachments = [];
  const inlineImages = [];

  walkParts(payload, (part) => {
    const mimeType = part?.mimeType || '';
    const bodyData = part?.body?.data;
    const attachmentId = part?.body?.attachmentId || null;
    const size = part?.body?.size || 0;
    const headers = Array.isArray(part?.headers) ? part.headers : [];
    const contentDisposition = findHeader(headers, 'Content-Disposition') || '';
    const contentIdRaw = findHeader(headers, 'Content-ID');
    const contentId = contentIdRaw ? contentIdRaw.replace(/[<>]/g, '') : null;
    const isInline = /inline/i.test(contentDisposition) || (!!contentId && mimeType.startsWith('image/'));

    if (mimeType === 'text/plain' && bodyData && !plainText) {
      plainText = decodeBase64Url(bodyData);
    }

    if (mimeType === 'text/html' && bodyData && !htmlText) {
      htmlText = decodeBase64Url(bodyData);
    }

    if (attachmentId) {
      // Resolve filename: part.filename → Content-Disposition → Content-Type name → fallback
      let filename = part?.filename || '';
      if (!filename) {
        const cdMatch = contentDisposition.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i);
        if (cdMatch) {
          filename = decodeURIComponent(cdMatch[1].replace(/"/g, ''));
        }
      }
      if (!filename) {
        const ct = findHeader(headers, 'Content-Type') || '';
        const nameMatch = ct.match(/name\s*=\s*"?([^";]+)/i);
        if (nameMatch) {
          filename = decodeURIComponent(nameMatch[1].replace(/"/g, ''));
        }
      }
      if (!filename) {
        const ext = mimeType.split('/')[1]?.split(';')[0] || 'bin';
        filename = `dosya.${ext}`;
      }

      const attachment = {
        id: attachmentId,
        filename,
        mimeType: mimeType || 'application/octet-stream',
        size,
        partId: part?.partId || null,
        contentId,
        inline: !!isInline
      };

      attachments.push(attachment);
      if (attachment.inline && attachment.mimeType.startsWith('image/')) {
        inlineImages.push(attachment);
      }
    }
  });

  if (!plainText && payload?.body?.data) {
    plainText = decodeBase64Url(payload.body.data);
  }

  return {
    body: plainText || htmlText || '',
    htmlBody: htmlText || '',
    attachments,
    inlineImages
  };
}

function findPartByAttachmentId(payload = {}, attachmentId) {
  let found = null;
  walkParts(payload, (part) => {
    if (found) return;
    if (part?.body?.attachmentId === attachmentId) {
      found = part;
    }
  });
  return found;
}

async function createAuthenticatedGmailClient(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user?.googleCredentials) {
    const err = new Error('Gmail baglantisi gerekli');
    err.statusCode = 400;
    throw err;
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials(JSON.parse(user.googleCredentials));

  oauth2Client.on('tokens', async (tokens) => {
    const current = JSON.parse(user.googleCredentials);
    const updated = { ...current, ...tokens };
    await prisma.user.update({
      where: { id: userId },
      data: { googleCredentials: JSON.stringify(updated) }
    });
  });

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  return { gmail, user };
}

/**
 * @swagger
 * /api/gmail/auth-url:
 *   get:
 *     summary: Get Google OAuth URL to connect Gmail
 *     tags: [Gmail]
 *     responses:
 *       200:
 *         description: OAuth authorization URL
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 url:
 *                   type: string
 *                   format: uri
 *       500:
 *         description: Server error
 */
// Get OAuth URL
router.get('/auth-url', authenticate, (req, res) => {
  const oauth2Client = createOAuth2Client();
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.modify'
    ],
    state: String(req.user.id)
  });
  res.json({ url });
});

/**
 * @swagger
 * /api/gmail/callback:
 *   get:
 *     summary: OAuth callback handler for Gmail authentication
 *     tags: [Gmail]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: OAuth authorization code
 *       - in: query
 *         name: state
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID passed as state parameter
 *     responses:
 *       302:
 *         description: Redirects to frontend settings page with connection status
 */
// OAuth callback
router.get('/callback', async (req, res) => {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  let userId = null;

  try {
    // Express qs parser + karakterini boşluğa çevirir, code bozulur.
    // Ham URL'den code'u çıkarıyoruz.
    const code = getRawCodeFromUrl(req);
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';

    userId = parseUserIdFromState(state);

    if (!userId) {
      return redirectGmailOAuthError(res, frontendUrl, 'invalid_state');
    }

    if (oauthError) {
      return redirectGmailOAuthError(res, frontendUrl, oauthError.toLowerCase());
    }

    if (!code) {
      return redirectGmailOAuthError(res, frontendUrl, 'missing_code');
    }

    const oauth2Client = createOAuth2Client();

    logger.info('Gmail token exchange started', {
      redirectUri: process.env.GMAIL_REDIRECT_URI,
      clientIdPrefix: process.env.GMAIL_CLIENT_ID?.substring(0, 20),
      codeLength: code.length
    });

    const { tokens } = await oauth2Client.getToken(code);

    logger.info('Gmail token exchange successful', {
      hasAccessToken: !!tokens.access_token,
      hasRefreshToken: !!tokens.refresh_token
    });

    await prisma.user.update({
      where: { id: userId },
      data: {
        googleCredentials: JSON.stringify(tokens),
        gmailConnectedAt: new Date()
      }
    });

    res.redirect(`${frontendUrl}/settings?gmail=connected`);
  } catch (error) {
    logger.error('Gmail OAuth callback error', {
      message: error?.message,
      code: error?.code,
      responseStatus: error?.response?.status,
      responseData: error?.response?.data,
      errorDescription: error?.response?.data?.error_description,
      errorType: error?.response?.data?.error
    });

    const errorCode = mapOAuthCallbackError(error);

    // invalid_grant durumunda: sadece kullanıcının halihazırda geçerli credentials'ı
    // YOKSA sil. Eğer zaten bağlıysa (code reuse/browser refresh), credentials'a dokunma.
    if (errorCode === 'oauth_invalid_grant' && userId) {
      const existingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { googleCredentials: true, gmailConnectedAt: true }
      }).catch(() => null);

      if (existingUser?.googleCredentials && existingUser?.gmailConnectedAt) {
        // Kullanıcı zaten bağlı - muhtemelen browser refresh/back. Credentials'a dokunma.
        logger.info(`Gmail callback: ignoring invalid_grant for already-connected user ${userId} (likely browser refresh)`);
        return res.redirect(`${frontendUrl}/settings?gmail=connected`);
      }

      // Kullanıcı bağlı değilse, temizle
      await prisma.user.update({
        where: { id: userId },
        data: {
          googleCredentials: null,
          gmailConnectedAt: null,
          gmailAutoSync: false
        }
      }).catch(() => {});
    }

    logger.error('Gmail callback error', { errorCode, detail: error?.response?.data || error?.message });
    return redirectGmailOAuthError(res, frontendUrl, errorCode);
  }
});

/**
 * @swagger
 * /api/gmail/sync:
 *   post:
 *     summary: Sync Gmail emails and create tasks from unread messages
 *     tags: [Gmail]
 *     responses:
 *       200:
 *         description: Sync completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 synced:
 *                   type: integer
 *                   description: Number of tasks created
 *                 emailsProcessed:
 *                   type: integer
 *                   description: Number of emails processed
 *                 tasks:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Task'
 *       500:
 *         description: Server error
 */
// Fetch emails and create tasks
router.post('/sync', authenticate, async (req, res) => {
  try {
    const result = await performSync(req.user.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// List recent Gmail messages for manual task creation
router.get('/messages', authenticate, async (req, res) => {
  try {
    const maxResults = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const query = typeof req.query.q === 'string' && req.query.q.trim()
      ? req.query.q.trim()
      : 'in:inbox';
    const pageToken = typeof req.query.pageToken === 'string' && req.query.pageToken.trim()
      ? req.query.pageToken.trim()
      : undefined;

    const { gmail, user } = await createAuthenticatedGmailClient(req.user.id);

    const listResponse = await gmail.users.messages.list({
      userId: 'me',
      maxResults,
      q: query,
      pageToken
    });

    const messageRefs = listResponse.data.messages || [];

    if (messageRefs.length === 0) {
      return res.json({ messages: [], nextPageToken: null });
    }

    const detailed = await Promise.all(
      messageRefs.map(async (ref) => gmail.users.messages.get({ userId: 'me', id: ref.id }))
    );

    const ids = detailed.map((item) => item.data.id).filter(Boolean);
    const existingTasks = await prisma.task.findMany({
      where: {
        assigneeId: req.user.id,
        emailId: { in: ids }
      },
      select: { id: true, emailId: true, title: true, status: true }
    });

    const taskByEmailId = new Map(existingTasks.map((task) => [task.emailId, task]));

    const messages = detailed.map((item) => {
      const payload = item.data.payload || {};
      const headers = payload.headers || [];
      const subject = headers.find((h) => h.name === 'Subject')?.value || '(Konu yok)';
      const from = headers.find((h) => h.name === 'From')?.value || 'Bilinmiyor';
      const dateHeader = headers.find((h) => h.name === 'Date')?.value || null;
      const messageDetails = extractMessageDetails(payload);
      const body = messageDetails.body;
      const relatedTask = taskByEmailId.get(item.data.id) || null;
      const attachments = messageDetails.attachments.map((attachment) => ({
        ...attachment,
        downloadUrl: `/api/gmail/messages/${item.data.id}/attachments/${attachment.id}?fn=${encodeURIComponent(attachment.filename)}`
      }));
      const inlineImages = messageDetails.inlineImages.map((image) => ({
        ...image,
        downloadUrl: `/api/gmail/messages/${item.data.id}/attachments/${image.id}?fn=${encodeURIComponent(image.filename)}`
      }));

      const to = findHeader(headers, 'To') || '';
      const cc = findHeader(headers, 'Cc') || '';

      return {
        id: item.data.id,
        threadId: item.data.threadId || null,
        subject,
        from,
        to,
        cc,
        snippet: item.data.snippet || '',
        htmlBody: messageDetails.htmlBody || '',
        body: body ? body.substring(0, 2000) : '',
        internalDate: item.data.internalDate ? new Date(parseInt(item.data.internalDate, 10)).toISOString() : null,
        headerDate: dateHeader,
        taskCreated: !!relatedTask,
        task: relatedTask,
        isUnread: Array.isArray(item.data.labelIds) ? item.data.labelIds.includes('UNREAD') : false,
        me: user.email,
        attachments,
        inlineImages
      };
    });

    res.json({
      messages,
      nextPageToken: listResponse.data.nextPageToken || null
    });
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }

    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Download Gmail attachment or inline image
router.get('/messages/:id/attachments/:attachmentId', authenticate, async (req, res) => {
  try {
    const messageId = req.params.id;
    const attachmentId = req.params.attachmentId;
    const { gmail } = await createAuthenticatedGmailClient(req.user.id);

    const [attachmentResponse, messageResponse] = await Promise.all([
      gmail.users.messages.attachments.get({
        userId: 'me',
        messageId,
        id: attachmentId
      }),
      gmail.users.messages.get({
        userId: 'me',
        id: messageId,
        format: 'full'
      })
    ]);

    const rawData = attachmentResponse?.data?.data;
    if (!rawData) {
      return res.status(404).json({ error: 'Ek bulunamadi' });
    }

    const payload = messageResponse?.data?.payload || {};
    let part = findPartByAttachmentId(payload, attachmentId);

    // Gmail API can return different attachmentIds across API calls.
    // If exact match fails, try to find the part by index or use the only attachment.
    if (!part) {
      const allAttachmentParts = [];
      walkParts(payload, (p) => {
        if (p?.body?.attachmentId) {
          allAttachmentParts.push(p);
        }
      });
      if (allAttachmentParts.length === 1) {
        part = allAttachmentParts[0];
      }
    }

    const mimeType = part?.mimeType || 'application/octet-stream';

    // Resolve filename: part.filename → part headers → query param fallback
    let filename = part?.filename || '';
    if (!filename && part?.headers) {
      const contentDisp = findHeader(part.headers, 'Content-Disposition') || '';
      const filenameMatch = contentDisp.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i);
      if (filenameMatch) {
        filename = decodeURIComponent(filenameMatch[1].replace(/"/g, ''));
      }
    }
    if (!filename && part?.headers) {
      const contentType = findHeader(part.headers, 'Content-Type') || '';
      const nameMatch = contentType.match(/name\s*=\s*"?([^";]+)/i);
      if (nameMatch) {
        filename = decodeURIComponent(nameMatch[1].replace(/"/g, ''));
      }
    }
    // Fallback: use filename from query param (set during listing)
    if (!filename && req.query.fn) {
      filename = req.query.fn;
    }
    if (!filename) {
      const ext = mimeType.split('/')[1]?.split(';')[0] || 'bin';
      filename = `dosya.${ext}`;
    }

    const disposition = mimeType.startsWith('image/') ? 'inline' : 'attachment';
    // Strip non-ASCII characters for the basic filename (HTTP headers only allow ASCII)
    const safeFilename = filename.replace(/"/g, '').replace(/[^\x20-\x7E]/g, '_');
    const encodedFilename = encodeURIComponent(filename.replace(/"/g, '')).replace(/'/g, '%27');

    const normalized = rawData.replace(/-/g, '+').replace(/_/g, '/');
    const fileBuffer = Buffer.from(normalized, 'base64');

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition',
      `${disposition}; filename="${safeFilename}"; filename*=UTF-8''${encodedFilename}`);
    res.send(fileBuffer);
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }

    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Manual create task from Gmail message
router.post('/messages/:id/create-task', authenticate, async (req, res) => {
  try {
    const messageId = req.params.id;
    const customTitle = req.body?.title?.trim();
    const customDescription = req.body?.description?.trim();
    const priority = req.body?.priority || 'medium';

    const existing = await prisma.task.findFirst({
      where: { assigneeId: req.user.id, emailId: messageId }
    });

    if (existing) {
      return res.status(400).json({ error: 'Bu e-postadan zaten gorev olusturulmus', task: existing });
    }

    const { gmail } = await createAuthenticatedGmailClient(req.user.id);

    const email = await gmail.users.messages.get({ userId: 'me', id: messageId });
    const payload = email.data.payload || {};
    const headers = payload.headers || [];

    const subject = headers.find((h) => h.name === 'Subject')?.value || '(Konu yok)';
    const from = headers.find((h) => h.name === 'From')?.value || 'Bilinmiyor';
    const body = getEmailBody(payload);
    const fallbackText = body || email.data.snippet || '';

    const task = await prisma.task.create({
      data: {
        title: customTitle || subject,
        description: customDescription || fallbackText.substring(0, 1000),
        emailSubject: subject,
        emailFrom: from,
        emailId: messageId,
        priority,
        category: 'general',
        confidence: 0.6,
        tags: JSON.stringify(['gmail-manual']),
        assigneeId: req.user.id,
        createdById: req.user.id,
        startDate: new Date(),
        source: 'email'
      }
    });

    res.status(201).json({ task });
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }

    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Get Gmail connection status
router.get('/status', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        googleCredentials: true,
        gmailConnectedAt: true,
        gmailAutoSync: true,
        gmailSyncInterval: true,
        gmailAutoTaskCreation: true
      }
    });

    const recentSyncs = await prisma.emailSync.findMany({
      where: { userId: req.user.id },
      orderBy: { syncedAt: 'desc' },
      take: 10
    });

    res.json({
      connected: !!user.googleCredentials,
      connectedAt: user.gmailConnectedAt,
      autoSync: user.gmailAutoSync,
      syncInterval: user.gmailSyncInterval,
      autoTaskCreation: user.gmailAutoTaskCreation,
      recentSyncs
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Gmail profile/signature for composer
router.get('/profile', authenticate, async (req, res) => {
  try {
    const { gmail } = await createAuthenticatedGmailClient(req.user.id);

    const profileResponse = await gmail.users.getProfile({ userId: 'me' });
    const profileEmail = profileResponse?.data?.emailAddress || req.user.email;

    let signatureHtml = '';
    let canReadSignature = true;

    try {
      const sendAsResponse = await gmail.users.settings.sendAs.list({ userId: 'me' });
      const sendAsList = sendAsResponse?.data?.sendAs || [];
      const primary = sendAsList.find((item) => item.isPrimary) || sendAsList[0] || null;
      signatureHtml = primary?.signature || '';
    } catch {
      canReadSignature = false;
      signatureHtml = '';
    }

    res.json({
      emailAddress: profileEmail,
      signatureHtml,
      canReadSignature
    });
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }

    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Send mail from Gmail account (supports signature + attachments)
router.post('/send', authenticate, (req, res, next) => {
  gmailUpload.array('attachments', 10)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const to = req.body?.to?.trim();
    const cc = req.body?.cc?.trim() || '';
    const bcc = req.body?.bcc?.trim() || '';
    const subject = req.body?.subject?.trim() || '(Konu yok)';
    const body = req.body?.body?.trim() || '';
    const includeSignature = req.body?.includeSignature !== 'false' && req.body?.includeSignature !== false;
    const manualSignatureHtml = typeof req.body?.signatureHtml === 'string' ? req.body.signatureHtml : '';

    if (!to) {
      return res.status(400).json({ error: 'Alici e-posta gerekli' });
    }

    const { gmail } = await createAuthenticatedGmailClient(req.user.id);
    const profileResponse = await gmail.users.getProfile({ userId: 'me' });
    const fromEmail = profileResponse?.data?.emailAddress || req.user.email;

    let signatureHtml = '';
    if (includeSignature) {
      if (manualSignatureHtml.trim()) {
        signatureHtml = manualSignatureHtml;
      } else {
        try {
          const sendAsResponse = await gmail.users.settings.sendAs.list({ userId: 'me' });
          const sendAsList = sendAsResponse?.data?.sendAs || [];
          const primary = sendAsList.find((item) => item.isPrimary) || sendAsList[0] || null;
          signatureHtml = primary?.signature || '';
        } catch {
          signatureHtml = '';
        }
      }
    }

    const escapedBody = escapeHtml(body).replace(/\n/g, '<br/>');
    const html = signatureHtml
      ? `${escapedBody}<br/><br/>${signatureHtml}`
      : escapedBody;

    const raw = buildRawMimeWithAttachments({
      from: fromEmail,
      to,
      cc,
      bcc,
      subject,
      html,
      attachments: req.files || []
    });

    const sendResponse = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw }
    });

    // Cleanup uploaded files
    if (req.files) {
      for (const f of req.files) {
        try { fs.unlinkSync(f.path); } catch {}
      }
    }

    res.status(201).json({
      success: true,
      messageId: sendResponse?.data?.id || null,
      threadId: sendResponse?.data?.threadId || null,
      from: fromEmail,
      to,
      subject,
      signatureUsed: !!signatureHtml
    });
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }

    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Reply to a Gmail message
router.post('/reply', authenticate, (req, res, next) => {
  gmailUpload.array('attachments', 10)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const messageId = req.body?.messageId?.trim();
    const threadId = req.body?.threadId?.trim();
    const to = req.body?.to?.trim();
    const cc = req.body?.cc?.trim() || '';
    const bcc = req.body?.bcc?.trim() || '';
    const subject = req.body?.subject?.trim() || '';
    const body = req.body?.body?.trim() || '';
    const replyAll = req.body?.replyAll === 'true' || req.body?.replyAll === true;
    const includeSignature = req.body?.includeSignature !== 'false' && req.body?.includeSignature !== false;
    const manualSignatureHtml = typeof req.body?.signatureHtml === 'string' ? req.body.signatureHtml : '';

    if (!messageId || !to) {
      return res.status(400).json({ error: 'messageId ve alici gerekli' });
    }

    const { gmail } = await createAuthenticatedGmailClient(req.user.id);
    const profileResponse = await gmail.users.getProfile({ userId: 'me' });
    const fromEmail = profileResponse?.data?.emailAddress || req.user.email;

    // Get original message for headers
    const originalMsg = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
    const origHeaders = originalMsg.data.payload?.headers || [];
    const origMessageIdHeader = findHeader(origHeaders, 'Message-ID') || findHeader(origHeaders, 'Message-Id') || '';
    const origReferences = findHeader(origHeaders, 'References') || '';
    const references = origReferences ? `${origReferences} ${origMessageIdHeader}` : origMessageIdHeader;

    let signatureHtml = '';
    if (includeSignature) {
      if (manualSignatureHtml.trim()) {
        signatureHtml = manualSignatureHtml;
      } else {
        try {
          const sendAsResponse = await gmail.users.settings.sendAs.list({ userId: 'me' });
          const sendAsList = sendAsResponse?.data?.sendAs || [];
          const primary = sendAsList.find((item) => item.isPrimary) || sendAsList[0] || null;
          signatureHtml = primary?.signature || '';
        } catch {
          signatureHtml = '';
        }
      }
    }

    const escapedBody = escapeHtml(body).replace(/\n/g, '<br/>');
    const html = signatureHtml
      ? `${escapedBody}<br/><br/>${signatureHtml}`
      : escapedBody;

    const raw = buildRawMimeWithAttachments({
      from: fromEmail,
      to,
      cc,
      bcc,
      subject: subject.startsWith('Re:') ? subject : `Re: ${subject}`,
      html,
      inReplyTo: origMessageIdHeader,
      references,
      attachments: req.files || []
    });

    const sendResponse = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw, threadId: threadId || originalMsg.data.threadId || undefined }
    });

    // Cleanup uploaded files
    if (req.files) {
      for (const f of req.files) {
        try { fs.unlinkSync(f.path); } catch {}
      }
    }

    res.status(201).json({
      success: true,
      messageId: sendResponse?.data?.id || null,
      threadId: sendResponse?.data?.threadId || null,
      from: fromEmail,
      to,
      subject
    });
  } catch (error) {
    if (req.files) {
      for (const f of req.files) {
        try { fs.unlinkSync(f.path); } catch {}
      }
    }
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }
    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Forward a Gmail message
router.post('/forward', authenticate, (req, res, next) => {
  gmailUpload.array('attachments', 10)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  try {
    const messageId = req.body?.messageId?.trim();
    const to = req.body?.to?.trim();
    const cc = req.body?.cc?.trim() || '';
    const bcc = req.body?.bcc?.trim() || '';
    const subject = req.body?.subject?.trim() || '';
    const body = req.body?.body?.trim() || '';
    const includeSignature = req.body?.includeSignature !== 'false' && req.body?.includeSignature !== false;
    const manualSignatureHtml = typeof req.body?.signatureHtml === 'string' ? req.body.signatureHtml : '';

    if (!messageId || !to) {
      return res.status(400).json({ error: 'messageId ve alici gerekli' });
    }

    const { gmail } = await createAuthenticatedGmailClient(req.user.id);
    const profileResponse = await gmail.users.getProfile({ userId: 'me' });
    const fromEmail = profileResponse?.data?.emailAddress || req.user.email;

    // Get original message with full body + attachments
    const originalMsg = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
    const origPayload = originalMsg.data.payload || {};
    const origHeaders = origPayload.headers || [];
    const origFrom = findHeader(origHeaders, 'From') || '';
    const origDate = findHeader(origHeaders, 'Date') || '';
    const origSubject = findHeader(origHeaders, 'Subject') || '';
    const origDetails = extractMessageDetails(origPayload);

    // Build forwarded body with original message quoted
    const origBodyHtml = origDetails.htmlBody || escapeHtml(origDetails.body).replace(/\n/g, '<br/>');
    const forwardHeader = `<br/><br/>---------- Iletilen Mesaj ----------<br/>` +
      `Kimden: ${escapeHtml(origFrom)}<br/>` +
      `Tarih: ${escapeHtml(origDate)}<br/>` +
      `Konu: ${escapeHtml(origSubject)}<br/><br/>`;

    let signatureHtml = '';
    if (includeSignature) {
      if (manualSignatureHtml.trim()) {
        signatureHtml = manualSignatureHtml;
      } else {
        try {
          const sendAsResponse = await gmail.users.settings.sendAs.list({ userId: 'me' });
          const sendAsList = sendAsResponse?.data?.sendAs || [];
          const primary = sendAsList.find((item) => item.isPrimary) || sendAsList[0] || null;
          signatureHtml = primary?.signature || '';
        } catch {
          signatureHtml = '';
        }
      }
    }

    const escapedBody = escapeHtml(body).replace(/\n/g, '<br/>');
    let html = escapedBody;
    if (signatureHtml) html += `<br/><br/>${signatureHtml}`;
    html += `${forwardHeader}${origBodyHtml}`;

    // Collect original attachments for forwarding
    const forwardAttachments = [...(req.files || [])];

    // Download original attachments and include them
    for (const att of origDetails.attachments) {
      if (att.inline) continue; // Skip inline images
      try {
        const attData = await gmail.users.messages.attachments.get({
          userId: 'me',
          messageId,
          id: att.id
        });
        if (attData?.data?.data) {
          const normalized = attData.data.data.replace(/-/g, '+').replace(/_/g, '/');
          const buffer = Buffer.from(normalized, 'base64');
          const tmpPath = path.join(gmailUploadDir, `fwd_${Date.now()}_${att.filename}`);
          fs.writeFileSync(tmpPath, buffer);
          forwardAttachments.push({
            path: tmpPath,
            originalname: att.filename,
            mimetype: att.mimeType
          });
        }
      } catch (attErr) {
        logger.warn('Could not forward attachment', { filename: att.filename, error: attErr.message });
      }
    }

    const raw = buildRawMimeWithAttachments({
      from: fromEmail,
      to,
      cc,
      bcc,
      subject: subject.startsWith('Fwd:') ? subject : `Fwd: ${subject || origSubject}`,
      html,
      attachments: forwardAttachments
    });

    const sendResponse = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw }
    });

    // Cleanup all temp files
    for (const f of forwardAttachments) {
      try { fs.unlinkSync(f.path); } catch {}
    }

    res.status(201).json({
      success: true,
      messageId: sendResponse?.data?.id || null,
      threadId: sendResponse?.data?.threadId || null,
      from: fromEmail,
      to,
      subject
    });
  } catch (error) {
    if (req.files) {
      for (const f of req.files) {
        try { fs.unlinkSync(f.path); } catch {}
      }
    }
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }
    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Get thread details (all messages in a conversation)
router.get('/threads/:threadId', authenticate, async (req, res) => {
  try {
    const { gmail, user } = await createAuthenticatedGmailClient(req.user.id);

    const thread = await gmail.users.threads.get({
      userId: 'me',
      id: req.params.threadId,
      format: 'full'
    });

    const threadMessages = (thread.data.messages || []).map((msg) => {
      const payload = msg.payload || {};
      const headers = payload.headers || [];
      const subject = findHeader(headers, 'Subject') || '(Konu yok)';
      const from = findHeader(headers, 'From') || 'Bilinmiyor';
      const to = findHeader(headers, 'To') || '';
      const cc = findHeader(headers, 'Cc') || '';
      const dateHeader = findHeader(headers, 'Date') || null;
      const messageDetails = extractMessageDetails(payload);

      const attachments = messageDetails.attachments.map((attachment) => ({
        ...attachment,
        downloadUrl: `/api/gmail/messages/${msg.id}/attachments/${attachment.id}?fn=${encodeURIComponent(attachment.filename)}`
      }));
      const inlineImages = messageDetails.inlineImages.map((image) => ({
        ...image,
        downloadUrl: `/api/gmail/messages/${msg.id}/attachments/${image.id}?fn=${encodeURIComponent(image.filename)}`
      }));

      return {
        id: msg.id,
        threadId: msg.threadId || null,
        subject,
        from,
        to,
        cc,
        snippet: msg.snippet || '',
        htmlBody: messageDetails.htmlBody || '',
        body: messageDetails.body ? messageDetails.body.substring(0, 5000) : '',
        internalDate: msg.internalDate ? new Date(parseInt(msg.internalDate, 10)).toISOString() : null,
        headerDate: dateHeader,
        isUnread: Array.isArray(msg.labelIds) ? msg.labelIds.includes('UNREAD') : false,
        me: user.email,
        attachments,
        inlineImages
      };
    });

    res.json({
      threadId: thread.data.id,
      messages: threadMessages
    });
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }
    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Delete a Gmail message (move to trash)
router.delete('/messages/:id', authenticate, async (req, res) => {
  try {
    const messageId = req.params.id;
    const { gmail } = await createAuthenticatedGmailClient(req.user.id);

    await gmail.users.messages.trash({
      userId: 'me',
      id: messageId
    });

    res.json({ success: true, messageId });
  } catch (error) {
    if (error.message?.includes('invalid_grant') || error.code === 401) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false }
      });
      return res.status(401).json({ error: 'Gmail baglantisi kesildi. Lutfen tekrar baglanin.' });
    }
    res.status(error.statusCode || 500).json({ error: error.message });
  }
});

// Update Gmail sync settings
router.put('/settings', authenticate, async (req, res) => {
  try {
    const { autoSync, syncInterval, autoTaskCreation } = req.body;

    const updateData = {};
    if (typeof autoSync === 'boolean') updateData.gmailAutoSync = autoSync;
    if (syncInterval !== undefined) {
      // syncInterval is now in seconds (15 = 15s, 300 = 5min, etc.)
      const interval = Math.max(15, Math.min(86400, parseInt(syncInterval) || 1800));
      updateData.gmailSyncInterval = interval;
    }
    if (typeof autoTaskCreation === 'boolean') updateData.gmailAutoTaskCreation = autoTaskCreation;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
      select: { gmailAutoSync: true, gmailSyncInterval: true, gmailAutoTaskCreation: true }
    });

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Disconnect Gmail
router.delete('/disconnect', authenticate, async (req, res) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        googleCredentials: null,
        gmailConnectedAt: null,
        gmailAutoSync: false
      }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
