import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

const mockPrisma = {
  task: {
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: mockPrisma,
}));

const mockBuildFilterWhere = jest.fn();

jest.unstable_mockModule('../../services/TaskService.js', () => ({
  __esModule: true,
  buildFilterWhere: mockBuildFilterWhere,
  createTask: jest.fn(),
  updateTask: jest.fn(),
  addComment: jest.fn(),
}));

jest.unstable_mockModule('../../services/DependencyService.js', () => ({
  __esModule: true,
  default: {
    addDependency: jest.fn(),
    getDependencies: jest.fn(),
    getDependents: jest.fn(),
    removeDependency: jest.fn(),
    getBlockedTasksByTask: jest.fn(),
    calculateCriticalPath: jest.fn(),
  },
}));

const { default: prisma } = await import('../../lib/prisma.js');
const { default: tasksRouter } = await import('../tasks.js');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/tasks', tasksRouter);
  return app;
}

function createToken(userId = 1) {
  return jwt.sign(
    { id: userId, email: 'test@example.com', username: 'testuser', role: 'user' },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );
}

describe('POST /api/tasks/filter', () => {
  let app;
  let token;

  beforeEach(() => {
    app = createApp();
    token = createToken(1);
    jest.clearAllMocks();
  });

  it('should return 401 when no token is provided', async () => {
    await request(app)
      .post('/api/tasks/filter')
      .send({ criteria: [] })
      .expect(401);
  });

  it('should return 400 when criteria is missing', async () => {
    const res = await request(app)
      .post('/api/tasks/filter')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'criteria' })])
    );
  });

  it('should return 400 when criteria is not an array', async () => {
    const res = await request(app)
      .post('/api/tasks/filter')
      .set('Authorization', `Bearer ${token}`)
      .send({ criteria: 'not-an-array' })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
  });

  it('should filter tasks and return result', async () => {
    const criteria = [{ field: 'priority', operator: 'equals', value: 'high' }];
    mockBuildFilterWhere.mockReturnValueOnce({ priority: 'high' });
    prisma.task.findMany.mockResolvedValueOnce([{ id: 1, title: 'High priority' }]);

    const res = await request(app)
      .post('/api/tasks/filter')
      .set('Authorization', `Bearer ${token}`)
      .send({ criteria })
      .expect(200);

    expect(mockBuildFilterWhere).toHaveBeenCalledWith(criteria, 1);
    expect(prisma.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { priority: 'high' } })
    );
    expect(res.body).toEqual([{ id: 1, title: 'High priority' }]);
  });

  it('should use authenticated user id when building filter', async () => {
    const userToken = createToken(55);
    mockBuildFilterWhere.mockReturnValueOnce({ assigneeId: 55 });
    prisma.task.findMany.mockResolvedValueOnce([]);

    await request(app)
      .post('/api/tasks/filter')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ criteria: [] })
      .expect(200);

    expect(mockBuildFilterWhere).toHaveBeenCalledWith([], 55);
  });

  it('should return 400 when filter builder throws statusCode 400', async () => {
    const err = Object.assign(new Error('Invalid filter criteria'), { statusCode: 400 });
    mockBuildFilterWhere.mockImplementationOnce(() => {
      throw err;
    });

    const res = await request(app)
      .post('/api/tasks/filter')
      .set('Authorization', `Bearer ${token}`)
      .send({ criteria: [{ field: 'status', operator: 'equals', value: 'x' }] })
      .expect(400);

    expect(res.body).toEqual({ error: 'Invalid filter criteria' });
  });

  it('should return 500 on unexpected errors', async () => {
    mockBuildFilterWhere.mockImplementationOnce(() => {
      throw new Error('Query execution error');
    });

    const res = await request(app)
      .post('/api/tasks/filter')
      .set('Authorization', `Bearer ${token}`)
      .send({ criteria: [] })
      .expect(500);

    expect(res.body).toEqual({ error: 'Query execution error' });
  });
});
