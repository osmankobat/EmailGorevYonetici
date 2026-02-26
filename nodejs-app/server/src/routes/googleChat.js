import { Router } from 'express';
import { google } from 'googleapis';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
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
  try {
    const { code, state } = req.query;
    const userId = parseInt(state);

    if (!userId) {
      return res.redirect(`${frontendUrl}/settings?chat=error&message=invalid_state`);
    }

    const oauth2Client = createOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    await prisma.user.update({
      where: { id: userId },
      data: {
        chatCredentials: JSON.stringify(tokens),
        chatConnectedAt: new Date()
      }
    });

    res.redirect(`${frontendUrl}/settings?chat=connected`);
  } catch (error) {
    console.error('Google Chat callback error:', error);
    res.redirect(`${frontendUrl}/settings?chat=error&message=${encodeURIComponent(error.message)}`);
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
          console.error('Background spaces sync failed:', err.message)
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
      console.error('Background spaces sync failed:', err.message)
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
          console.error('Background sync failed:', err)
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

    const response = await chat.spaces.messages.create({
      parent: space.spaceId,
      requestBody
    });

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

    // Direct multipart upload: messages.create with media parameter
    const messageText = text.trim() || `📎 ${req.file.originalname}`;
    
    const createParams = {
      parent: space.spaceId,
      requestBody: {
        text: messageText
      },
      media: {
        mimeType: req.file.mimetype,
        body: fs.createReadStream(req.file.path)
      }
    };

    if (threadId) {
      createParams.requestBody.thread = { name: threadId };
    }

    const response = await chat.spaces.messages.create(createParams);

    // Cleanup uploaded file
    fs.unlinkSync(req.file.path);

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

    console.error('File send error:', error);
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

        console.log(`Sync completed for user ${req.user.id}: ${spaces.length} spaces`);
      } catch (error) {
        console.error('Background sync error:', error.message);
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

// Proxy download for Chat attachments (Google internal URLs require OAuth)
router.get('/attachment-proxy', authenticate, async (req, res) => {
  try {
    const { resourceName, url } = req.query;
    
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user?.chatCredentials) {
      return res.status(400).json({ error: 'Google Chat baglantisi gerekli' });
    }

    const oauth2Client = getAuthenticatedClient(user.chatCredentials);
    
    if (resourceName) {
      // Use media.download API with the resource name
      const chat = google.chat({ version: 'v1', auth: oauth2Client });
      const response = await chat.media.download({
        resourceName,
      }, { responseType: 'stream' });

      // Forward content type header
      const contentType = response.headers?.['content-type'] || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      
      // For images, allow inline display (preview)
      if (contentType.startsWith('image/')) {
        res.setHeader('Content-Disposition', 'inline');
      }
      
      response.data.pipe(res);
    } else if (url) {
      // Fallback: fetch the downloadUri/thumbnailUri directly with OAuth token
      const accessToken = (await oauth2Client.getAccessToken())?.token;
      if (!accessToken) {
        return res.status(401).json({ error: 'Token alinamadi' });
      }

      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });

      if (!response.ok) {
        return res.status(response.status).json({ error: 'Dosya indirilemedi' });
      }

      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      
      if (contentType.startsWith('image/')) {
        res.setHeader('Content-Disposition', 'inline');
      }

      const arrayBuffer = await response.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } else {
      return res.status(400).json({ error: 'resourceName veya url gerekli' });
    }
  } catch (error) {
    console.error('Attachment proxy error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

export default router;
