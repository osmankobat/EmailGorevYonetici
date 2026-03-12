/**
 * Comprehensive integration tests for Google Chat routes (/api/google-chat)
 *
 * Covers: auth-url, callback, status, spaces, messages, send, react,
 *         remove reaction, sync, create-task, disconnect.
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

// Ensure JWT_SECRET is available for the real authenticate middleware
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-testing';

// ---------------------------------------------------------------------------
// Mocks - must be declared before the modules that depend on them are imported
// ---------------------------------------------------------------------------

// Prisma
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    chatSpace: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    chatMessage: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    task: {
      create: jest.fn(),
    },
  },
}));

// googleapis - keep references to inner mock fns so tests can configure them
const mockSpacesList = jest.fn();
const mockMessagesCreate = jest.fn();
const mockMessagesGet = jest.fn();
const mockReactionsCreate = jest.fn();
const mockReactionsList = jest.fn();
const mockReactionsDelete = jest.fn();

jest.unstable_mockModule('googleapis', () => ({
  __esModule: true,
  google: {
    chat: jest.fn(() => ({
      spaces: {
        list: mockSpacesList,
        messages: {
          create: mockMessagesCreate,
          get: mockMessagesGet,
          reactions: {
            create: mockReactionsCreate,
            list: mockReactionsList,
            delete: mockReactionsDelete,
          },
        },
      },
    })),
  },
}));

// GoogleChatService
jest.unstable_mockModule('../../services/GoogleChatService.js', () => ({
  __esModule: true,
  parseJsonArray: jest.fn((v) => {
    if (!v) return [];
    if (typeof v === 'string') {
      try { return JSON.parse(v); } catch { return []; }
    }
    return v;
  }),
  toReactionStorage: jest.fn(() => '[]'),
  toAttachmentStorage: jest.fn(() => '[]'),
  updateLocalReactions: jest.fn(() => '["updated"]'),
  isReauthRequiredError: jest.fn(() => false),
  isInvalidGrantError: jest.fn(() => false),
  createOAuth2Client: jest.fn(),
  getAuthenticatedClient: jest.fn(() => ({ on: jest.fn() })),
  resolveBestSenderName: jest.fn(() => 'Test User'),
  resolveSenderInfo: jest.fn(async () => ({ displayName: 'Test User', email: 'test@example.com' })),
  sanitizeSpaceDisplayName: jest.fn((name) => name),
  syncSpacesInBackground: jest.fn(() => Promise.resolve()),
  syncSpaceMessages: jest.fn(() => Promise.resolve()),
}));

// aiAnalyzer
jest.unstable_mockModule('../../services/aiAnalyzer.js', () => ({
  __esModule: true,
  analyzeEmailForTasks: jest.fn(),
}));

// multer - mock at module level so the route's top-level setup doesn't fail
jest.unstable_mockModule('multer', () => {
  const multerFn = jest.fn(() => ({
    single: jest.fn(() => (req, res, next) => next()),
    array: jest.fn(() => (req, res, next) => next()),
  }));
  multerFn.diskStorage = jest.fn(() => ({}));
  return { __esModule: true, default: multerFn };
});

// ---------------------------------------------------------------------------
// Dynamic imports (after mocks are registered)
// ---------------------------------------------------------------------------
const { default: prisma } = await import('../../lib/prisma.js');
const {
  createOAuth2Client,
  getAuthenticatedClient,
  syncSpacesInBackground,
  syncSpaceMessages,
  isReauthRequiredError,
  isInvalidGrantError,
  parseJsonArray,
  sanitizeSpaceDisplayName,
  resolveBestSenderName,
  toReactionStorage,
  toAttachmentStorage,
  updateLocalReactions,
} = await import('../../services/GoogleChatService.js');
const { analyzeEmailForTasks } = await import('../../services/aiAnalyzer.js');
const { default: googleChatRouter } = await import('../googleChat.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-testing';

/** Build a minimal Express app that mounts the Google Chat router. */
function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/google-chat', googleChatRouter);
  return app;
}

/** Create a valid JWT access token for authenticated routes. */
function createAccessToken(payload = {}) {
  const defaults = {
    id: 1,
    email: 'test@test.com',
    username: 'testuser',
    fullName: 'Test User',
    role: 'user',
  };
  return jwt.sign({ ...defaults, ...payload }, JWT_SECRET, { expiresIn: '1h' });
}

/** Minimal user object returned by prisma. */
function mockUser(overrides = {}) {
  return {
    id: 1,
    email: 'test@test.com',
    username: 'testuser',
    fullName: 'Test User',
    role: 'user',
    isActive: true,
    chatCredentials: JSON.stringify({
      access_token: 'mock-access-token',
      refresh_token: 'mock-refresh-token',
    }),
    chatConnectedAt: new Date('2024-06-01'),
    ...overrides,
  };
}

/** Minimal chatSpace object returned by prisma. */
function mockSpace(overrides = {}) {
  return {
    id: 10,
    userId: 1,
    spaceId: 'spaces/ABC123',
    displayName: 'Test Space',
    spaceType: 'ROOM',
    isActive: true,
    messages: [],
    lastReadAt: null,
    createdAt: new Date('2024-06-01'),
    _count: { messages: 5 },
    ...overrides,
  };
}

/** Minimal chatMessage object returned by prisma. */
function mockMessage(overrides = {}) {
  return {
    id: 100,
    spaceId: 10,
    messageId: 'spaces/ABC123/messages/msg001',
    senderName: 'Test User',
    senderEmail: 'sender@test.com',
    text: 'Hello from chat',
    createTime: new Date('2024-06-15T10:00:00Z'),
    threadId: null,
    reactions: '[]',
    attachments: '[]',
    isSentByMe: false,
    taskCreated: false,
    taskId: null,
    space: mockSpace(),
    task: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Test suites
// ---------------------------------------------------------------------------

describe('Google Chat Routes (/api/google-chat)', () => {
  let app;

  beforeEach(() => {
    app = createApp();
    jest.clearAllMocks();

    // Reset default implementations after clearAllMocks
    syncSpacesInBackground.mockReturnValue(Promise.resolve());
    syncSpaceMessages.mockReturnValue(Promise.resolve());
    isReauthRequiredError.mockReturnValue(false);
    isInvalidGrantError.mockReturnValue(false);
    getAuthenticatedClient.mockReturnValue({ on: jest.fn() });
    sanitizeSpaceDisplayName.mockImplementation((name) => name);
    resolveBestSenderName.mockReturnValue('Test User');
    toReactionStorage.mockReturnValue('[]');
    toAttachmentStorage.mockReturnValue('[]');
    updateLocalReactions.mockReturnValue('["updated"]');
    parseJsonArray.mockImplementation((v) => {
      if (!v) return [];
      if (typeof v === 'string') {
        try { return JSON.parse(v); } catch { return []; }
      }
      return v;
    });
  });

  // =========================================================================
  // 1. GET /api/google-chat/auth-url
  // =========================================================================
  describe('GET /api/google-chat/auth-url', () => {
    it('should return an OAuth URL when authenticated', async () => {
      const token = createAccessToken({ id: 5 });
      const mockOAuth2Client = {
        generateAuthUrl: jest.fn(() => 'https://accounts.google.com/o/oauth2/v2/auth?scope=chat'),
      };
      createOAuth2Client.mockReturnValue(mockOAuth2Client);

      const res = await request(app)
        .get('/api/google-chat/auth-url')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.url).toBe('https://accounts.google.com/o/oauth2/v2/auth?scope=chat');
      expect(createOAuth2Client).toHaveBeenCalled();
      expect(mockOAuth2Client.generateAuthUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          access_type: 'offline',
          scope: expect.arrayContaining([
            'https://www.googleapis.com/auth/chat.spaces.readonly',
            'https://www.googleapis.com/auth/chat.messages.readonly',
          ]),
          state: '5',
          prompt: 'consent',
        })
      );
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .get('/api/google-chat/auth-url')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 2. GET /api/google-chat/callback
  // =========================================================================
  describe('GET /api/google-chat/callback', () => {
    it('should exchange code for tokens and redirect on success', async () => {
      const mockOAuth2Client = {
        getToken: jest.fn(() => Promise.resolve({
          tokens: { access_token: 'new-at', refresh_token: 'new-rt' },
        })),
      };
      createOAuth2Client.mockReturnValue(mockOAuth2Client);
      prisma.user.update.mockResolvedValue(mockUser());

      const res = await request(app)
        .get('/api/google-chat/callback')
        .query({ code: 'auth-code-123', state: '1' })
        .expect(302);

      expect(res.headers.location).toContain('/settings?chat=connected');
      expect(mockOAuth2Client.getToken).toHaveBeenCalledWith('auth-code-123');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          chatCredentials: JSON.stringify({ access_token: 'new-at', refresh_token: 'new-rt' }),
          chatConnectedAt: expect.any(Date),
        },
      });
    });

    it('should redirect with error when state is invalid (no userId)', async () => {
      const res = await request(app)
        .get('/api/google-chat/callback')
        .query({ code: 'auth-code-123', state: 'invalid' })
        .expect(302);

      expect(res.headers.location).toContain('chat=error');
      expect(res.headers.location).toContain('invalid_state');
    });

    it('should redirect with error when getToken fails', async () => {
      const mockOAuth2Client = {
        getToken: jest.fn(() => Promise.reject(new Error('Token exchange failed'))),
      };
      createOAuth2Client.mockReturnValue(mockOAuth2Client);

      const res = await request(app)
        .get('/api/google-chat/callback')
        .query({ code: 'bad-code', state: '1' })
        .expect(302);

      expect(res.headers.location).toContain('chat=error');
      expect(res.headers.location).toContain('oauth_callback_failed');
    });
  });

  // =========================================================================
  // 3. GET /api/google-chat/status
  // =========================================================================
  describe('GET /api/google-chat/status', () => {
    it('should return connected=true when user has chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockResolvedValue({
        chatCredentials: '{"access_token":"at"}',
        chatConnectedAt: new Date('2024-06-01'),
      });

      const res = await request(app)
        .get('/api/google-chat/status')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.connected).toBe(true);
      expect(res.body.connectedAt).toBeDefined();
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: { chatCredentials: true, chatConnectedAt: true },
      });
    });

    it('should return connected=false when user has no chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockResolvedValue({
        chatCredentials: null,
        chatConnectedAt: null,
      });

      const res = await request(app)
        .get('/api/google-chat/status')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.connected).toBe(false);
      expect(res.body.connectedAt).toBeNull();
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .get('/api/google-chat/status')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on unexpected errors', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockRejectedValue(new Error('DB read error'));

      const res = await request(app)
        .get('/api/google-chat/status')
        .set('Cookie', `accessToken=${token}`)
        .expect(500);

      expect(res.body.error).toBe('DB read error');
    });
  });

  // =========================================================================
  // 4. GET /api/google-chat/spaces
  // =========================================================================
  describe('GET /api/google-chat/spaces', () => {
    it('should return cached spaces from DB and trigger background sync', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser();
      const cachedSpaces = [mockSpace(), mockSpace({ id: 11, displayName: 'Space 2' })];

      prisma.user.findUnique.mockResolvedValue(user);
      prisma.chatSpace.findMany.mockResolvedValue(cachedSpaces);

      const res = await request(app)
        .get('/api/google-chat/spaces')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body[0].displayName).toBe('Test Space');
      expect(res.body[1].displayName).toBe('Space 2');
      expect(syncSpacesInBackground).toHaveBeenCalledWith(1);
    });

    it('should fetch from Google API on first load when no cached spaces exist', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser();

      prisma.user.findUnique.mockResolvedValue(user);
      // First call returns empty (no cache), second call returns fresh data
      prisma.chatSpace.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([mockSpace()]);
      prisma.chatSpace.upsert.mockResolvedValue(mockSpace());

      mockSpacesList.mockResolvedValue({
        data: {
          spaces: [
            { name: 'spaces/ABC123', displayName: 'Test Space', type: 'ROOM', spaceType: 'SPACE' },
          ],
        },
      });

      const res = await request(app)
        .get('/api/google-chat/spaces')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(getAuthenticatedClient).toHaveBeenCalled();
      expect(mockSpacesList).toHaveBeenCalledWith({ pageSize: 100 });
      expect(prisma.chatSpace.upsert).toHaveBeenCalled();
      expect(syncSpacesInBackground).toHaveBeenCalledWith(1);
    });

    it('should return 400 when user has no chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser({ chatCredentials: null });

      prisma.user.findUnique.mockResolvedValue(user);

      const res = await request(app)
        .get('/api/google-chat/spaces')
        .set('Cookie', `accessToken=${token}`)
        .expect(400);

      expect(res.body.error).toContain('baglantisi gerekli');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .get('/api/google-chat/spaces')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 403 with CHAT_REAUTH_REQUIRED when permissions are missing on first load', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser();

      prisma.user.findUnique.mockResolvedValue(user);
      prisma.chatSpace.findMany.mockResolvedValueOnce([]); // no cache

      const permError = new Error('Insufficient Permission');
      mockSpacesList.mockRejectedValue(permError);
      isReauthRequiredError.mockReturnValue(true);

      const res = await request(app)
        .get('/api/google-chat/spaces')
        .set('Cookie', `accessToken=${token}`)
        .expect(403);

      expect(res.body.code).toBe('CHAT_REAUTH_REQUIRED');
    });

    it('should return 401 with CHAT_CONNECTION_EXPIRED on invalid grant error during first load', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser();

      prisma.user.findUnique.mockResolvedValue(user);
      prisma.chatSpace.findMany.mockResolvedValueOnce([]); // no cache
      prisma.user.update.mockResolvedValue(user);

      const grantError = new Error('invalid_grant');
      mockSpacesList.mockRejectedValue(grantError);
      isReauthRequiredError.mockReturnValue(false);
      isInvalidGrantError.mockReturnValue(true);

      const res = await request(app)
        .get('/api/google-chat/spaces')
        .set('Cookie', `accessToken=${token}`)
        .expect(401);

      expect(res.body.code).toBe('CHAT_CONNECTION_EXPIRED');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { chatCredentials: null, chatConnectedAt: null },
      });
    });
  });

  // =========================================================================
  // 5. GET /api/google-chat/spaces/:id/messages
  // =========================================================================
  describe('GET /api/google-chat/spaces/:id/messages', () => {
    it('should return messages from DB when cache exists (messageCount > 0)', async () => {
      const token = createAccessToken({ id: 1 });
      const space = mockSpace();
      const user = mockUser();
      const messages = [
        mockMessage({ id: 100, text: 'Hello' }),
        mockMessage({ id: 101, text: 'World' }),
      ];

      prisma.chatSpace.findFirst.mockResolvedValue(space);
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.chatMessage.count
        .mockResolvedValueOnce(10) // messageCount > 0
        .mockResolvedValueOnce(0)  // unknownCount = 0
        .mockResolvedValueOnce(2); // total count for pagination
      prisma.chatMessage.findMany.mockResolvedValue(messages);

      const res = await request(app)
        .get('/api/google-chat/spaces/10/messages')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.messages).toHaveLength(2);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.page).toBe(1);
      expect(res.body.pagination.limit).toBe(50);
      expect(res.body.pagination.total).toBe(2);
    });

    it('should perform blocking sync on first load (messageCount === 0)', async () => {
      const token = createAccessToken({ id: 1 });
      const space = mockSpace();
      const user = mockUser();

      prisma.chatSpace.findFirst.mockResolvedValue(space);
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.chatMessage.count
        .mockResolvedValueOnce(0) // messageCount = 0 -> blocking sync
        .mockResolvedValueOnce(1); // total after sync
      prisma.chatMessage.findMany.mockResolvedValue([mockMessage()]);

      const res = await request(app)
        .get('/api/google-chat/spaces/10/messages')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      // syncSpaceMessages should have been awaited (blocking)
      expect(syncSpaceMessages).toHaveBeenCalledWith(
        space,
        user,
        expect.anything() // oauth2Client
      );
      expect(res.body.messages).toHaveLength(1);
    });

    it('should return 404 when space is not found', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatSpace.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(mockUser());

      const res = await request(app)
        .get('/api/google-chat/spaces/999/messages')
        .set('Cookie', `accessToken=${token}`)
        .expect(404);

      expect(res.body.error).toContain('bulunamadi');
    });

    it('should return 400 when user has no chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatSpace.findFirst.mockResolvedValue(mockSpace());
      prisma.user.findUnique.mockResolvedValue(mockUser({ chatCredentials: null }));

      const res = await request(app)
        .get('/api/google-chat/spaces/10/messages')
        .set('Cookie', `accessToken=${token}`)
        .expect(400);

      expect(res.body.error).toContain('baglantisi gerekli');
    });

    it('should support pagination query params', async () => {
      const token = createAccessToken({ id: 1 });
      const space = mockSpace();
      const user = mockUser();

      prisma.chatSpace.findFirst.mockResolvedValue(space);
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.chatMessage.count
        .mockResolvedValueOnce(100) // messageCount
        .mockResolvedValueOnce(0)   // unknownCount
        .mockResolvedValueOnce(100); // total
      prisma.chatMessage.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/google-chat/spaces/10/messages?page=3&limit=20')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.pagination.page).toBe(3);
      expect(res.body.pagination.limit).toBe(20);
      expect(prisma.chatMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 40, // (3-1) * 20
          take: 20,
        })
      );
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .get('/api/google-chat/spaces/10/messages')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 6. POST /api/google-chat/spaces/:id/send
  // =========================================================================
  describe('POST /api/google-chat/spaces/:id/send', () => {
    it('should send a message and return the created message', async () => {
      const token = createAccessToken({ id: 1 });
      const space = mockSpace();
      const user = mockUser();

      prisma.chatSpace.findFirst.mockResolvedValue(space);
      prisma.user.findUnique.mockResolvedValue(user);

      mockMessagesCreate.mockResolvedValue({
        data: {
          name: 'spaces/ABC123/messages/newMsg001',
          text: 'Hello!',
          createTime: '2024-06-15T12:00:00Z',
          sender: { displayName: 'Test User', email: 'test@test.com', name: 'users/123' },
          thread: { name: 'spaces/ABC123/threads/t1' },
          emojiReactionSummaries: null,
          attachment: null,
        },
      });

      const savedMessage = mockMessage({
        id: 200,
        messageId: 'spaces/ABC123/messages/newMsg001',
        text: 'Hello!',
        isSentByMe: true,
        task: null,
      });
      prisma.chatMessage.upsert.mockResolvedValue(savedMessage);

      const res = await request(app)
        .post('/api/google-chat/spaces/10/send')
        .set('Cookie', `accessToken=${token}`)
        .send({ text: 'Hello!' })
        .expect(201);

      expect(res.body.message).toBeDefined();
      expect(res.body.message.text).toBe('Hello!');
      expect(res.body.message.isSentByMe).toBe(true);
      expect(mockMessagesCreate).toHaveBeenCalledWith({
        parent: 'spaces/ABC123',
        requestBody: { text: 'Hello!' },
      });
    });

    it('should send a message with threadId', async () => {
      const token = createAccessToken({ id: 1 });
      const space = mockSpace();
      const user = mockUser();

      prisma.chatSpace.findFirst.mockResolvedValue(space);
      prisma.user.findUnique.mockResolvedValue(user);
      mockMessagesCreate.mockResolvedValue({
        data: {
          name: 'spaces/ABC123/messages/newMsg002',
          text: 'Reply!',
          thread: { name: 'spaces/ABC123/threads/t1' },
          sender: {},
        },
      });
      prisma.chatMessage.upsert.mockResolvedValue(mockMessage({ text: 'Reply!' }));

      await request(app)
        .post('/api/google-chat/spaces/10/send')
        .set('Cookie', `accessToken=${token}`)
        .send({ text: 'Reply!', threadId: 'spaces/ABC123/threads/t1' })
        .expect(201);

      expect(mockMessagesCreate).toHaveBeenCalledWith({
        parent: 'spaces/ABC123',
        requestBody: {
          text: 'Reply!',
          thread: { name: 'spaces/ABC123/threads/t1' },
        },
        messageReplyOption: 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD',
      });
    });

    it('should return 400 when text is missing', async () => {
      const token = createAccessToken({ id: 1 });

      const res = await request(app)
        .post('/api/google-chat/spaces/10/send')
        .set('Cookie', `accessToken=${token}`)
        .send({})
        .expect(400);

      expect(res.body.error).toContain('Mesaj metni gerekli');
    });

    it('should return 400 when text is empty/whitespace', async () => {
      const token = createAccessToken({ id: 1 });

      const res = await request(app)
        .post('/api/google-chat/spaces/10/send')
        .set('Cookie', `accessToken=${token}`)
        .send({ text: '   ' })
        .expect(400);

      expect(res.body.error).toContain('Mesaj metni gerekli');
    });

    it('should return 404 when space is not found', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatSpace.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(mockUser());

      const res = await request(app)
        .post('/api/google-chat/spaces/999/send')
        .set('Cookie', `accessToken=${token}`)
        .send({ text: 'Hello!' })
        .expect(404);

      expect(res.body.error).toContain('bulunamadi');
    });

    it('should return 400 when user has no chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatSpace.findFirst.mockResolvedValue(mockSpace());
      prisma.user.findUnique.mockResolvedValue(mockUser({ chatCredentials: null }));

      const res = await request(app)
        .post('/api/google-chat/spaces/10/send')
        .set('Cookie', `accessToken=${token}`)
        .send({ text: 'Hello!' })
        .expect(400);

      expect(res.body.error).toContain('baglantisi gerekli');
    });

    it('should return 500 on Google API errors', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatSpace.findFirst.mockResolvedValue(mockSpace());
      prisma.user.findUnique.mockResolvedValue(mockUser());
      mockMessagesCreate.mockRejectedValue(new Error('Google API error'));

      const res = await request(app)
        .post('/api/google-chat/spaces/10/send')
        .set('Cookie', `accessToken=${token}`)
        .send({ text: 'Hello!' })
        .expect(500);

      expect(res.body.error).toBe('Google API error');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/google-chat/spaces/10/send')
        .send({ text: 'Hello!' })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 7. POST /api/google-chat/messages/:id/react
  // =========================================================================
  describe('POST /api/google-chat/messages/:id/react', () => {
    it('should add a reaction to a message', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ id: 100, space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsCreate.mockResolvedValue({});
      mockMessagesGet.mockResolvedValue({
        data: { emojiReactionSummaries: [{ emoji: { unicode: '👍' }, reactionCount: 1 }] },
      });
      toReactionStorage.mockReturnValue('[{"emoji":"👍","count":1}]');
      prisma.chatMessage.update.mockResolvedValue({
        ...message,
        reactions: '[{"emoji":"👍","count":1}]',
      });
      parseJsonArray.mockReturnValue([{ emoji: '👍', count: 1 }]);

      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(200);

      expect(res.body.reactions).toBeDefined();
      expect(mockReactionsCreate).toHaveBeenCalledWith({
        parent: 'spaces/ABC123/messages/msg001',
        requestBody: { emoji: { unicode: '👍' } },
      });
    });

    it('should return 400 when emoji is missing', async () => {
      const token = createAccessToken({ id: 1 });

      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({})
        .expect(400);

      expect(res.body.error).toContain('Emoji gerekli');
    });

    it('should return 404 when message is not found', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatMessage.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(mockUser());

      const res = await request(app)
        .post('/api/google-chat/messages/999/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(404);

      expect(res.body.error).toContain('bulunamadi');
    });

    it('should return 403 when user does not own the space', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 999 }) });

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(mockUser());

      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(403);

      expect(res.body.error).toContain('Yetkisiz');
    });

    it('should return 400 when user has no chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 1 }) });

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(mockUser({ chatCredentials: null }));

      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(400);

      expect(res.body.error).toContain('baglantisi gerekli');
    });

    it('should still succeed using local fallback when refreshing reactions fails', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ id: 100, space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsCreate.mockResolvedValue({});
      // Refreshing from Google API fails -> fallback to local update
      mockMessagesGet.mockRejectedValue(new Error('Network error'));
      updateLocalReactions.mockReturnValue('[{"emoji":"👍","count":1}]');
      prisma.chatMessage.update.mockResolvedValue({
        ...message,
        reactions: '[{"emoji":"👍","count":1}]',
      });
      parseJsonArray.mockReturnValue([{ emoji: '👍', count: 1 }]);

      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(200);

      expect(res.body.reactions).toBeDefined();
      expect(updateLocalReactions).toHaveBeenCalled();
    });

    it('should return 403 with CHAT_REAUTH_REQUIRED on permission error', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsCreate.mockRejectedValue(new Error('Insufficient Permission'));
      isReauthRequiredError.mockReturnValue(true);

      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(403);

      expect(res.body.code).toBe('CHAT_REAUTH_REQUIRED');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/google-chat/messages/100/react')
        .send({ emoji: '👍' })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 8. DELETE /api/google-chat/messages/:id/react
  // =========================================================================
  describe('DELETE /api/google-chat/messages/:id/react', () => {
    it('should remove a reaction from a message', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ id: 100, space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsList.mockResolvedValue({
        data: {
          reactions: [
            { name: 'spaces/ABC123/messages/msg001/reactions/r1', emoji: { unicode: '👍' } },
          ],
        },
      });
      mockReactionsDelete.mockResolvedValue({});
      mockMessagesGet.mockResolvedValue({
        data: { emojiReactionSummaries: [] },
      });
      toReactionStorage.mockReturnValue('[]');
      prisma.chatMessage.update.mockResolvedValue({ ...message, reactions: '[]' });
      parseJsonArray.mockReturnValue([]);

      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(200);

      expect(res.body.reactions).toEqual([]);
      expect(mockReactionsList).toHaveBeenCalledWith({
        parent: 'spaces/ABC123/messages/msg001',
        pageSize: 100,
      });
      expect(mockReactionsDelete).toHaveBeenCalledWith({
        name: 'spaces/ABC123/messages/msg001/reactions/r1',
      });
    });

    it('should return 400 when emoji is missing', async () => {
      const token = createAccessToken({ id: 1 });

      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({})
        .expect(400);

      expect(res.body.error).toContain('Emoji gerekli');
    });

    it('should return 404 when message is not found', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatMessage.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(mockUser());

      const res = await request(app)
        .delete('/api/google-chat/messages/999/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(404);

      expect(res.body.error).toContain('bulunamadi');
    });

    it('should return 403 when user does not own the space', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 999 }) });

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(mockUser());

      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(403);

      expect(res.body.error).toContain('Yetkisiz');
    });

    it('should return 404 when matching reaction is not found on Google API', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ id: 100, space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsList.mockResolvedValue({
        data: {
          reactions: [
            { name: 'spaces/ABC123/messages/msg001/reactions/r1', emoji: { unicode: '😀' } },
          ],
        },
      });

      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(404);

      expect(res.body.error).toContain('reaction bulunamadi');
    });

    it('should return 403 with CHAT_REAUTH_REQUIRED on permission error', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsList.mockRejectedValue(new Error('Insufficient Permission'));
      isReauthRequiredError.mockReturnValue(true);

      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(403);

      expect(res.body.code).toBe('CHAT_REAUTH_REQUIRED');
    });

    it('should return 401 with CHAT_CONNECTION_EXPIRED on invalid grant error', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 1 }) });
      const user = mockUser();

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      prisma.user.findUnique.mockResolvedValue(user);
      mockReactionsList.mockRejectedValue(new Error('invalid_grant'));
      isReauthRequiredError.mockReturnValue(false);
      isInvalidGrantError.mockReturnValue(true);
      prisma.user.update.mockResolvedValue(user);

      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .set('Cookie', `accessToken=${token}`)
        .send({ emoji: '👍' })
        .expect(401);

      expect(res.body.code).toBe('CHAT_CONNECTION_EXPIRED');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { chatCredentials: null, chatConnectedAt: null },
      });
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .delete('/api/google-chat/messages/100/react')
        .send({ emoji: '👍' })
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 9. POST /api/google-chat/sync
  // =========================================================================
  describe('POST /api/google-chat/sync', () => {
    it('should start sync and return immediately with success', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser();

      prisma.user.findUnique.mockResolvedValue(user);

      const res = await request(app)
        .post('/api/google-chat/sync')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('sync_started');
    });

    it('should return 400 when user has no chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });
      const user = mockUser({ chatCredentials: null });

      prisma.user.findUnique.mockResolvedValue(user);

      const res = await request(app)
        .post('/api/google-chat/sync')
        .set('Cookie', `accessToken=${token}`)
        .expect(400);

      expect(res.body.error).toContain('baglantisi gerekli');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/google-chat/sync')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on unexpected errors', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockRejectedValue(new Error('DB connection lost'));

      const res = await request(app)
        .post('/api/google-chat/sync')
        .set('Cookie', `accessToken=${token}`)
        .expect(500);

      expect(res.body.error).toBe('DB connection lost');
    });
  });

  // =========================================================================
  // 10. POST /api/google-chat/messages/:id/create-task
  // =========================================================================
  describe('POST /api/google-chat/messages/:id/create-task', () => {
    it('should create a task from a chat message', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({
        id: 100,
        text: 'Please review the PR by Friday',
        space: mockSpace({ userId: 1, displayName: 'Engineering' }),
      });

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      analyzeEmailForTasks.mockResolvedValue({
        title: 'Review the PR',
        description: 'Please review the PR by Friday',
        priority: 'high',
        category: 'development',
        confidence: 0.85,
        tags: ['review', 'PR'],
        dueDate: '2024-06-20',
      });

      const createdTask = {
        id: 50,
        title: 'Review the PR',
        description: 'Please review the PR by Friday',
        priority: 'high',
        category: 'development',
        confidence: 0.85,
        tags: '["review","PR"]',
        assigneeId: 1,
        dueDate: new Date('2024-06-20'),
      };
      prisma.task.create.mockResolvedValue(createdTask);
      prisma.chatMessage.update.mockResolvedValue({ ...message, taskCreated: true, taskId: 50 });

      const res = await request(app)
        .post('/api/google-chat/messages/100/create-task')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.task).toBeDefined();
      expect(res.body.task.id).toBe(50);
      expect(res.body.task.title).toBe('Review the PR');
      expect(res.body.task.priority).toBe('high');

      expect(analyzeEmailForTasks).toHaveBeenCalledWith({
        subject: 'Chat: Engineering',
        from: 'sender@test.com',
        body: 'Please review the PR by Friday',
      });

      expect(prisma.task.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: 'Review the PR',
          priority: 'high',
          category: 'development',
          assigneeId: 1,
        }),
      });

      expect(prisma.chatMessage.update).toHaveBeenCalledWith({
        where: { id: 100 },
        data: { taskCreated: true, taskId: 50 },
      });
    });

    it('should return 400 when task already created for this message', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({
        id: 100,
        taskCreated: true,
        space: mockSpace({ userId: 1 }),
      });

      prisma.chatMessage.findUnique.mockResolvedValue(message);

      const res = await request(app)
        .post('/api/google-chat/messages/100/create-task')
        .set('Cookie', `accessToken=${token}`)
        .expect(400);

      expect(res.body.error).toContain('zaten gorev olusturulmus');
      expect(prisma.task.create).not.toHaveBeenCalled();
    });

    it('should return 404 when message is not found', async () => {
      const token = createAccessToken({ id: 1 });

      prisma.chatMessage.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/google-chat/messages/999/create-task')
        .set('Cookie', `accessToken=${token}`)
        .expect(404);

      expect(res.body.error).toContain('bulunamadi');
    });

    it('should return 403 when user does not own the space', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({ space: mockSpace({ userId: 999 }) });

      prisma.chatMessage.findUnique.mockResolvedValue(message);

      const res = await request(app)
        .post('/api/google-chat/messages/100/create-task')
        .set('Cookie', `accessToken=${token}`)
        .expect(403);

      expect(res.body.error).toContain('Yetkisiz');
    });

    it('should use fallback values when AI analysis returns empty fields', async () => {
      const token = createAccessToken({ id: 1 });
      const message = mockMessage({
        id: 100,
        text: 'Short msg',
        senderEmail: null,
        senderName: 'Ahmet',
        space: mockSpace({ userId: 1, displayName: null }),
      });

      prisma.chatMessage.findUnique.mockResolvedValue(message);
      analyzeEmailForTasks.mockResolvedValue({
        title: null,
        description: null,
        priority: null,
        category: null,
        confidence: null,
        tags: null,
        dueDate: null,
      });

      const createdTask = {
        id: 51,
        title: 'Chat gorevi: Short msg',
        description: 'Short msg',
        priority: 'medium',
        category: 'general',
        confidence: 0.5,
        tags: '[]',
        assigneeId: 1,
        dueDate: null,
      };
      prisma.task.create.mockResolvedValue(createdTask);
      prisma.chatMessage.update.mockResolvedValue({ ...message, taskCreated: true, taskId: 51 });

      const res = await request(app)
        .post('/api/google-chat/messages/100/create-task')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.task.title).toBe('Chat gorevi: Short msg');
      expect(res.body.task.priority).toBe('medium');
      expect(res.body.task.category).toBe('general');

      // Uses senderName as fallback since senderEmail is null
      expect(analyzeEmailForTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'Ahmet',
        })
      );
    });

    it('should return 500 on unexpected errors', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.chatMessage.findUnique.mockRejectedValue(new Error('DB timeout'));

      const res = await request(app)
        .post('/api/google-chat/messages/100/create-task')
        .set('Cookie', `accessToken=${token}`)
        .expect(500);

      expect(res.body.error).toBe('DB timeout');
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/google-chat/messages/100/create-task')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });

  // =========================================================================
  // 11. DELETE /api/google-chat/disconnect
  // =========================================================================
  describe('DELETE /api/google-chat/disconnect', () => {
    it('should disconnect and clear chatCredentials', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.update.mockResolvedValue(mockUser({ chatCredentials: null, chatConnectedAt: null }));

      const res = await request(app)
        .delete('/api/google-chat/disconnect')
        .set('Cookie', `accessToken=${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { chatCredentials: null, chatConnectedAt: null },
      });
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .delete('/api/google-chat/disconnect')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on unexpected errors', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.update.mockRejectedValue(new Error('DB write error'));

      const res = await request(app)
        .delete('/api/google-chat/disconnect')
        .set('Cookie', `accessToken=${token}`)
        .expect(500);

      expect(res.body.error).toBe('DB write error');
    });
  });

  // =========================================================================
  // 12. AUTH MIDDLEWARE INTEGRATION
  // =========================================================================
  describe('Auth middleware integration', () => {
    it('should accept token via Authorization header (Bearer)', async () => {
      const token = createAccessToken({ id: 1 });
      prisma.user.findUnique.mockResolvedValue({
        chatCredentials: '{"access_token":"at"}',
        chatConnectedAt: new Date(),
      });

      const res = await request(app)
        .get('/api/google-chat/status')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.connected).toBe(true);
    });

    it('should reject expired access tokens', async () => {
      const expired = jwt.sign(
        { id: 1, email: 'a@b.com', role: 'user' },
        JWT_SECRET,
        { expiresIn: '-1h' }
      );

      const res = await request(app)
        .get('/api/google-chat/status')
        .set('Cookie', `accessToken=${expired}`)
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should reject tokens signed with wrong secret', async () => {
      const badToken = jwt.sign(
        { id: 1, email: 'a@b.com', role: 'user' },
        'wrong-secret',
        { expiresIn: '1h' }
      );

      const res = await request(app)
        .get('/api/google-chat/status')
        .set('Cookie', `accessToken=${badToken}`)
        .expect(401);

      expect(res.body.error).toBeDefined();
    });
  });
});
