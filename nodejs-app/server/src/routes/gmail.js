import { Router } from 'express';
import { google } from 'googleapis';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { analyzeEmailForTasks } from '../services/aiAnalyzer.js';

const router = Router();

// Create per-request OAuth2 client (avoids shared state concurrency bugs)
function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI
  );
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
            source: 'email'
          }
        });
        tasks.push(task);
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

function buildRawMimeMessage({ from, to, subject, html }) {
  const mimeLines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    html
  ];

  return encodeBase64Url(mimeLines.join('\r\n'));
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
    const filename = part?.filename || '';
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

    if (attachmentId && filename) {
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
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send'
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
  try {
    const { code, state } = req.query;
    const userId = parseInt(state);

    if (!userId) {
      return res.redirect(`${frontendUrl}/settings?gmail=error&message=invalid_state`);
    }

    const oauth2Client = createOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    await prisma.user.update({
      where: { id: userId },
      data: {
        googleCredentials: JSON.stringify(tokens),
        gmailConnectedAt: new Date()
      }
    });

    res.redirect(`${frontendUrl}/settings?gmail=connected`);
  } catch (error) {
    console.error('Gmail callback error:', error);
    res.redirect(`${frontendUrl}/settings?gmail=error&message=${encodeURIComponent(error.message)}`);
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
        downloadUrl: `/api/gmail/messages/${item.data.id}/attachments/${attachment.id}`
      }));
      const inlineImages = messageDetails.inlineImages.map((image) => ({
        ...image,
        downloadUrl: `/api/gmail/messages/${item.data.id}/attachments/${image.id}`
      }));

      return {
        id: item.data.id,
        threadId: item.data.threadId || null,
        subject,
        from,
        snippet: item.data.snippet || '',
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

    const part = findPartByAttachmentId(messageResponse?.data?.payload || {}, attachmentId);
    const mimeType = part?.mimeType || 'application/octet-stream';
    const filename = part?.filename || `attachment-${attachmentId}`;
    const disposition = mimeType.startsWith('image/') ? 'inline' : 'attachment';
    const safeFilename = filename.replace(/"/g, '');

    const normalized = rawData.replace(/-/g, '+').replace(/_/g, '/');
    const fileBuffer = Buffer.from(normalized, 'base64');

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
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
        gmailSyncInterval: true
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

// Send mail from Gmail account (supports signature)
router.post('/send', authenticate, async (req, res) => {
  try {
    const to = req.body?.to?.trim();
    const subject = req.body?.subject?.trim() || '(Konu yok)';
    const body = req.body?.body?.trim() || '';
    const includeSignature = req.body?.includeSignature !== false;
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

    const raw = buildRawMimeMessage({
      from: fromEmail,
      to,
      subject,
      html
    });

    const sendResponse = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw }
    });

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

// Update Gmail sync settings
router.put('/settings', authenticate, async (req, res) => {
  try {
    const { autoSync, syncInterval } = req.body;

    const updateData = {};
    if (typeof autoSync === 'boolean') updateData.gmailAutoSync = autoSync;
    if (syncInterval !== undefined) {
      // syncInterval is now in seconds (15 = 15s, 300 = 5min, etc.)
      const interval = Math.max(15, Math.min(86400, parseInt(syncInterval) || 1800));
      updateData.gmailSyncInterval = interval;
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
      select: { gmailAutoSync: true, gmailSyncInterval: true }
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
