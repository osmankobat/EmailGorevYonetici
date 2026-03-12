import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

const mockCalculateCriticalPath = jest.fn();

jest.unstable_mockModule('../../services/DependencyService.js', () => ({
  __esModule: true,
  default: {
    calculateCriticalPath: mockCalculateCriticalPath,
  },
}));

const { default: tasksRouter } = await import('../tasks.js');

const app = express();
app.use(express.json());
app.use('/api/tasks', tasksRouter);

function createAuthToken(payload = {}) {
  const user = {
    id: 1,
    email: 'critical-path@test.com',
    role: 'user',
    ...payload,
  };

  return jwt.sign(user, process.env.JWT_SECRET || 'test-secret', { expiresIn: '1h' });
}

describe('Critical Path Endpoint', () => {
  let authToken;

  beforeEach(() => {
    jest.clearAllMocks();
    authToken = createAuthToken();
  });

  it('should calculate critical path for provided taskIds', async () => {
    mockCalculateCriticalPath.mockResolvedValue({
      criticalPath: [
        { id: 101, title: 'Task 1', estimatedHours: 8 },
        { id: 102, title: 'Task 2', estimatedHours: 4 },
        { id: 103, title: 'Task 3', estimatedHours: 6 },
      ],
      totalDuration: 18,
    });

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: [101, 102, 103] })
      .expect(200);

    expect(mockCalculateCriticalPath).toHaveBeenCalledWith([101, 102, 103]);
    expect(response.body.criticalPath).toHaveLength(3);
    expect(response.body.totalDuration).toBe(18);
  });

  it('should calculate critical path when request body is empty', async () => {
    mockCalculateCriticalPath.mockResolvedValue({
      criticalPath: [],
      totalDuration: 0,
    });

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(200);

    expect(mockCalculateCriticalPath).toHaveBeenCalledWith(null);
    expect(response.body.totalDuration).toBe(0);
  });

  it('should pass nullable taskIds to service', async () => {
    mockCalculateCriticalPath.mockResolvedValue({
      criticalPath: [{ id: 1, title: 'Only Task' }],
      totalDuration: 1,
    });

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: null })
      .expect(200);

    expect(mockCalculateCriticalPath).toHaveBeenCalledWith(null);
    expect(response.body.totalDuration).toBe(1);
  });

  it('should return 400 for invalid taskIds format', async () => {
    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: 'not-an-array' })
      .expect(400);

    expect(response.body.error).toBe('Validation failed');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'taskIds' }),
      ])
    );
    expect(mockCalculateCriticalPath).not.toHaveBeenCalled();
  });

  it('should return 401 without authentication', async () => {
    await request(app)
      .post('/api/tasks/critical-path')
      .send({ taskIds: [] })
      .expect(401);
  });

  it('should return 500 when service throws', async () => {
    mockCalculateCriticalPath.mockRejectedValue(new Error('Unexpected DB error'));

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: [1, 2] })
      .expect(500);

    expect(response.body).toEqual({ error: 'Unexpected DB error' });
  });
});
