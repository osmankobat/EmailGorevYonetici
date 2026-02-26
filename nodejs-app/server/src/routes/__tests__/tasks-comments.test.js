/**
 * Tests for Task Comments endpoint
 * Feature: advanced-task-manager-improvements
 * Task 3.4: POST /api/tasks/:id/comments endpoint'i
 * 
 * Prerequisites:
 * Run: npm install --save-dev jest supertest
 * 
 * To run tests:
 * npm test -- tasks-comments.test.js
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import tasksRouter from '../tasks.js';
import prisma from '../../lib/prisma.js';
import jwt from 'jsonwebtoken';

// Mock Prisma
jest.mock('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findUnique: jest.fn(),
    },
    comment: {
      create: jest.fn(),
    },
    activity: {
      create: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// Create test app
const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/api/tasks', tasksRouter);
  return app;
};

// Helper to create valid JWT token
const createToken = (userId = 1, username = 'testuser', email = 'test@example.com') => {
  return jwt.sign(
    { id: userId, username, email },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );
};

describe('POST /api/tasks/:id/comments', () => {
  let app;
  let token;

  beforeEach(() => {
    app = createTestApp();
    token = createToken(1, 'testuser', 'test@example.com');
    jest.clearAllMocks();
  });

  describe('Unit Tests - Validation', () => {
    it('should return 401 when no token is provided', async () => {
      const response = await request(app)
        .post('/api/tasks/1/comments')
        .send({ content: 'Test comment' })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when content is missing', async () => {
      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('content is required');
    });

    it('should return 400 when content is empty string', async () => {
      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: '   ' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('content is required');
    });

    it('should return 400 when content is not a string', async () => {
      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 123 })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('content is required');
    });

    it('should return 400 when mentions is not an array', async () => {
      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Test comment', mentions: 'not-an-array' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Mentions must be an array');
    });

    it('should return 404 when task does not exist', async () => {
      prisma.task.findUnique.mockResolvedValueOnce(null);

      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Test comment' })
        .expect(404);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Task not found');
    });
  });

  describe('Unit Tests - Comment Creation', () => {
    const mockTask = {
      id: 1,
      title: 'Test Task',
      description: 'Test Description',
      status: 'pending',
      assignee: { id: 1, username: 'testuser' }
    };

    const mockComment = {
      id: 1,
      taskId: 1,
      userId: 1,
      content: 'Test comment',
      mentions: '[]',
      createdAt: new Date(),
      updatedAt: new Date(),
      user: {
        id: 1,
        username: 'testuser',
        fullName: 'Test User',
        email: 'test@example.com'
      }
    };

    it('should create a comment successfully without mentions', async () => {
      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      // Mock transaction
      prisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          comment: {
            create: jest.fn().mockResolvedValue(mockComment)
          },
          activity: {
            create: jest.fn().mockResolvedValue({})
          },
          user: {
            findMany: jest.fn().mockResolvedValue([])
          }
        };
        return await callback(tx);
      });

      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Test comment' })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('content', 'Test comment');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user).toHaveProperty('username', 'testuser');
    });

    it('should create a comment with mentions and send notifications', async () => {
      const mentionedUsers = [
        { id: 2, username: 'user2' },
        { id: 3, username: 'user3' }
      ];

      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      // Mock transaction
      prisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          comment: {
            create: jest.fn().mockResolvedValue({
              ...mockComment,
              mentions: JSON.stringify([2, 3])
            })
          },
          activity: {
            create: jest.fn().mockResolvedValue({})
          },
          user: {
            findMany: jest.fn().mockResolvedValue(mentionedUsers)
          },
          notification: {
            create: jest.fn().mockResolvedValue({})
          }
        };
        return await callback(tx);
      });

      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ 
          content: 'Test comment with @user2 and @user3',
          mentions: [2, 3]
        })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('content');
    });

    it('should not send notification to the commenter when they mention themselves', async () => {
      const mentionedUsers = [
        { id: 1, username: 'testuser' }, // Same as commenter
        { id: 2, username: 'user2' }
      ];

      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      let notificationCreateCallCount = 0;
      
      // Mock transaction
      prisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          comment: {
            create: jest.fn().mockResolvedValue({
              ...mockComment,
              mentions: JSON.stringify([1, 2])
            })
          },
          activity: {
            create: jest.fn().mockResolvedValue({})
          },
          user: {
            findMany: jest.fn().mockResolvedValue(mentionedUsers)
          },
          notification: {
            create: jest.fn().mockImplementation(() => {
              notificationCreateCallCount++;
              return Promise.resolve({});
            })
          }
        };
        return await callback(tx);
      });

      await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ 
          content: 'Test comment',
          mentions: [1, 2] // Including self
        })
        .expect(201);

      // Should only create 1 notification (for user2, not for testuser)
      expect(notificationCreateCallCount).toBe(1);
    });

    it('should trim whitespace from comment content', async () => {
      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      // Mock transaction
      prisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          comment: {
            create: jest.fn().mockImplementation((data) => {
              expect(data.data.content).toBe('Test comment');
              return Promise.resolve({
                ...mockComment,
                content: data.data.content
              });
            })
          },
          activity: {
            create: jest.fn().mockResolvedValue({})
          },
          user: {
            findMany: jest.fn().mockResolvedValue([])
          }
        };
        return await callback(tx);
      });

      await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: '  Test comment  ' })
        .expect(201);
    });
  });

  describe('Unit Tests - Activity and Notification Creation', () => {
    const mockTask = {
      id: 1,
      title: 'Test Task',
      description: 'Test Description',
      status: 'pending',
      assignee: { id: 1, username: 'testuser' }
    };

    it('should create an activity record when comment is added', async () => {
      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      let activityCreated = false;
      
      // Mock transaction
      prisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          comment: {
            create: jest.fn().mockResolvedValue({
              id: 1,
              taskId: 1,
              userId: 1,
              content: 'Test comment',
              mentions: '[]',
              user: { id: 1, username: 'testuser', fullName: 'Test User', email: 'test@example.com' }
            })
          },
          activity: {
            create: jest.fn().mockImplementation((data) => {
              activityCreated = true;
              expect(data.data.action).toBe('commented');
              expect(data.data.taskId).toBe(1);
              expect(data.data.userId).toBe(1);
              return Promise.resolve({});
            })
          },
          user: {
            findMany: jest.fn().mockResolvedValue([])
          }
        };
        return await callback(tx);
      });

      await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Test comment' })
        .expect(201);

      expect(activityCreated).toBe(true);
    });

    it('should create notifications for all mentioned users', async () => {
      const mentionedUsers = [
        { id: 2, username: 'user2' },
        { id: 3, username: 'user3' },
        { id: 4, username: 'user4' }
      ];

      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      const notificationRecipients = [];
      
      // Mock transaction
      prisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          comment: {
            create: jest.fn().mockResolvedValue({
              id: 1,
              taskId: 1,
              userId: 1,
              content: 'Test comment',
              mentions: JSON.stringify([2, 3, 4]),
              user: { id: 1, username: 'testuser', fullName: 'Test User', email: 'test@example.com' }
            })
          },
          activity: {
            create: jest.fn().mockResolvedValue({})
          },
          user: {
            findMany: jest.fn().mockResolvedValue(mentionedUsers)
          },
          notification: {
            create: jest.fn().mockImplementation((data) => {
              notificationRecipients.push(data.data.userId);
              expect(data.data.type).toBe('mention');
              expect(data.data.taskId).toBe(1);
              expect(data.data.message).toContain('mentioned you');
              return Promise.resolve({});
            })
          }
        };
        return await callback(tx);
      });

      await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ 
          content: 'Test comment',
          mentions: [2, 3, 4]
        })
        .expect(201);

      expect(notificationRecipients).toHaveLength(3);
      expect(notificationRecipients).toContain(2);
      expect(notificationRecipients).toContain(3);
      expect(notificationRecipients).toContain(4);
    });
  });

  describe('Unit Tests - Error Handling', () => {
    it('should handle database errors gracefully', async () => {
      prisma.task.findUnique.mockRejectedValueOnce(new Error('Database connection failed'));

      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Test comment' })
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });

    it('should rollback transaction if activity creation fails', async () => {
      const mockTask = {
        id: 1,
        title: 'Test Task',
        assignee: { id: 1, username: 'testuser' }
      };

      prisma.task.findUnique.mockResolvedValueOnce(mockTask);
      
      // Mock transaction that fails on activity creation
      prisma.$transaction.mockRejectedValueOnce(new Error('Activity creation failed'));

      const response = await request(app)
        .post('/api/tasks/1/comments')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Test comment' })
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });
  });
});
