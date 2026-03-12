/**
 * Comprehensive integration tests for Gmail routes (/api/gmail)
 *
 * Covers: auth-url, callback, sync, messages, attachments, create-task,
 *         status, profile, send, settings, disconnect.
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';

// ---------------------------------------------------------------------------
// Shared mock instances – defined before mocks so factories can close over them
// ---------------------------------------------------------------------------

const mockOAuth2Instance = {
  generateAuthUrl: jest.fn(),
  getToken: jest.fn(),
  setCredentials: jest.fn(),
  on: jest.fn(),
};

const mockGmailClient = {
  users: {
    messages: {
      list: jest.fn(),
      get: jest.fn(),
      send: jest.fn(),
      attachments: { get: jest.fn() },
    },
    getProfile: jest.fn(),
    settings: { sendAs: { list: jest.fn() } },
  },
};

// ---------------------------------------------------------------------------
// Mocks – must be declared before the modules that depend on them are imported
// ---------------------------------------------------------------------------

// Prisma
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    task: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    emailSync: {
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
  },
}));

// googleapis
jest.unstable_mockModule('googleapis', () => ({
  __esModule: true,
  google: {
    auth: {
      OAuth2: jest.fn(() => mockOAuth2Instance),
    },
    gmail: jest.fn(() => mockGmailClient),
  },
}));

// AI Analyzer
jest.unstable_mockModule('../../services/aiAnalyzer.js', () => ({
  __esModule: true,
  analyzeEmailForTasks: jest.fn(),
}));

// Auth middleware – mocked to inject req.user and call next()
jest.unstable_mockModule('../../middleware/auth.js', () => ({
  __esModule: true,
  authenticate: jest.fn((req, res, next) => {
    req.user = { id: 1, email: 'test@test.com' };
    next();
  }),
}));

// ---------------------------------------------------------------------------
// Dynamic imports (after mocks are registered)
// ---------------------------------------------------------------------------
const { default: prisma } = await import('../../lib/prisma.js');
const { google } = await import('googleapis');
const { analyzeEmailForTasks } = await import('../../services/aiAnalyzer.js');
const { authenticate } = await import('../../middleware/auth.js');
const { default: gmailRouter } = await import('../gmail.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal Express app that mounts the gmail router. */
function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/gmail', gmailRouter);
  return app;
}

/** Encode a string to base64 (compatible with decodeBase64Url in gmail.js). */
function toBase64(str) {
  return Buffer.from(str, 'utf-8').toString('base64');
}

/** Minimal user object returned by prisma with Google credentials. */
function mockUser(overrides = {}) {
  return {
    id: 1,
    email: 'test@test.com',
    username: 'testuser',
    fullName: 'Test User',
    googleCredentials: JSON.stringify({ access_token: 'ya29.test', refresh_token: 'rt-test' }),
    gmailConnectedAt: new Date('2024-06-01'),
    gmailAutoSync: false,
    gmailSyncInterval: 1800,
    gmailAutoTaskCreation: true,
    ...overrides,
  };
}

/** Create a mock Gmail message response matching the Google API format. */
function mockGmailMessage(overrides = {}) {
  const id = overrides.id || 'msg-001';
  return {
    data: {
      id,
      threadId: overrides.threadId || 'thread-001',
      snippet: overrides.snippet || 'Preview text...',
      internalDate: overrides.internalDate || '1700000000000',
      labelIds: overrides.labelIds || ['INBOX', 'UNREAD'],
      payload: {
        headers: [
          { name: 'Subject', value: overrides.subject || 'Test Subject' },
          { name: 'From', value: overrides.from || 'sender@example.com' },
          { name: 'Date', value: overrides.date || 'Mon, 1 Jan 2024 00:00:00 +0000' },
        ],
        body: { data: toBase64(overrides.body || 'Email body text') },
        mimeType: 'text/plain',
        ...(overrides.payload || {}),
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Environment variables
// ---------------------------------------------------------------------------
process.env.GMAIL_CLIENT_ID = 'test-client-id';
process.env.GMAIL_CLIENT_SECRET = 'test-client-secret';
process.env.GMAIL_REDIRECT_URI = 'http://localhost:3000/api/gmail/callback';
process.env.FRONTEND_URL = 'http://localhost:5173';

// ---------------------------------------------------------------------------
// Test suites
// ---------------------------------------------------------------------------

describe('Gmail Routes (/api/gmail)', () => {
  let app;

  beforeEach(() => {
    app = createApp();
    jest.clearAllMocks();

    // Re-set authenticate implementation after clearAllMocks wipes it
    authenticate.mockImplementation((req, res, next) => {
      req.user = { id: 1, email: 'test@test.com' };
      next();
    });
  });

  // =========================================================================
  // 1. GET /api/gmail/auth-url
  // =========================================================================
  describe('GET /api/gmail/auth-url', () => {
    it('should return an OAuth authorization URL', async () => {
      mockOAuth2Instance.generateAuthUrl.mockReturnValue(
        'https://accounts.google.com/o/oauth2/v2/auth?scope=gmail&state=1'
      );

      const res = await request(app)
        .get('/api/gmail/auth-url')
        .expect(200);

      expect(res.body.url).toBe(
        'https://accounts.google.com/o/oauth2/v2/auth?scope=gmail&state=1'
      );

      expect(mockOAuth2Instance.generateAuthUrl).toHaveBeenCalledWith({
        access_type: 'offline',
        prompt: 'consent',
        scope: [
          'https://www.googleapis.com/auth/gmail.readonly',
          'https://www.googleapis.com/auth/gmail.send',
          'https://www.googleapis.com/auth/gmail.modify',
        ],
        state: '1',
      });
    });

    it('should pass the authenticated user id as the state parameter', async () => {
      authenticate.mockImplementation((req, res, next) => {
        req.user = { id: 42, email: 'user42@test.com' };
        next();
      });
      mockOAuth2Instance.generateAuthUrl.mockReturnValue('https://accounts.google.com/auth');

      await request(app)
        .get('/api/gmail/auth-url')
        .expect(200);

      expect(mockOAuth2Instance.generateAuthUrl).toHaveBeenCalledWith(
        expect.objectContaining({ state: '42' })
      );
    });
  });

  // =========================================================================
  // 2. GET /api/gmail/callback
  // =========================================================================
  describe('GET /api/gmail/callback', () => {
    it('should exchange code for tokens and redirect to success URL', async () => {
      const tokens = { access_token: 'ya29.new', refresh_token: 'rt-new' };
      mockOAuth2Instance.getToken.mockResolvedValue({ tokens });
      prisma.user.update.mockResolvedValue(mockUser());

      const res = await request(app)
        .get('/api/gmail/callback')
        .query({ code: 'auth-code-123', state: '1' })
        .expect(302);

      expect(res.headers.location).toBe('http://localhost:5173/settings?gmail=connected');

      expect(mockOAuth2Instance.getToken).toHaveBeenCalledWith('auth-code-123');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          googleCredentials: JSON.stringify(tokens),
          gmailConnectedAt: expect.any(Date),
        },
      });
    });

    it('should redirect to error URL when state is invalid (no userId)', async () => {
      const res = await request(app)
        .get('/api/gmail/callback')
        .query({ code: 'auth-code-123', state: 'invalid' })
        .expect(302);

      expect(res.headers.location).toBe(
        'http://localhost:5173/settings?gmail=error&message=invalid_state'
      );
      expect(mockOAuth2Instance.getToken).not.toHaveBeenCalled();
    });

    it('should redirect to error URL when getToken throws an error', async () => {
      mockOAuth2Instance.getToken.mockRejectedValue(new Error('invalid_grant'));
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/gmail/callback')
        .query({ code: 'bad-code', state: '1' })
        .expect(302);

      expect(res.headers.location).toContain('gmail=error');
      expect(res.headers.location).toContain('oauth_invalid_grant');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          googleCredentials: null,
          gmailConnectedAt: null,
          gmailAutoSync: false,
        },
      });
    });

    it('should redirect to error URL when state is missing', async () => {
      const res = await request(app)
        .get('/api/gmail/callback')
        .query({ code: 'auth-code-123' })
        .expect(302);

      expect(res.headers.location).toContain('gmail=error');
      expect(res.headers.location).toContain('invalid_state');
    });
  });

  // =========================================================================
  // 3. POST /api/gmail/sync
  // =========================================================================
  describe('POST /api/gmail/sync', () => {
    it('should sync emails and create tasks from unread messages', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 100 });
      prisma.emailSync.update.mockResolvedValue({});

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: {
          messages: [{ id: 'msg-1' }, { id: 'msg-2' }],
        },
      });

      const emailPayload1 = mockGmailMessage({ id: 'msg-1', subject: 'Review PR', from: 'lead@company.com', body: 'Please review the PR.' });
      const emailPayload2 = mockGmailMessage({ id: 'msg-2', subject: 'Hello', from: 'friend@example.com', body: 'How are you?' });

      mockGmailClient.users.messages.get
        .mockResolvedValueOnce(emailPayload1)
        .mockResolvedValueOnce(emailPayload2);

      // msg-1: no existing task
      // msg-2: no existing task
      prisma.task.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      // AI analysis: msg-1 is a task, msg-2 is not
      analyzeEmailForTasks
        .mockResolvedValueOnce({
          isTask: true,
          title: 'Review PR',
          description: 'Please review the PR.',
          priority: 'high',
          category: 'development',
          confidence: 0.9,
          tags: ['code-review'],
          dueDate: null,
        })
        .mockResolvedValueOnce({
          isTask: false,
        });

      const createdTask = {
        id: 50,
        title: 'Review PR',
        description: 'Please review the PR.',
        emailSubject: 'Review PR',
        emailFrom: 'lead@company.com',
        emailId: 'msg-1',
        priority: 'high',
        category: 'development',
        confidence: 0.9,
        tags: '["code-review"]',
        assigneeId: 1,
      };
      prisma.task.create.mockResolvedValue(createdTask);

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(200);

      expect(res.body.synced).toBe(1);
      expect(res.body.emailsProcessed).toBe(2);
      expect(res.body.tasks).toHaveLength(1);
      expect(res.body.tasks[0].title).toBe('Review PR');

      expect(prisma.emailSync.create).toHaveBeenCalledWith({
        data: { userId: 1, status: 'in_progress', emailsProcessed: 0, tasksCreated: 0 },
      });

      expect(prisma.emailSync.update).toHaveBeenCalledWith({
        where: { id: 100 },
        data: { emailsProcessed: 2, tasksCreated: 1, status: 'success' },
      });
    });

    it('should skip messages that already have tasks', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 101 });
      prisma.emailSync.update.mockResolvedValue({});

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [{ id: 'msg-existing' }] },
      });
      mockGmailClient.users.messages.get.mockResolvedValue(
        mockGmailMessage({ id: 'msg-existing' })
      );

      // Existing task found
      prisma.task.findUnique.mockResolvedValue({ id: 999, emailId: 'msg-existing' });

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(200);

      expect(res.body.synced).toBe(0);
      expect(res.body.tasks).toHaveLength(0);
      expect(analyzeEmailForTasks).not.toHaveBeenCalled();
      expect(prisma.task.create).not.toHaveBeenCalled();
    });

    it('should return 500 when user has no Gmail credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser({ googleCredentials: null }));

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(500);

      expect(res.body.error).toContain('Gmail baglantisi gerekli');
    });

    it('should return 500 when Gmail API throws an error', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 102 });
      prisma.emailSync.update.mockResolvedValue({});

      mockGmailClient.users.messages.list.mockRejectedValue(new Error('Gmail API quota exceeded'));

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(500);

      expect(res.body.error).toBe('Gmail API quota exceeded');
      expect(prisma.emailSync.update).toHaveBeenCalledWith({
        where: { id: 102 },
        data: { status: 'error', errorMessage: 'Gmail API quota exceeded' },
      });
    });

    it('should clear credentials on invalid_grant error during sync', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 103 });
      prisma.emailSync.update.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});

      mockGmailClient.users.messages.list.mockRejectedValue(new Error('invalid_grant'));

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(500);

      expect(res.body.error).toBe('invalid_grant');

      // Credentials should be wiped
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false },
      });
    });

    it('should handle empty message list gracefully', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 104 });
      prisma.emailSync.update.mockResolvedValue({});

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: undefined },
      });

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(200);

      expect(res.body.synced).toBe(0);
      expect(res.body.emailsProcessed).toBe(0);
      expect(res.body.tasks).toHaveLength(0);
    });
  });

  // =========================================================================
  // 4. GET /api/gmail/messages
  // =========================================================================
  describe('GET /api/gmail/messages', () => {
    it('should return a list of formatted messages', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: {
          messages: [{ id: 'msg-a' }],
          nextPageToken: 'nextPage123',
        },
      });

      mockGmailClient.users.messages.get.mockResolvedValue(
        mockGmailMessage({
          id: 'msg-a',
          subject: 'Important Email',
          from: 'boss@work.com',
          body: 'Do this ASAP',
        })
      );

      prisma.task.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/gmail/messages')
        .expect(200);

      expect(res.body.messages).toHaveLength(1);
      expect(res.body.messages[0]).toMatchObject({
        id: 'msg-a',
        subject: 'Important Email',
        from: 'boss@work.com',
        taskCreated: false,
        isUnread: true,
      });
      expect(res.body.nextPageToken).toBe('nextPage123');
    });

    it('should return empty messages array when no messages exist', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [] },
      });

      const res = await request(app)
        .get('/api/gmail/messages')
        .expect(200);

      expect(res.body.messages).toEqual([]);
      expect(res.body.nextPageToken).toBeNull();
    });

    it('should pass pagination parameters to the Gmail API', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [], nextPageToken: null },
      });

      await request(app)
        .get('/api/gmail/messages')
        .query({ limit: '10', q: 'from:boss@work.com', pageToken: 'abc123' })
        .expect(200);

      expect(mockGmailClient.users.messages.list).toHaveBeenCalledWith({
        userId: 'me',
        maxResults: 10,
        q: 'from:boss@work.com',
        pageToken: 'abc123',
      });
    });

    it('should clamp limit to 1-50 range', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [] },
      });

      await request(app)
        .get('/api/gmail/messages')
        .query({ limit: '100' })
        .expect(200);

      expect(mockGmailClient.users.messages.list).toHaveBeenCalledWith(
        expect.objectContaining({ maxResults: 50 })
      );
    });

    it('should mark messages that already have tasks', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [{ id: 'msg-x' }] },
      });
      mockGmailClient.users.messages.get.mockResolvedValue(
        mockGmailMessage({ id: 'msg-x' })
      );

      prisma.task.findMany.mockResolvedValue([
        { id: 10, emailId: 'msg-x', title: 'Existing Task', status: 'pending' },
      ]);

      const res = await request(app)
        .get('/api/gmail/messages')
        .expect(200);

      expect(res.body.messages[0].taskCreated).toBe(true);
      expect(res.body.messages[0].task).toMatchObject({
        id: 10,
        emailId: 'msg-x',
        title: 'Existing Task',
      });
    });

    it('should return 400 when user has no Gmail credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser({ googleCredentials: null }));

      const res = await request(app)
        .get('/api/gmail/messages')
        .expect(400);

      expect(res.body.error).toContain('Gmail baglantisi gerekli');
    });

    it('should return 401 and clear credentials on invalid_grant error', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.user.update.mockResolvedValue({});

      const error = new Error('invalid_grant');
      mockGmailClient.users.messages.list.mockRejectedValue(error);

      const res = await request(app)
        .get('/api/gmail/messages')
        .expect(401);

      expect(res.body.error).toContain('Gmail baglantisi kesildi');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false },
      });
    });
  });

  // =========================================================================
  // 5. GET /api/gmail/messages/:id/attachments/:attachmentId
  // =========================================================================
  describe('GET /api/gmail/messages/:id/attachments/:attachmentId', () => {
    it('should download an attachment and return it as a binary buffer', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      const fileContent = 'PDF file content here';
      const rawBase64 = Buffer.from(fileContent).toString('base64');

      mockGmailClient.users.messages.attachments.get.mockResolvedValue({
        data: { data: rawBase64 },
      });

      mockGmailClient.users.messages.get.mockResolvedValue({
        data: {
          payload: {
            parts: [
              {
                body: { attachmentId: 'att-001', size: 1024 },
                mimeType: 'application/pdf',
                filename: 'document.pdf',
                partId: '1',
              },
            ],
          },
        },
      });

      const res = await request(app)
        .get('/api/gmail/messages/msg-001/attachments/att-001')
        .expect(200);

      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain('attachment');
      expect(res.headers['content-disposition']).toContain('document.pdf');
      expect(res.body).toBeInstanceOf(Buffer);
    });

    it('should serve inline images with inline disposition', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      const imageData = 'fake-image-data';
      const rawBase64 = Buffer.from(imageData).toString('base64');

      mockGmailClient.users.messages.attachments.get.mockResolvedValue({
        data: { data: rawBase64 },
      });

      mockGmailClient.users.messages.get.mockResolvedValue({
        data: {
          payload: {
            parts: [
              {
                body: { attachmentId: 'img-001', size: 500 },
                mimeType: 'image/png',
                filename: 'logo.png',
                partId: '2',
              },
            ],
          },
        },
      });

      const res = await request(app)
        .get('/api/gmail/messages/msg-001/attachments/img-001')
        .expect(200);

      expect(res.headers['content-type']).toContain('image/png');
      expect(res.headers['content-disposition']).toContain('inline');
    });

    it('should return 404 when attachment data is missing', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.attachments.get.mockResolvedValue({
        data: { data: null },
      });

      mockGmailClient.users.messages.get.mockResolvedValue({
        data: { payload: {} },
      });

      const res = await request(app)
        .get('/api/gmail/messages/msg-001/attachments/att-missing')
        .expect(404);

      expect(res.body.error).toContain('Ek bulunamadi');
    });

    it('should return 400 when user has no Gmail credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser({ googleCredentials: null }));

      const res = await request(app)
        .get('/api/gmail/messages/msg-001/attachments/att-001')
        .expect(400);

      expect(res.body.error).toContain('Gmail baglantisi gerekli');
    });

    it('should return 401 and clear credentials on invalid_grant error', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.user.update.mockResolvedValue({});

      mockGmailClient.users.messages.attachments.get.mockRejectedValue(new Error('invalid_grant'));
      mockGmailClient.users.messages.get.mockRejectedValue(new Error('invalid_grant'));

      const res = await request(app)
        .get('/api/gmail/messages/msg-001/attachments/att-001')
        .expect(401);

      expect(res.body.error).toContain('Gmail baglantisi kesildi');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false },
      });
    });

    it('should use fallback filename when part is not found in payload', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      const rawBase64 = Buffer.from('data').toString('base64');
      mockGmailClient.users.messages.attachments.get.mockResolvedValue({
        data: { data: rawBase64 },
      });

      // Payload has no matching part
      mockGmailClient.users.messages.get.mockResolvedValue({
        data: { payload: { parts: [] } },
      });

      const res = await request(app)
        .get('/api/gmail/messages/msg-001/attachments/att-unknown')
        .expect(200);

      expect(res.headers['content-type']).toContain('application/octet-stream');
      expect(res.headers['content-disposition']).toContain('dosya.octet-stream');
    });
  });

  // =========================================================================
  // 6. POST /api/gmail/messages/:id/create-task
  // =========================================================================
  describe('POST /api/gmail/messages/:id/create-task', () => {
    it('should create a task from a Gmail message', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.task.findFirst.mockResolvedValue(null);

      mockGmailClient.users.messages.get.mockResolvedValue(
        mockGmailMessage({
          id: 'msg-new',
          subject: 'Deploy to Production',
          from: 'devops@company.com',
          body: 'Please deploy v2.1.0 to production today.',
        })
      );

      const createdTask = {
        id: 77,
        title: 'Deploy to Production',
        description: 'Please deploy v2.1.0 to production today.',
        emailSubject: 'Deploy to Production',
        emailFrom: 'devops@company.com',
        emailId: 'msg-new',
        priority: 'medium',
        category: 'general',
        confidence: 0.6,
        tags: '["gmail-manual"]',
        assigneeId: 1,
      };
      prisma.task.create.mockResolvedValue(createdTask);

      const res = await request(app)
        .post('/api/gmail/messages/msg-new/create-task')
        .send({})
        .expect(201);

      expect(res.body.task).toMatchObject({
        id: 77,
        title: 'Deploy to Production',
        emailId: 'msg-new',
      });

      expect(prisma.task.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          emailId: 'msg-new',
          emailSubject: 'Deploy to Production',
          emailFrom: 'devops@company.com',
          priority: 'medium',
          category: 'general',
          confidence: 0.6,
          tags: JSON.stringify(['gmail-manual']),
          assigneeId: 1,
        }),
      });
    });

    it('should use custom title, description, and priority when provided', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.task.findFirst.mockResolvedValue(null);

      mockGmailClient.users.messages.get.mockResolvedValue(
        mockGmailMessage({ id: 'msg-custom' })
      );

      prisma.task.create.mockResolvedValue({
        id: 78,
        title: 'Custom Title',
        description: 'Custom description',
        priority: 'high',
        emailId: 'msg-custom',
      });

      const res = await request(app)
        .post('/api/gmail/messages/msg-custom/create-task')
        .send({
          title: 'Custom Title',
          description: 'Custom description',
          priority: 'high',
        })
        .expect(201);

      expect(res.body.task.title).toBe('Custom Title');

      expect(prisma.task.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: 'Custom Title',
          description: 'Custom description',
          priority: 'high',
        }),
      });
    });

    it('should return 400 when a task already exists for the email', async () => {
      const existingTask = { id: 55, emailId: 'msg-dup', title: 'Already Created' };
      prisma.task.findFirst.mockResolvedValue(existingTask);

      const res = await request(app)
        .post('/api/gmail/messages/msg-dup/create-task')
        .send({})
        .expect(400);

      expect(res.body.error).toContain('zaten gorev olusturulmus');
      expect(res.body.task).toMatchObject({ id: 55 });
      expect(prisma.task.create).not.toHaveBeenCalled();
    });

    it('should return 400 when user has no Gmail credentials', async () => {
      prisma.task.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(mockUser({ googleCredentials: null }));

      const res = await request(app)
        .post('/api/gmail/messages/msg-nocred/create-task')
        .send({})
        .expect(400);

      expect(res.body.error).toContain('Gmail baglantisi gerekli');
    });

    it('should return 401 and clear credentials on invalid_grant error', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.task.findFirst.mockResolvedValue(null);
      prisma.user.update.mockResolvedValue({});

      mockGmailClient.users.messages.get.mockRejectedValue(new Error('invalid_grant'));

      const res = await request(app)
        .post('/api/gmail/messages/msg-expired/create-task')
        .send({})
        .expect(401);

      expect(res.body.error).toContain('Gmail baglantisi kesildi');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { googleCredentials: null, gmailConnectedAt: null, gmailAutoSync: false },
      });
    });

    it('should return 500 on unexpected errors', async () => {
      prisma.task.findFirst.mockResolvedValue(null);
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.get.mockRejectedValue(new Error('Unexpected failure'));

      const res = await request(app)
        .post('/api/gmail/messages/msg-err/create-task')
        .send({})
        .expect(500);

      expect(res.body.error).toBe('Unexpected failure');
    });
  });

  // =========================================================================
  // 7. GET /api/gmail/status
  // =========================================================================
  describe('GET /api/gmail/status', () => {
    it('should return Gmail connection status for the authenticated user', async () => {
      const userSelect = {
        googleCredentials: JSON.stringify({ access_token: 'tok' }),
        gmailConnectedAt: new Date('2024-06-01'),
        gmailAutoSync: true,
        gmailSyncInterval: 300,
        gmailAutoTaskCreation: true,
      };
      prisma.user.findUnique.mockResolvedValue(userSelect);

      const recentSyncs = [
        { id: 1, status: 'success', emailsProcessed: 5, tasksCreated: 2, syncedAt: new Date() },
        { id: 2, status: 'error', emailsProcessed: 0, tasksCreated: 0, syncedAt: new Date() },
      ];
      prisma.emailSync.findMany.mockResolvedValue(recentSyncs);

      const res = await request(app)
        .get('/api/gmail/status')
        .expect(200);

      expect(res.body.connected).toBe(true);
      expect(res.body.autoSync).toBe(true);
      expect(res.body.syncInterval).toBe(300);
      expect(res.body.recentSyncs).toHaveLength(2);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: {
          googleCredentials: true,
          gmailConnectedAt: true,
          gmailAutoSync: true,
          gmailSyncInterval: true,
          gmailAutoTaskCreation: true,
        },
      });

      expect(prisma.emailSync.findMany).toHaveBeenCalledWith({
        where: { userId: 1 },
        orderBy: { syncedAt: 'desc' },
        take: 10,
      });
    });

    it('should return connected false when user has no credentials', async () => {
      prisma.user.findUnique.mockResolvedValue({
        googleCredentials: null,
        gmailConnectedAt: null,
        gmailAutoSync: false,
        gmailSyncInterval: 1800,
      });
      prisma.emailSync.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/gmail/status')
        .expect(200);

      expect(res.body.connected).toBe(false);
      expect(res.body.recentSyncs).toEqual([]);
    });

    it('should return 500 on unexpected errors', async () => {
      prisma.user.findUnique.mockRejectedValue(new Error('DB connection lost'));

      const res = await request(app)
        .get('/api/gmail/status')
        .expect(500);

      expect(res.body.error).toBe('DB connection lost');
    });
  });

  // =========================================================================
  // 8. GET /api/gmail/profile
  // =========================================================================
  describe('GET /api/gmail/profile', () => {
    it('should return the Gmail profile email and signature', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'user@gmail.com' },
      });

      mockGmailClient.users.settings.sendAs.list.mockResolvedValue({
        data: {
          sendAs: [
            { isPrimary: true, signature: '<b>Best regards</b>' },
          ],
        },
      });

      const res = await request(app)
        .get('/api/gmail/profile')
        .expect(200);

      expect(res.body.emailAddress).toBe('user@gmail.com');
      expect(res.body.signatureHtml).toBe('<b>Best regards</b>');
      expect(res.body.canReadSignature).toBe(true);
    });

    it('should fallback to req.user.email when getProfile returns no email', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: null },
      });

      mockGmailClient.users.settings.sendAs.list.mockResolvedValue({
        data: { sendAs: [] },
      });

      // req.user.email is 'test@test.com' from mock middleware
      // but createAuthenticatedGmailClient returns user from prisma
      // The route uses: profileResponse?.data?.emailAddress || req.user.email
      const res = await request(app)
        .get('/api/gmail/profile')
        .expect(200);

      // Falls back to req.user.email since profileResponse.data.emailAddress is null
      expect(res.body.emailAddress).toBe('test@test.com');
    });

    it('should handle sendAs.list failure gracefully', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'user@gmail.com' },
      });

      mockGmailClient.users.settings.sendAs.list.mockRejectedValue(
        new Error('Insufficient Permission')
      );

      const res = await request(app)
        .get('/api/gmail/profile')
        .expect(200);

      expect(res.body.emailAddress).toBe('user@gmail.com');
      expect(res.body.signatureHtml).toBe('');
      expect(res.body.canReadSignature).toBe(false);
    });

    it('should return 400 when user has no Gmail credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser({ googleCredentials: null }));

      const res = await request(app)
        .get('/api/gmail/profile')
        .expect(400);

      expect(res.body.error).toContain('Gmail baglantisi gerekli');
    });

    it('should return 401 and clear credentials on invalid_grant error', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.user.update.mockResolvedValue({});

      mockGmailClient.users.getProfile.mockRejectedValue(new Error('invalid_grant'));

      const res = await request(app)
        .get('/api/gmail/profile')
        .expect(401);

      expect(res.body.error).toContain('Gmail baglantisi kesildi');
    });
  });

  // =========================================================================
  // 9. POST /api/gmail/send
  // =========================================================================
  describe('POST /api/gmail/send', () => {
    it('should send an email successfully with signature', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'sender@gmail.com' },
      });

      mockGmailClient.users.settings.sendAs.list.mockResolvedValue({
        data: {
          sendAs: [{ isPrimary: true, signature: '<i>Sent from my app</i>' }],
        },
      });

      mockGmailClient.users.messages.send.mockResolvedValue({
        data: { id: 'sent-msg-001', threadId: 'sent-thread-001' },
      });

      const res = await request(app)
        .post('/api/gmail/send')
        .send({
          to: 'recipient@example.com',
          subject: 'Hello World',
          body: 'This is a test email.',
        })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.messageId).toBe('sent-msg-001');
      expect(res.body.threadId).toBe('sent-thread-001');
      expect(res.body.from).toBe('sender@gmail.com');
      expect(res.body.to).toBe('recipient@example.com');
      expect(res.body.subject).toBe('Hello World');
      expect(res.body.signatureUsed).toBe(true);

      expect(mockGmailClient.users.messages.send).toHaveBeenCalledWith({
        userId: 'me',
        requestBody: { raw: expect.any(String) },
      });
    });

    it('should send an email without signature when includeSignature is false', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'sender@gmail.com' },
      });

      mockGmailClient.users.messages.send.mockResolvedValue({
        data: { id: 'sent-msg-002', threadId: 'sent-thread-002' },
      });

      const res = await request(app)
        .post('/api/gmail/send')
        .send({
          to: 'recipient@example.com',
          subject: 'No Signature',
          body: 'Plain email.',
          includeSignature: false,
        })
        .expect(201);

      expect(res.body.signatureUsed).toBe(false);
      // sendAs.list should NOT be called when signature is excluded
      expect(mockGmailClient.users.settings.sendAs.list).not.toHaveBeenCalled();
    });

    it('should use manual signature HTML when provided', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'sender@gmail.com' },
      });

      mockGmailClient.users.messages.send.mockResolvedValue({
        data: { id: 'sent-msg-003' },
      });

      const res = await request(app)
        .post('/api/gmail/send')
        .send({
          to: 'recipient@example.com',
          subject: 'Manual Sig',
          body: 'Email body.',
          includeSignature: true,
          signatureHtml: '<p>My custom signature</p>',
        })
        .expect(201);

      expect(res.body.signatureUsed).toBe(true);
      // sendAs.list should NOT be called when manual signature is provided
      expect(mockGmailClient.users.settings.sendAs.list).not.toHaveBeenCalled();
    });

    it('should return 400 when recipient (to) is missing', async () => {
      const res = await request(app)
        .post('/api/gmail/send')
        .send({ subject: 'No To', body: 'Missing recipient.' })
        .expect(400);

      expect(res.body.error).toContain('Alici e-posta gerekli');
    });

    it('should return 400 when user has no Gmail credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser({ googleCredentials: null }));

      const res = await request(app)
        .post('/api/gmail/send')
        .send({ to: 'someone@example.com', subject: 'Hi', body: 'Hello.' })
        .expect(400);

      expect(res.body.error).toContain('Gmail baglantisi gerekli');
    });

    it('should return 401 and clear credentials on invalid_grant error', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.user.update.mockResolvedValue({});

      mockGmailClient.users.getProfile.mockRejectedValue(new Error('invalid_grant'));

      const res = await request(app)
        .post('/api/gmail/send')
        .send({ to: 'someone@example.com', subject: 'Hi', body: 'Hello.' })
        .expect(401);

      expect(res.body.error).toContain('Gmail baglantisi kesildi');
    });

    it('should default subject to "(Konu yok)" when not provided', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'sender@gmail.com' },
      });
      mockGmailClient.users.messages.send.mockResolvedValue({
        data: { id: 'sent-msg-004' },
      });

      const res = await request(app)
        .post('/api/gmail/send')
        .send({ to: 'someone@example.com', body: 'No subject.', includeSignature: false })
        .expect(201);

      expect(res.body.subject).toBe('(Konu yok)');
    });

    it('should return 500 on unexpected send errors', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'sender@gmail.com' },
      });
      mockGmailClient.users.messages.send.mockRejectedValue(new Error('SMTP relay failed'));

      const res = await request(app)
        .post('/api/gmail/send')
        .send({ to: 'someone@example.com', body: 'Hello.', includeSignature: false })
        .expect(500);

      expect(res.body.error).toBe('SMTP relay failed');
    });
  });

  // =========================================================================
  // 10. PUT /api/gmail/settings
  // =========================================================================
  describe('PUT /api/gmail/settings', () => {
    it('should update autoSync and syncInterval settings', async () => {
      prisma.user.update.mockResolvedValue({
        gmailAutoSync: true,
        gmailSyncInterval: 300,
        gmailAutoTaskCreation: true,
      });

      const res = await request(app)
        .put('/api/gmail/settings')
        .send({ autoSync: true, syncInterval: 300 })
        .expect(200);

      expect(res.body.gmailAutoSync).toBe(true);
      expect(res.body.gmailSyncInterval).toBe(300);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { gmailAutoSync: true, gmailSyncInterval: 300 },
        select: { gmailAutoSync: true, gmailSyncInterval: true, gmailAutoTaskCreation: true },
      });
    });

    it('should clamp syncInterval to minimum 15 seconds', async () => {
      prisma.user.update.mockResolvedValue({
        gmailAutoSync: false,
        gmailSyncInterval: 15,
        gmailAutoTaskCreation: true,
      });

      await request(app)
        .put('/api/gmail/settings')
        .send({ syncInterval: 5 })
        .expect(200);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ gmailSyncInterval: 15 }),
        })
      );
    });

    it('should clamp syncInterval to maximum 86400 seconds', async () => {
      prisma.user.update.mockResolvedValue({
        gmailAutoSync: false,
        gmailSyncInterval: 86400,
        gmailAutoTaskCreation: true,
      });

      await request(app)
        .put('/api/gmail/settings')
        .send({ syncInterval: 100000 })
        .expect(200);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ gmailSyncInterval: 86400 }),
        })
      );
    });

    it('should allow updating only autoSync without syncInterval', async () => {
      prisma.user.update.mockResolvedValue({
        gmailAutoSync: false,
        gmailSyncInterval: 1800,
        gmailAutoTaskCreation: true,
      });

      await request(app)
        .put('/api/gmail/settings')
        .send({ autoSync: false })
        .expect(200);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { gmailAutoSync: false },
        select: { gmailAutoSync: true, gmailSyncInterval: true, gmailAutoTaskCreation: true },
      });
    });

    it('should return 500 on unexpected errors', async () => {
      prisma.user.update.mockRejectedValue(new Error('DB write error'));

      const res = await request(app)
        .put('/api/gmail/settings')
        .send({ autoSync: true })
        .expect(500);

      expect(res.body.error).toBe('DB write error');
    });
  });

  // =========================================================================
  // 11. DELETE /api/gmail/disconnect
  // =========================================================================
  describe('DELETE /api/gmail/disconnect', () => {
    it('should clear Google credentials and return success', async () => {
      prisma.user.update.mockResolvedValue({});

      const res = await request(app)
        .delete('/api/gmail/disconnect')
        .expect(200);

      expect(res.body.success).toBe(true);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          googleCredentials: null,
          gmailConnectedAt: null,
          gmailAutoSync: false,
        },
      });
    });

    it('should return 500 on unexpected errors', async () => {
      prisma.user.update.mockRejectedValue(new Error('DB unavailable'));

      const res = await request(app)
        .delete('/api/gmail/disconnect')
        .expect(500);

      expect(res.body.error).toBe('DB unavailable');
    });
  });

  // =========================================================================
  // 12. EDGE CASES & CROSS-CUTTING
  // =========================================================================
  describe('Edge cases', () => {
    it('sync: should handle messages with no body data gracefully', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 200 });
      prisma.emailSync.update.mockResolvedValue({});

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [{ id: 'msg-nobody' }] },
      });

      // Message with no body data
      mockGmailClient.users.messages.get.mockResolvedValue({
        data: {
          id: 'msg-nobody',
          payload: {
            headers: [
              { name: 'Subject', value: 'Empty Email' },
              { name: 'From', value: 'empty@test.com' },
            ],
            body: {},
            mimeType: 'text/plain',
          },
        },
      });

      prisma.task.findUnique.mockResolvedValue(null);
      analyzeEmailForTasks.mockResolvedValue({ isTask: false });

      const res = await request(app)
        .post('/api/gmail/sync')
        .expect(200);

      expect(res.body.synced).toBe(0);
      expect(analyzeEmailForTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: 'Empty Email',
          from: 'empty@test.com',
          body: '',
        })
      );
    });

    it('messages: should default query to "in:inbox" when not provided', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [] },
      });

      await request(app)
        .get('/api/gmail/messages')
        .expect(200);

      expect(mockGmailClient.users.messages.list).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'in:inbox' })
      );
    });

    it('messages: should default limit to 30 when not provided', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [] },
      });

      await request(app)
        .get('/api/gmail/messages')
        .expect(200);

      expect(mockGmailClient.users.messages.list).toHaveBeenCalledWith(
        expect.objectContaining({ maxResults: 30 })
      );
    });

    it('callback: should parse state as integer userId', async () => {
      const tokens = { access_token: 'ya29.ok' };
      mockOAuth2Instance.getToken.mockResolvedValue({ tokens });
      prisma.user.update.mockResolvedValue({});

      await request(app)
        .get('/api/gmail/callback')
        .query({ code: 'code-abc', state: '42' })
        .expect(302);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 42 } })
      );
    });

    it('send: should handle sendAs.list failure gracefully and still send', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'sender@gmail.com' },
      });

      // Signature fetch fails but should not block sending
      mockGmailClient.users.settings.sendAs.list.mockRejectedValue(
        new Error('Insufficient Permission')
      );

      mockGmailClient.users.messages.send.mockResolvedValue({
        data: { id: 'sent-msg-fallback' },
      });

      const res = await request(app)
        .post('/api/gmail/send')
        .send({ to: 'someone@example.com', body: 'Hello.', includeSignature: true })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.signatureUsed).toBe(false);
    });

    it('sync: should process at most 10 messages even if API returns more', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.emailSync.create.mockResolvedValue({ id: 300 });
      prisma.emailSync.update.mockResolvedValue({});

      // API returns 20 message refs
      const messageRefs = Array.from({ length: 20 }, (_, i) => ({ id: `msg-${i}` }));
      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: messageRefs },
      });

      mockGmailClient.users.messages.get.mockResolvedValue(
        mockGmailMessage({ id: 'msg-0' })
      );

      prisma.task.findUnique.mockResolvedValue(null);
      analyzeEmailForTasks.mockResolvedValue({ isTask: false });

      await request(app)
        .post('/api/gmail/sync')
        .expect(200);

      // Only 10 messages should have been fetched in detail
      expect(mockGmailClient.users.messages.get).toHaveBeenCalledTimes(10);
    });

    it('settings: should default syncInterval to 1800 when invalid value is provided', async () => {
      prisma.user.update.mockResolvedValue({
        gmailAutoSync: false,
        gmailSyncInterval: 1800,
        gmailAutoTaskCreation: true,
      });

      await request(app)
        .put('/api/gmail/settings')
        .send({ syncInterval: 'invalid' })
        .expect(200);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ gmailSyncInterval: 1800 }),
        })
      );
    });

    it('create-task: should use snippet as fallback when body is empty', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.task.findFirst.mockResolvedValue(null);

      mockGmailClient.users.messages.get.mockResolvedValue({
        data: {
          id: 'msg-no-body',
          snippet: 'Snippet fallback text',
          payload: {
            headers: [
              { name: 'Subject', value: 'Snippeted' },
              { name: 'From', value: 'snip@test.com' },
            ],
            body: {},
            mimeType: 'text/plain',
          },
        },
      });

      prisma.task.create.mockResolvedValue({
        id: 90,
        title: 'Snippeted',
        description: 'Snippet fallback text',
        emailId: 'msg-no-body',
      });

      const res = await request(app)
        .post('/api/gmail/messages/msg-no-body/create-task')
        .send({})
        .expect(201);

      expect(prisma.task.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          description: 'Snippet fallback text',
        }),
      });
    });

    it('profile: should pick the primary sendAs entry for signature', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.getProfile.mockResolvedValue({
        data: { emailAddress: 'user@gmail.com' },
      });

      mockGmailClient.users.settings.sendAs.list.mockResolvedValue({
        data: {
          sendAs: [
            { isPrimary: false, signature: '<b>Secondary</b>' },
            { isPrimary: true, signature: '<b>Primary</b>' },
          ],
        },
      });

      const res = await request(app)
        .get('/api/gmail/profile')
        .expect(200);

      expect(res.body.signatureHtml).toBe('<b>Primary</b>');
    });

    it('messages: should include attachment info with download URLs', async () => {
      const user = mockUser();
      prisma.user.findUnique.mockResolvedValue(user);

      mockGmailClient.users.messages.list.mockResolvedValue({
        data: { messages: [{ id: 'msg-att' }] },
      });

      mockGmailClient.users.messages.get.mockResolvedValue({
        data: {
          id: 'msg-att',
          threadId: 'thread-att',
          snippet: 'With attachment',
          internalDate: '1700000000000',
          labelIds: ['INBOX'],
          payload: {
            headers: [
              { name: 'Subject', value: 'File attached' },
              { name: 'From', value: 'att@test.com' },
              { name: 'Date', value: 'Mon, 1 Jan 2024 00:00:00 +0000' },
            ],
            body: {},
            mimeType: 'multipart/mixed',
            parts: [
              {
                mimeType: 'text/plain',
                body: { data: toBase64('See attached file.') },
              },
              {
                mimeType: 'application/pdf',
                filename: 'report.pdf',
                body: { attachmentId: 'att-pdf-001', size: 2048 },
                partId: '1',
              },
            ],
          },
        },
      });

      prisma.task.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/gmail/messages')
        .expect(200);

      const msg = res.body.messages[0];
      expect(msg.attachments).toHaveLength(1);
      expect(msg.attachments[0]).toMatchObject({
        id: 'att-pdf-001',
        filename: 'report.pdf',
        mimeType: 'application/pdf',
        downloadUrl: '/api/gmail/messages/msg-att/attachments/att-pdf-001?fn=report.pdf',
      });
    });
  });
});
