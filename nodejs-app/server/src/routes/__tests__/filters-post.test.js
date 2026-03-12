import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

const mockSaveFilterSet = jest.fn();

jest.unstable_mockModule('../../services/FilterService.js', () => ({
  __esModule: true,
  default: {
    saveFilterSet: mockSaveFilterSet,
    getUserFilterSets: jest.fn(),
    deleteFilterSet: jest.fn(),
    applyFilters: jest.fn(),
  },
}));

const { default: filtersRouter } = await import('../filters.js');

const app = express();
app.use(express.json());
app.use('/api/filters', filtersRouter);

function createAuthToken(payload = {}) {
  const user = {
    id: 1,
    email: 'filters@test.com',
    username: 'filter-user',
    role: 'user',
    ...payload,
  };

  return jwt.sign(user, process.env.JWT_SECRET || 'test-secret', { expiresIn: '1h' });
}

describe('POST /api/filters', () => {
  let token;

  beforeEach(() => {
    jest.clearAllMocks();
    token = createAuthToken();
  });

  it('should return 401 when no token is provided', async () => {
    await request(app)
      .post('/api/filters')
      .send({ name: 'My Filter', criteria: [] })
      .expect(401);
  });

  it('should return 400 when name is missing', async () => {
    const res = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ criteria: [] })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'name' })])
    );
  });

  it('should return 400 when criteria is missing', async () => {
    const res = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'My Filter' })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'criteria' })])
    );
  });

  it('should return 400 when criteria is not an array', async () => {
    const res = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'My Filter', criteria: { field: 'status' } })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'criteria' })])
    );
  });

  it('should create a filter set with valid data', async () => {
    const criteria = [{ field: 'priority', operator: 'equals', value: 'high' }];
    const created = {
      id: 11,
      userId: 1,
      name: 'High Priority',
      criteria,
      createdAt: new Date('2025-01-01T10:00:00.000Z'),
    };
    mockSaveFilterSet.mockResolvedValueOnce(created);

    const res = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'High Priority', criteria })
      .expect(201);

    expect(mockSaveFilterSet).toHaveBeenCalledWith(1, 'High Priority', criteria);
    expect(res.body).toMatchObject({
      id: 11,
      userId: 1,
      name: 'High Priority',
      criteria,
    });
  });

  it('should map service validation errors to 400', async () => {
    mockSaveFilterSet.mockRejectedValueOnce(new Error('Name must be a non-empty string'));

    const res = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'x', criteria: [] })
      .expect(400);

    expect(res.body).toEqual({ error: 'Name must be a non-empty string' });
  });

  it('should return 500 on unexpected service errors', async () => {
    mockSaveFilterSet.mockRejectedValueOnce(new Error('Database unavailable'));

    const res = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'x', criteria: [] })
      .expect(500);

    expect(res.body).toEqual({ error: 'Database unavailable' });
  });
});
