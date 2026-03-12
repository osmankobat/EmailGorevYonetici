import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

const mockAddComment = jest.fn();

jest.unstable_mockModule('../../services/TaskService.js', () => ({
  __esModule: true,
  buildFilterWhere: jest.fn(),
  createTask: jest.fn(),
  updateTask: jest.fn(),
  addComment: mockAddComment,
}));

const { default: tasksRouter } = await import('../tasks.js');

const app = express();
app.use(express.json());
app.use('/api/tasks', tasksRouter);

function createAuthToken(payload = {}) {
  const user = {
    id: 1,
    email: 'comments@test.com',
    username: 'commenter',
    role: 'user',
    ...payload,
  };

  return jwt.sign(user, process.env.JWT_SECRET || 'test-secret', { expiresIn: '1h' });
}

describe('POST /api/tasks/:id/comments', () => {
  let authToken;

  beforeEach(() => {
    jest.clearAllMocks();
    authToken = createAuthToken();
  });

  it('should return 401 when no token is provided', async () => {
    await request(app)
      .post('/api/tasks/1/comments')
      .send({ content: 'Test comment' })
      .expect(401);
  });

  it('should return 400 when content is missing', async () => {
    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'content' })])
    );
  });

  it('should return 400 when content is whitespace only', async () => {
    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: '   ' })
      .expect(400);

    expect(res.body).toEqual({ error: 'Comment content is required' });
  });

  it('should return 400 when content is not a string', async () => {
    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 123 })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'content' })])
    );
  });

  it('should return 400 when mentions is not an array', async () => {
    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Test comment', mentions: 'not-array' })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'mentions' })])
    );
  });

  it('should return 404 when task does not exist', async () => {
    mockAddComment.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Task missing' })
      .expect(404);

    expect(res.body).toEqual({ error: 'Task not found' });
  });

  it('should create comment successfully without mentions', async () => {
    const created = {
      id: 77,
      taskId: 1,
      userId: 1,
      content: 'Test comment',
      mentions: '[]',
      user: { id: 1, username: 'commenter', fullName: 'Comment User', email: 'comments@test.com' },
    };
    mockAddComment.mockResolvedValueOnce(created);

    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Test comment' })
      .expect(201);

    expect(mockAddComment).toHaveBeenCalledWith(
      1,
      'Test comment',
      undefined,
      expect.objectContaining({ id: 1, username: 'commenter' })
    );
    expect(res.body).toEqual(created);
  });

  it('should pass mentions to service and return created comment', async () => {
    const created = {
      id: 88,
      taskId: 1,
      userId: 1,
      content: 'Hello @u2',
      mentions: '[2]',
      user: { id: 1, username: 'commenter', fullName: 'Comment User', email: 'comments@test.com' },
    };
    mockAddComment.mockResolvedValueOnce(created);

    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Hello @u2', mentions: [2] })
      .expect(201);

    expect(mockAddComment).toHaveBeenCalledWith(
      1,
      'Hello @u2',
      [2],
      expect.objectContaining({ id: 1 })
    );
    expect(res.body.id).toBe(88);
  });

  it('should return 404 when service throws not found error', async () => {
    mockAddComment.mockRejectedValueOnce(new Error('Task not found'));

    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Test comment' })
      .expect(404);

    expect(res.body).toEqual({ error: 'Task not found' });
  });

  it('should return 500 when service throws unexpected error', async () => {
    mockAddComment.mockRejectedValueOnce(new Error('Database connection failed'));

    const res = await request(app)
      .post('/api/tasks/1/comments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Test comment' })
      .expect(500);

    expect(res.body).toEqual({ error: 'Database connection failed' });
  });
});
