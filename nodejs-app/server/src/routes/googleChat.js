import { Router } from 'express';
import { google } from 'googleapis';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import logger from '../lib/logger.js';
import axios from 'axios';
import { analyzeEmailForTasks } from '../services/aiAnalyzer.js';
import {
  parseJsonArray,
  toReactionStorage,
  toAttachmentStorage,
  updateLocalReactions,
  isReauthRequiredError,
  isInvalidGrantError,
  createOAuth2Client,
  getAuthenticatedClient,
  resolveBestSenderName,
  resolveSenderInfo,
  sanitizeSpaceDisplayName,
  syncSpacesInBackground,
  syncSpaceMessages
} from '../services/GoogleChatService.js';

// Setup file upload
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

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
    cb(null, true);
  }
});

const router = Router();

function parseUserIdFromState(state) {
  if (typeof state !== 'string') return null;
  const normalized = state.trim();
  if (!/^\d+$/.test(normalized)) return null;

  const userId = Number.parseInt(normalized, 10);
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

function mapOAuthCallbackError(error) {
  if (isInvalidGrantError(error)) {
    return 'oauth_invalid_grant';
  }

  const responseError = error?.response?.data?.error;
  if (typeof responseError === 'string' && responseError.trim()) {
    return responseError.trim().toLowerCase();
  }

  return 'oauth_callback_failed';
}

function redirectChatOAuthError(res, frontendUrl, errorCode) {
  const safeCode = encodeURIComponent(errorCode || 'oauth_callback_failed');
  return res.redirect(`${frontendUrl}/settings?chat=error&message=${safeCode}`);
}

// Express qs parser + karakterini boşluğa çevirir ve Google auth code'unu bozar.
// Ham URL'den code parametresini decodeURIComponent ile çıkararak bu sorunu önleriz.
function getRawCodeFromUrl(req) {
  const queryString = (req.originalUrl || '').split('?')[1] || '';
  const match = queryString.match(/(?:^|&)code=([^&]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

// ── Auth Routes ──────────────────────────────────────────────

// Get OAuth URL for Chat scopes
router.get('/auth-url', authenticate, (req, res) => {
  const oauth2Client = createOAuth2Client();
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/chat.spaces.readonly',
      'https://www.googleapis.com/auth/chat.messages.readonly',
      'https://www.googleapis.com/auth/chat.messages.create',
      'https://www.googleapis.com/auth/chat.messages',
      'https://www.googleapis.com/auth/chat.messages.reactions.create',
      'https://www.googleapis.com/auth/chat.messages.reactions.readonly',
      'https://www.googleapis.com/auth/chat.memberships.readonly',
      'https://www.googleapis.com/auth/contacts.readonly',
      'https://www.googleapis.com/auth/directory.readonly',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile'
    ],
    state: String(req.user.id),
    prompt: 'consent'
  });
  res.json({ url });
});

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
      return redirectChatOAuthError(res, frontendUrl, 'invalid_state');
    }

    if (oauthError) {
      return redirectChatOAuthError(res, frontendUrl, oauthError.toLowerCase());
    }

    if (!code) {
      return redirectChatOAuthError(res, frontendUrl, 'missing_code');
    }

    const oauth2Client = createOAuth2Client();

    logger.info('Chat token exchange started', {
      redirectUri: process.env.GOOGLE_CHAT_REDIRECT_URI || process.env.GMAIL_REDIRECT_URI?.replace('/gmail/', '/google-chat/'),
      clientIdPrefix: process.env.GMAIL_CLIENT_ID?.substring(0, 20),
      codeLength: code.length
    });

    const { tokens } = await oauth2Client.getToken(code);

    logger.info('Chat token exchange successful', {
      hasAccessToken: !!tokens.access_token,
      hasRefreshToken: !!tokens.refresh_token
    });

    await prisma.user.update({
      where: { id: userId },
      data: {
        chatCredentials: JSON.stringify(tokens),
        chatConnectedAt: new Date()
      }
    });

    res.redirect(`${frontendUrl}/settings?chat=connected`);
  } catch (error) {
    logger.error('Chat OAuth callback error', {
      message: error?.message,
      code: error?.code,
      responseStatus: error?.response?.status,
      responseData: error?.response?.data,
      errorDescription: error?.response?.data?.error_description,
      errorType: error?.response?.data?.error
    });

    const errorCode = mapOAuthCallbackError(error);

    if (errorCode === 'oauth_invalid_grant' && userId) {
      await prisma.user.update({
        where: { id: userId },
        data: { chatCredentials: null, chatConnectedAt: null }
      }).catch(() => {});
    }

    logger.error('Google Chat callback error', { errorCode, detail: error?.response?.data || error?.message });
    return redirectChatOAuthError(res, frontendUrl, errorCode);
  }
});

// Connection status
router.get('/status', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { chatCredentials: true, chatConnectedAt: true }
    });

    res.json({
      connected: !!user.chatCredentials,
      connectedAt: user.chatConnectedAt
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Spaces Routes ────────────────────────────────────────────

// List spaces - FAST: returns cached DB data, triggers background sync
router.get('/spaces', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    if (!user.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    // DB'den cached space'leri hemen döndür
    const dbSpaces = await prisma.chatSpace.findMany({
      where: { userId: req.user.id, isActive: true },
      include: {
        _count: { select: { messages: true } },
        messages: {
          where: { isSentByMe: true },
          select: { id: true },
          take: 1
        }
      },
      orderBy: [
        { lastMessageAt: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' }
      ]
    });

    // Eğer hiç cache yoksa (ilk kez), hızlı bir spaces.list yap ve sadece temel bilgileri kaydet
    if (dbSpaces.length === 0) {
      try {
        const oauth2Client = getAuthenticatedClient(user.chatCredentials);
        const chat = google.chat({ version: 'v1', auth: oauth2Client });
        const response = await chat.spaces.list({ pageSize: 100 });
        const spaces = response.data.spaces || [];

        for (const space of spaces) {
          const spaceType = space.type === 'DM' ? 'DM' : (space.spaceType === 'SPACE' ? 'ROOM' : 'GROUP_CHAT');
          const displayName = sanitizeSpaceDisplayName(
            space.displayName || (spaceType === 'DM' ? 'Direkt Mesaj' : space.name),
            { isDm: spaceType === 'DM' }
          );

          await prisma.chatSpace.upsert({
            where: {
              userId_spaceId: { userId: req.user.id, spaceId: space.name }
            },
            update: { displayName, spaceType, isActive: true },
            create: { userId: req.user.id, spaceId: space.name, displayName, spaceType }
          });
        }

        // Yeni oluşturulan space'leri getir
        const freshSpaces = await prisma.chatSpace.findMany({
          where: { userId: req.user.id, isActive: true },
          include: { _count: { select: { messages: true } } },
          orderBy: [
            { lastMessageAt: { sort: 'desc', nulls: 'last' } },
            { createdAt: 'desc' }
          ]
        });

        // Arka planda isim çözümlemesi başlat
        syncSpacesInBackground(req.user.id).catch(err =>
          logger.error('Background spaces sync failed', { error: err.message })
        );

        return res.json(freshSpaces);
      } catch (error) {
        if (isReauthRequiredError(error)) {
          return res.status(403).json({
            code: 'CHAT_REAUTH_REQUIRED',
            error: 'Google Chat izinleri eksik. Lutfen yeniden baglanin.'
          });
        }
        if (isInvalidGrantError(error)) {
          await prisma.user.update({
            where: { id: req.user.id },
            data: { chatCredentials: null, chatConnectedAt: null }
          });
          return res.status(401).json({
            code: 'CHAT_CONNECTION_EXPIRED',
            error: 'Google Chat baglantisi kesildi. Lutfen tekrar baglanin.'
          });
        }
        return res.status(500).json({ error: error.message });
      }
    }

    // Cache varsa hemen döndür, arka planda güncelle
    syncSpacesInBackground(req.user.id).catch(err =>
      logger.error('Background spaces sync failed', { error: err.message })
    );

    // Compute unread counts for each space
    const spaceIds = dbSpaces.map(s => s.id);
    const unreadCounts = await Promise.all(
      dbSpaces.map(space => {
        const whereClause = {
          spaceId: space.id,
          isSentByMe: false
        };
        if (space.lastReadAt) {
          whereClause.createTime = { gt: space.lastReadAt };
        }
        return prisma.chatMessage.count({ where: whereClause });
      })
    );

    // Sanitize display names and add hasReplied flag before sending to frontend
    const sanitizedSpaces = dbSpaces.map((space, idx) => ({
      ...space,
      displayName: sanitizeSpaceDisplayName(space.displayName, { isDm: space.spaceType === 'DM' }),
      hasReplied: space.messages.length > 0,
      unreadCount: unreadCounts[idx],
      messages: undefined // Don't leak raw messages query to client
    }));

    res.json(sanitizedSpaces);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Mark space as read
router.post('/spaces/:id/mark-read', authenticate, async (req, res) => {
  try {
    const spaceDbId = parseInt(req.params.id);

    const space = await prisma.chatSpace.findFirst({
      where: { id: spaceDbId, userId: req.user.id }
    });

    if (!space) {
      return res.status(404).json({ error: 'Space bulunamadi' });
    }

    await prisma.chatSpace.update({
      where: { id: spaceDbId },
      data: { lastReadAt: new Date() }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Messages Routes ──────────────────────────────────────────

// Get messages for a space
router.get('/spaces/:id/messages', authenticate, async (req, res) => {
  try {
    const spaceDbId = parseInt(req.params.id);
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;

    const [space, user] = await Promise.all([
      prisma.chatSpace.findFirst({
        where: { id: spaceDbId, userId: req.user.id }
      }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!space) {
      return res.status(404).json({ error: 'Space bulunamadi' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    // Check if we have any messages in DB
    const messageCount = await prisma.chatMessage.count({
      where: { spaceId: spaceDbId }
    });

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);

    // PERFORMANCE OPTIMIZATION:
    // If we have messages, load from DB immediately (FAST) and sync in background.
    // If empty (first load), await sync to ensure user sees something.
    if (messageCount > 0) {
      const unknownCount = await prisma.chatMessage.count({
        where: {
          spaceId: spaceDbId,
          OR: [
            { senderName: null },
            { senderName: '' },
            { senderName: 'Bilinmeyen Kullanıcı' },
            { senderName: 'Bilinmeyen Kullanici' },
            { senderName: { startsWith: 'Kullanici ' } },
            { senderName: { startsWith: 'users/' } },
            { senderName: { startsWith: 'spaces/' } }
          ]
        }
      });

      if (unknownCount > 0) {
        // Unknown sender isimleri varsa bu istekte senkronu bekle
        await syncSpaceMessages(space, user, oauth2Client);
      } else {
        // Normal durumda background sync devam etsin
        syncSpaceMessages(space, user, oauth2Client).catch(err =>
          logger.error('Background sync failed', { error: err.message })
        );
      }
    } else {
      // Blocking sync (first time load)
      await syncSpaceMessages(space, user, oauth2Client);
    }

    const messages = await prisma.chatMessage.findMany({
      where: { spaceId: spaceDbId },
      orderBy: { createTime: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        task: { select: { id: true, title: true, status: true } }
      }
    });

    const total = await prisma.chatMessage.count({ where: { spaceId: spaceDbId } });

    res.json({
      messages,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send message to a space
router.post('/spaces/:id/send', authenticate, async (req, res) => {
  try {
    const spaceDbId = parseInt(req.params.id);
    const text = req.body?.text?.trim();
    const threadId = req.body?.threadId || null;

    if (!text) {
      return res.status(400).json({ error: 'Mesaj metni gerekli' });
    }

    const [space, user] = await Promise.all([
      prisma.chatSpace.findFirst({ where: { id: spaceDbId, userId: req.user.id } }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!space) {
      return res.status(404).json({ error: 'Space bulunamadi' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    const requestBody = { text };
    if (threadId) {
      requestBody.thread = { name: threadId };
    }

    const createParams = {
      parent: space.spaceId,
      requestBody
    };
    // Google Chat API requires messageReplyOption for threaded replies
    if (threadId) {
      createParams.messageReplyOption = 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD';
    }

    const response = await chat.spaces.messages.create(createParams);

    const created = response.data;
    const senderEmail = created?.sender?.email || req.user.email || null;
    const senderName = resolveBestSenderName({
      senderName: created?.sender?.displayName || req.user.fullName || req.user.username || 'Ben',
      senderEmail,
      senderResourceName: created?.sender?.name
    });

    const messageTime = created.createTime ? new Date(created.createTime) : new Date();

    const message = await prisma.chatMessage.upsert({
      where: {
        spaceId_messageId: { spaceId: space.id, messageId: created.name }
      },
      update: {
        text: created.text || text,
        senderName,
        senderEmail,
        threadId: created.thread?.name || threadId,
        reactions: toReactionStorage(created.emojiReactionSummaries),
        attachments: toAttachmentStorage(created.attachment),
        isSentByMe: true
      },
      create: {
        spaceId: space.id,
        messageId: created.name,
        senderName,
        senderEmail,
        text: created.text || text,
        createTime: messageTime,
        threadId: created.thread?.name || threadId,
        reactions: toReactionStorage(created.emojiReactionSummaries),
        attachments: toAttachmentStorage(created.attachment),
        isSentByMe: true
      },
      include: {
        task: { select: { id: true, title: true, status: true } }
      }
    });

    // Update space lastMessage fields
    await prisma.chatSpace.update({
      where: { id: space.id },
      data: {
        lastMessageAt: messageTime,
        lastMessageText: (created.text || text || '').substring(0, 200),
        lastMessageSender: senderName,
        lastReadAt: new Date() // Own message = already read
      }
    });

    res.status(201).json({ message });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send message with file
router.post('/spaces/:id/send-with-file', authenticate, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Dosya gerekli' });
    }

    const spaceDbId = parseInt(req.params.id);
    const text = req.body?.text || '';
    const threadId = req.body?.threadId || null;

    const [space, user] = await Promise.all([
      prisma.chatSpace.findFirst({ where: { id: spaceDbId, userId: req.user.id } }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!space) {
      return res.status(404).json({ error: 'Space bulunamadi' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    // Direct REST API multipart upload (googleapis library chat media upload is unreliable)
    const messageText = text.trim() || `📎 ${req.file.originalname}`;
    const accessToken = (await oauth2Client.getAccessToken())?.token;
    if (!accessToken) {
      fs.unlinkSync(req.file.path);
      return res.status(401).json({ error: 'OAuth token alinamadi' });
    }

    const uploadUrl = `https://chat.googleapis.com/upload/v1/${space.spaceId}/messages?uploadType=multipart`;
    const boundary = `boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const metadata = JSON.stringify({
      text: messageText,
      ...(threadId && { thread: { name: threadId } })
    });

    const fileBuffer = fs.readFileSync(req.file.path);
    const safeName = req.file.originalname.replace(/"/g, '');
    const multipartBody = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\n` +
        `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${metadata}\r\n` +
        `--${boundary}\r\n` +
        `Content-Type: ${req.file.mimetype}\r\n` +
        `Content-Disposition: attachment; filename="${safeName}"\r\n\r\n`
      ),
      fileBuffer,
      Buffer.from(`\r\n--${boundary}--`)
    ]);

    const uploadResponse = await axios.post(uploadUrl, multipartBody, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      validateStatus: () => true
    });

    if (uploadResponse.status >= 400) {
      const errBody = typeof uploadResponse.data === 'string' ? uploadResponse.data : JSON.stringify(uploadResponse.data);
      logger.error('Chat file upload failed', { status: uploadResponse.status, body: errBody });
      throw new Error(`Dosya yuklenemedi (${uploadResponse.status})`);
    }

    // Cleanup uploaded file
    fs.unlinkSync(req.file.path);

    const created = uploadResponse.data;
    const senderEmail = created?.sender?.email || req.user.email || null;
    const senderName = resolveBestSenderName({
      senderName: created?.sender?.displayName || req.user.fullName || req.user.username || 'Ben',
      senderEmail,
      senderResourceName: created?.sender?.name
    });

    const messageTime = created.createTime ? new Date(created.createTime) : new Date();

    const message = await prisma.chatMessage.upsert({
      where: {
        spaceId_messageId: { spaceId: space.id, messageId: created.name }
      },
      update: {
        text: created.text || text,
        senderName,
        senderEmail,
        threadId: created.thread?.name || threadId,
        reactions: toReactionStorage(created.emojiReactionSummaries),
        attachments: toAttachmentStorage(created.attachment),
        isSentByMe: true
      },
      create: {
        spaceId: space.id,
        messageId: created.name,
        senderName,
        senderEmail,
        text: created.text || text,
        createTime: messageTime,
        threadId: created.thread?.name || threadId,
        reactions: toReactionStorage(created.emojiReactionSummaries),
        attachments: toAttachmentStorage(created.attachment),
        isSentByMe: true
      },
      include: {
        task: { select: { id: true, title: true, status: true } }
      }
    });

    // Update space lastMessage fields
    await prisma.chatSpace.update({
      where: { id: space.id },
      data: {
        lastMessageAt: messageTime,
        lastMessageText: (created.text || text || '').substring(0, 200),
        lastMessageSender: senderName,
        lastReadAt: new Date() // Own message = already read
      }
    });

    res.status(201).json({ message });

  } catch (error) {
    // Try to cleanup file on error
    if (req.file && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {
        // no-op
      }
    }

    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'Dosya gonderimi icin Google Chat baglantisini yeniden onaylayin.'
      });
    }

    if (isInvalidGrantError(error)) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { chatCredentials: null, chatConnectedAt: null }
      });
      return res.status(401).json({
        code: 'CHAT_CONNECTION_EXPIRED',
        error: 'Google Chat baglantisi sona erdi. Lutfen tekrar baglanin.'
      });
    }

    logger.error('File send error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── Reactions Routes ─────────────────────────────────────────

// Add reaction to a message
router.post('/messages/:id/react', authenticate, async (req, res) => {
  try {
    const messageDbId = parseInt(req.params.id);
    const emoji = req.body?.emoji;

    if (!emoji) {
      return res.status(400).json({ error: 'Emoji gerekli' });
    }

    const [dbMessage, user] = await Promise.all([
      prisma.chatMessage.findUnique({
        where: { id: messageDbId },
        include: { space: true }
      }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!dbMessage) {
      return res.status(404).json({ error: 'Mesaj bulunamadi' });
    }

    if (dbMessage.space.userId !== req.user.id) {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    await chat.spaces.messages.reactions.create({
      parent: dbMessage.messageId,
      requestBody: { emoji: { unicode: emoji } }
    });

    let nextReactions = updateLocalReactions(
      dbMessage.reactions,
      emoji,
      req.user.fullName || req.user.username || req.user.email || 'Ben',
      'add'
    );

    try {
      const refreshed = await chat.spaces.messages.get({ name: dbMessage.messageId });
      nextReactions = toReactionStorage(refreshed.data?.emojiReactionSummaries) || nextReactions;
    } catch {
      // Fallback to local reaction update
    }

    const updatedMessage = await prisma.chatMessage.update({
      where: { id: dbMessage.id },
      data: { reactions: nextReactions }
    });

    res.json({ reactions: parseJsonArray(updatedMessage.reactions) });
  } catch (error) {
    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'Reaction izni icin Google Chat baglantisini yeniden onaylayin.'
      });
    }

    if (isInvalidGrantError(error)) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { chatCredentials: null, chatConnectedAt: null }
      });
      return res.status(401).json({
        code: 'CHAT_CONNECTION_EXPIRED',
        error: 'Google Chat baglantisi sona erdi. Lutfen tekrar baglanin.'
      });
    }

    res.status(500).json({ error: error.message });
  }
});

// Remove reaction from a message
router.delete('/messages/:id/react', authenticate, async (req, res) => {
  try {
    const messageDbId = parseInt(req.params.id);
    const emoji = req.body?.emoji;

    if (!emoji) {
      return res.status(400).json({ error: 'Emoji gerekli' });
    }

    const [dbMessage, user] = await Promise.all([
      prisma.chatMessage.findUnique({
        where: { id: messageDbId },
        include: { space: true }
      }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!dbMessage) {
      return res.status(404).json({ error: 'Mesaj bulunamadi' });
    }

    if (dbMessage.space.userId !== req.user.id) {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    const reactions = await chat.spaces.messages.reactions.list({
      parent: dbMessage.messageId,
      pageSize: 100
    });

    const targetReaction = (reactions.data.reactions || []).find((reaction) => reaction?.emoji?.unicode === emoji);

    if (!targetReaction?.name) {
      return res.status(404).json({ error: 'Silinecek reaction bulunamadi' });
    }

    await chat.spaces.messages.reactions.delete({ name: targetReaction.name });

    let nextReactions = updateLocalReactions(
      dbMessage.reactions,
      emoji,
      req.user.fullName || req.user.username || req.user.email || 'Ben',
      'remove'
    );

    try {
      const refreshed = await chat.spaces.messages.get({ name: dbMessage.messageId });
      nextReactions = toReactionStorage(refreshed.data?.emojiReactionSummaries) || nextReactions;
    } catch {
      // Fallback to local reaction update
    }

    const updatedMessage = await prisma.chatMessage.update({
      where: { id: dbMessage.id },
      data: { reactions: nextReactions }
    });

    res.json({ reactions: parseJsonArray(updatedMessage.reactions) });
  } catch (error) {
    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'Reaction izni icin Google Chat baglantisini yeniden onaylayin.'
      });
    }

    if (isInvalidGrantError(error)) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { chatCredentials: null, chatConnectedAt: null }
      });
      return res.status(401).json({
        code: 'CHAT_CONNECTION_EXPIRED',
        error: 'Google Chat baglantisi sona erdi. Lutfen tekrar baglanin.'
      });
    }

    res.status(500).json({ error: error.message });
  }
});

// ── Sync & Task Routes ───────────────────────────────────────

// Sync all spaces and recent messages
router.post('/sync', authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    if (!user.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    // Hemen yanıt ver, arka planda senkronize et
    res.json({ success: true, status: 'sync_started' });

    // Background sync başlat
    (async () => {
      try {
        const oauth2Client = getAuthenticatedClient(user.chatCredentials);
        const chat = google.chat({ version: 'v1', auth: oauth2Client });

        oauth2Client.on('tokens', async (tokens) => {
          const current = JSON.parse(user.chatCredentials);
          const updated = { ...current, ...tokens };
          await prisma.user.update({
            where: { id: req.user.id },
            data: { chatCredentials: JSON.stringify(updated) }
          });
        });

        // Önce space'leri güncelle
        await syncSpacesInBackground(req.user.id);

        // Sonra mesajları senkronize et
        const spaces = await prisma.chatSpace.findMany({
          where: { userId: req.user.id, isActive: true }
        });

        for (const space of spaces) {
          await syncSpaceMessages(space, user, oauth2Client);
        }

        logger.info(`Sync completed for user ${req.user.id}: ${spaces.length} spaces`);
      } catch (error) {
        logger.error('Background sync error', { error: error.message });
        if (isInvalidGrantError(error)) {
          await prisma.user.update({
            where: { id: req.user.id },
            data: { chatCredentials: null, chatConnectedAt: null }
          });
        }
      }
    })();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create task from message
router.post('/messages/:id/create-task', authenticate, async (req, res) => {
  try {
    const messageId = parseInt(req.params.id);

    const message = await prisma.chatMessage.findUnique({
      where: { id: messageId },
      include: { space: true }
    });

    if (!message) {
      return res.status(404).json({ error: 'Mesaj bulunamadi' });
    }

    if (message.space.userId !== req.user.id) {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    if (message.taskCreated) {
      return res.status(400).json({ error: 'Bu mesajdan zaten gorev olusturulmus' });
    }

    const analysis = await analyzeEmailForTasks({
      subject: `Chat: ${message.space.displayName || 'Mesaj'}`,
      from: message.senderEmail || message.senderName || 'Bilinmiyor',
      body: message.text || ''
    });

    const task = await prisma.task.create({
      data: {
        title: analysis.title || `Chat gorevi: ${(message.text || '').substring(0, 50)}`,
        description: analysis.description || message.text || '',
        priority: analysis.priority || 'medium',
        category: analysis.category || 'general',
        confidence: analysis.confidence || 0.5,
        tags: JSON.stringify(analysis.tags || []),
        assigneeId: req.user.id,
        dueDate: analysis.dueDate ? new Date(analysis.dueDate) : null,
        source: 'chat'
      }
    });

    await prisma.chatMessage.update({
      where: { id: messageId },
      data: { taskCreated: true, taskId: task.id }
    });

    res.json({ task });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── Connection Management ────────────────────────────────────

// Disconnect
router.delete('/disconnect', authenticate, async (req, res) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { chatCredentials: null, chatConnectedAt: null }
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Helper: set Content-Disposition header with proper filename
function setContentDisposition(res, contentType, filename) {
  const originalName = filename || 'dosya';
  // ASCII-safe filename for basic header (strip non-ASCII)
  const asciiName = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  // Full filename preserved via UTF-8 encoding
  const encodedName = encodeURIComponent(originalName.replace(/"/g, '')).replace(/'/g, '%27');
  const disposition = contentType && contentType.startsWith('image/') ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`);
}

// Helper: derive a filename from DB attachment metadata when resourceName is known
async function resolveFilenameFromDb(resourceName) {
  try {
    const msgRecord = await prisma.chatMessage.findFirst({
      where: { attachments: { contains: resourceName } },
      select: { attachments: true }
    });
    if (msgRecord?.attachments) {
      const attachments = JSON.parse(msgRecord.attachments);
      const match = attachments.find(a => a.resourceName === resourceName);
      if (match?.name) return match.name;
    }
  } catch {
    // no-op
  }
  return null;
}

// Proxy download for Chat attachments (Google internal URLs require OAuth)
router.get('/attachment-proxy', authenticate, async (req, res) => {
  try {
    const { resourceName, url, filename: qFilename } = req.query;
    
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);

    // Resolve best filename: query param > DB lookup > fallback
    let filename = qFilename || null;

    if (resourceName) {
      if (!filename) {
        filename = await resolveFilenameFromDb(resourceName);
      }

      const chat = google.chat({ version: 'v1', auth: oauth2Client });

      const accessToken = (await oauth2Client.getAccessToken())?.token;
      if (!accessToken) {
        return res.status(401).json({ error: 'OAuth token alinamadi' });
      }

      // Strategy 1: media.download API
      try {
        const response = await chat.media.download({
          resourceName,
        }, { responseType: 'stream' });

        const contentType = response.headers?.['content-type'] || 'application/octet-stream';
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'private, max-age=3600');
        setContentDisposition(res, contentType, filename || 'dosya');

        response.data.pipe(res);
        return;
      } catch (downloadError) {
        logger.warn('media.download failed (strategy 1)', {
          resourceName,
          status: downloadError?.code || downloadError?.response?.status,
          error: downloadError.message
        });
      }

      // Strategy 2: Direct REST API media download
      try {
        const directUrl = `https://chat.googleapis.com/v1/media/${resourceName}?alt=media`;
        const directResponse = await axios.get(directUrl, {
          headers: { 'Authorization': `Bearer ${accessToken}` },
          responseType: 'arraybuffer',
          validateStatus: () => true
        });

        if (directResponse.status >= 200 && directResponse.status < 300) {
          const contentType = directResponse.headers['content-type'] || 'application/octet-stream';
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'private, max-age=3600');
          setContentDisposition(res, contentType, filename || 'dosya');

          res.send(Buffer.from(directResponse.data));
          return;
        }
        logger.warn('Direct REST media download failed (strategy 2)', { status: directResponse.status });
      } catch (directError) {
        logger.warn('Direct REST download error (strategy 2)', { error: directError.message });
      }

      // Strategy 3: DB downloadUrl fallback
      try {
        const msgRecord = await prisma.chatMessage.findFirst({
          where: { attachments: { contains: resourceName } },
          select: { attachments: true }
        });

        if (msgRecord?.attachments) {
          const attachments = JSON.parse(msgRecord.attachments);
          const match = attachments.find(a => a.resourceName === resourceName);
          if (!filename && match?.name) filename = match.name;
          if (match?.downloadUrl) {
            const fallbackResponse = await axios.get(match.downloadUrl, {
              headers: { 'Authorization': `Bearer ${accessToken}` },
              responseType: 'arraybuffer',
              validateStatus: () => true
            });

            if (fallbackResponse.status >= 200 && fallbackResponse.status < 300) {
              const contentType = fallbackResponse.headers['content-type'] || 'application/octet-stream';
              res.setHeader('Content-Type', contentType);
              res.setHeader('Cache-Control', 'private, max-age=3600');
              setContentDisposition(res, contentType, filename || 'dosya');

              res.send(Buffer.from(fallbackResponse.data));
              return;
            }
          }
        }
      } catch (fallbackError) {
        logger.warn('DB URL fallback also failed (strategy 3)', { error: fallbackError.message });
      }

      return res.status(404).json({ error: 'Dosya indirilemedi — tum indirme yontemleri basarisiz' });
    } else if (url) {
      // Fallback: fetch the downloadUri/thumbnailUri directly with OAuth token
      const accessToken = (await oauth2Client.getAccessToken())?.token;
      if (!accessToken) {
        return res.status(401).json({ error: 'Token alinamadi' });
      }

      const response = await axios.get(url, {
        headers: { 'Authorization': `Bearer ${accessToken}` },
        responseType: 'arraybuffer',
        validateStatus: () => true
      });

      if (response.status >= 400) {
        return res.status(response.status).json({ error: 'Dosya indirilemedi' });
      }

      const contentType = response.headers['content-type'] || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      setContentDisposition(res, contentType, filename || 'dosya');

      res.send(Buffer.from(response.data));
    } else {
      return res.status(400).json({ error: 'resourceName veya url gerekli' });
    }
  } catch (error) {
    logger.error('Attachment proxy error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── B2: Message Search ───────────────────────────────────────

router.get('/spaces/:id/messages/search', authenticate, async (req, res) => {
  try {
    const spaceDbId = parseInt(req.params.id);
    const q = (req.query.q || '').trim();

    if (!q) {
      return res.status(400).json({ error: 'Arama terimi gerekli' });
    }

    const space = await prisma.chatSpace.findFirst({
      where: { id: spaceDbId, userId: req.user.id }
    });

    if (!space) {
      return res.status(404).json({ error: 'Space bulunamadi' });
    }

    const messages = await prisma.chatMessage.findMany({
      where: {
        spaceId: spaceDbId,
        text: { contains: q }
      },
      orderBy: { createTime: 'desc' },
      take: 50,
      include: {
        task: { select: { id: true, title: true, status: true } }
      }
    });

    res.json({ messages, query: q });
  } catch (error) {
    logger.error('Message search error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── B3: Create DM ────────────────────────────────────────────

router.post('/spaces/create-dm', authenticate, async (req, res) => {
  try {
    const email = req.body?.email?.trim();

    if (!email) {
      return res.status(400).json({ error: 'E-posta adresi gerekli' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    // Use spaces.setup to create or find existing DM
    const response = await chat.spaces.setup({
      requestBody: {
        space: { spaceType: 'DIRECT_MESSAGE' },
        memberships: [
          { member: { name: 'users/me', type: 'HUMAN' } },
          { member: { name: `users/${email}`, type: 'HUMAN' } }
        ]
      }
    });

    const spaceData = response.data;
    const spaceType = 'DM';

    // Resolve display name for the DM
    let displayName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

    const dbSpace = await prisma.chatSpace.upsert({
      where: {
        userId_spaceId: { userId: req.user.id, spaceId: spaceData.name }
      },
      update: { isActive: true },
      create: {
        userId: req.user.id,
        spaceId: spaceData.name,
        displayName,
        spaceType
      }
    });

    res.status(201).json(dbSpace);
  } catch (error) {
    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'DM olusturmak icin Google Chat baglantisini yeniden onaylayin.'
      });
    }
    if (isInvalidGrantError(error)) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { chatCredentials: null, chatConnectedAt: null }
      });
      return res.status(401).json({
        code: 'CHAT_CONNECTION_EXPIRED',
        error: 'Google Chat baglantisi sona erdi.'
      });
    }
    logger.error('Create DM error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── B3: Contacts / Directory ─────────────────────────────────

router.get('/contacts', authenticate, async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const people = google.people({ version: 'v1', auth: oauth2Client });

    let contacts = [];

    try {
      const response = await people.people.listDirectoryPeople({
        readMask: 'names,emailAddresses,photos',
        sources: ['DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE'],
        pageSize: 200
      });

      const directoryPeople = response.data.people || [];
      contacts = directoryPeople
        .map(person => ({
          name: person.names?.[0]?.displayName || null,
          email: person.emailAddresses?.[0]?.value || null,
          photo: person.photos?.[0]?.url || null
        }))
        .filter(c => c.email);
    } catch {
      // Directory API may not be available, try contacts
      try {
        const response = await people.people.connections.list({
          resourceName: 'people/me',
          personFields: 'names,emailAddresses,photos',
          pageSize: 200
        });

        const connections = response.data.connections || [];
        contacts = connections
          .map(person => ({
            name: person.names?.[0]?.displayName || null,
            email: person.emailAddresses?.[0]?.value || null,
            photo: person.photos?.[0]?.url || null
          }))
          .filter(c => c.email);
      } catch {
        // no-op
      }
    }

    // Filter by query if provided
    if (q) {
      const lowerQ = q.toLowerCase();
      contacts = contacts.filter(c =>
        (c.name && c.name.toLowerCase().includes(lowerQ)) ||
        (c.email && c.email.toLowerCase().includes(lowerQ))
      );
    }

    res.json(contacts);
  } catch (error) {
    logger.error('Contacts error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── B4: Delete Message ───────────────────────────────────────

router.delete('/messages/:id', authenticate, async (req, res) => {
  try {
    const messageDbId = parseInt(req.params.id);

    const [dbMessage, user] = await Promise.all([
      prisma.chatMessage.findUnique({
        where: { id: messageDbId },
        include: { space: true }
      }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!dbMessage) {
      return res.status(404).json({ error: 'Mesaj bulunamadi' });
    }

    if (dbMessage.space.userId !== req.user.id) {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    if (!dbMessage.isSentByMe) {
      return res.status(403).json({ error: 'Sadece kendi mesajlarinizi silebilirsiniz' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    try {
      await chat.spaces.messages.delete({ name: dbMessage.messageId });
    } catch (apiError) {
      logger.warn('Google Chat API delete failed, removing locally', { error: apiError.message });
    }

    await prisma.chatMessage.delete({ where: { id: messageDbId } });

    res.json({ success: true });
  } catch (error) {
    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'Mesaj silmek icin Google Chat baglantisini yeniden onaylayin.'
      });
    }
    logger.error('Delete message error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── B5: Edit Message ─────────────────────────────────────────

router.patch('/messages/:id', authenticate, async (req, res) => {
  try {
    const messageDbId = parseInt(req.params.id);
    const newText = req.body?.text?.trim();

    if (!newText) {
      return res.status(400).json({ error: 'Mesaj metni gerekli' });
    }

    const [dbMessage, user] = await Promise.all([
      prisma.chatMessage.findUnique({
        where: { id: messageDbId },
        include: { space: true }
      }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!dbMessage) {
      return res.status(404).json({ error: 'Mesaj bulunamadi' });
    }

    if (dbMessage.space.userId !== req.user.id) {
      return res.status(403).json({ error: 'Yetkisiz erisim' });
    }

    if (!dbMessage.isSentByMe) {
      return res.status(403).json({ error: 'Sadece kendi mesajlarinizi duzenleyebilirsiniz' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    try {
      await chat.spaces.messages.patch({
        name: dbMessage.messageId,
        updateMask: 'text',
        requestBody: { text: newText }
      });
    } catch (apiError) {
      logger.warn('Google Chat API patch failed, updating locally', { error: apiError.message });
    }

    const updated = await prisma.chatMessage.update({
      where: { id: messageDbId },
      data: {
        text: newText,
        editedAt: new Date()
      },
      include: {
        task: { select: { id: true, title: true, status: true } }
      }
    });

    res.json({ message: updated });
  } catch (error) {
    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'Mesaj duzenlemek icin Google Chat baglantisini yeniden onaylayin.'
      });
    }
    logger.error('Edit message error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// ── B6: Space Members ────────────────────────────────────────

router.get('/spaces/:id/members', authenticate, async (req, res) => {
  try {
    const spaceDbId = parseInt(req.params.id);

    const [space, user] = await Promise.all([
      prisma.chatSpace.findFirst({ where: { id: spaceDbId, userId: req.user.id } }),
      prisma.user.findUnique({ where: { id: req.user.id } })
    ]);

    if (!space) {
      return res.status(404).json({ error: 'Space bulunamadi' });
    }

    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    const chat = google.chat({ version: 'v1', auth: oauth2Client });

    const response = await chat.spaces.members.list({
      parent: space.spaceId,
      pageSize: 100
    });

    const memberships = response.data.memberships || [];
    const members = [];

    for (const membership of memberships) {
      const member = membership?.member || {};
      const memberType = member?.type || membership?.memberType || null;

      if (memberType === 'BOT') continue;

      const memberResourceName = member?.name || null;
      let displayName = member?.displayName || null;
      let email = member?.email || null;

      if ((!displayName || !email) && memberResourceName) {
        try {
          const resolved = await resolveSenderInfo(oauth2Client, memberResourceName);
          displayName = displayName || resolved?.displayName || null;
          email = email || resolved?.email || null;
        } catch {
          // no-op
        }
      }

      members.push({
        name: resolveBestSenderName({
          senderName: displayName,
          senderEmail: email,
          senderResourceName: memberResourceName
        }),
        email,
        role: membership?.role || 'MEMBER',
        isMe: email && user.email && email.toLowerCase() === user.email.toLowerCase()
      });
    }

    res.json({ members, total: members.length });
  } catch (error) {
    if (isReauthRequiredError(error)) {
      return res.status(403).json({
        code: 'CHAT_REAUTH_REQUIRED',
        error: 'Uye listesi icin Google Chat baglantisini yeniden onaylayin.'
      });
    }
    logger.error('Members list error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

export default router;
