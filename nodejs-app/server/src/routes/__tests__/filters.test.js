import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

const mockGetUserFilterSets = jest.fn();
const mockDeleteFilterSet = jest.fn();
const mockApplyFilters = jest.fn();

jest.unstable_mockModule('../../services/FilterService.js', () => ({
  __esModule: true,
  default: {
    saveFilterSet: jest.fn(),
    getUserFilterSets: mockGetUserFilterSets,
    deleteFilterSet: mockDeleteFilterSet,
    applyFilters: mockApplyFilters,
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

describe('Filters Routes (/api/filters)', () => {
  let token;

  beforeEach(() => {
    jest.clearAllMocks();
    token = createAuthToken();
  });

  describe('GET /api/filters', () => {
    it('should return 401 when token is missing', async () => {
      await request(app)
        .get('/api/filters')
        .expect(401);
    });

    it('should return user filter sets', async () => {
      const saved = [
        { id: 1, name: 'High', criteria: [{ field: 'priority', operator: 'equals', value: 'high' }], userId: 1 },
      ];
      mockGetUserFilterSets.mockResolvedValueOnce(saved);

      const res = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(mockGetUserFilterSets).toHaveBeenCalledWith(1);
      expect(res.body).toEqual(saved);
    });

    it('should return 500 when service throws', async () => {
      mockGetUserFilterSets.mockRejectedValueOnce(new Error('Read failed'));

      const res = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(res.body).toEqual({ error: 'Read failed' });
    });
  });

  describe('DELETE /api/filters/:id', () => {
    it('should return 401 when token is missing', async () => {
      await request(app)
        .delete('/api/filters/1')
        .expect(401);
    });

    it('should delete filter set and return success', async () => {
      mockDeleteFilterSet.mockResolvedValueOnce(true);

      const res = await request(app)
        .delete('/api/filters/10')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(mockDeleteFilterSet).toHaveBeenCalledWith(10, 1);
      expect(res.body).toEqual({ success: true });
    });

    it('should return 404 when filter set is missing', async () => {
      mockDeleteFilterSet.mockRejectedValueOnce(new Error('Filter set not found'));

      const res = await request(app)
        .delete('/api/filters/999')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(res.body).toEqual({ error: 'Filter set not found' });
    });

    it('should return 403 when service throws unauthorized error', async () => {
      mockDeleteFilterSet.mockRejectedValueOnce(new Error('Unauthorized: Filter set does not belong to user'));

      const res = await request(app)
        .delete('/api/filters/5')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      expect(res.body).toEqual({ error: 'Unauthorized' });
    });

    it('should return 500 on unexpected errors', async () => {
      mockDeleteFilterSet.mockRejectedValueOnce(new Error('Delete failed'));

      const res = await request(app)
        .delete('/api/filters/5')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(res.body).toEqual({ error: 'Delete failed' });
    });
  });

  describe('POST /api/filters/apply', () => {
    it('should return 401 when token is missing', async () => {
      await request(app)
        .post('/api/filters/apply')
        .send({ criteria: [] })
        .expect(401);
    });

    it('should return 400 when body is invalid', async () => {
      const res = await request(app)
        .post('/api/filters/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(400);

      expect(res.body.error).toBe('Validation failed');
      expect(res.body.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'criteria' })])
      );
    });

    it('should apply filters and return tasks', async () => {
      const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
      const tasks = [{ id: 1, title: 'Pending task', status: 'pending' }];
      mockApplyFilters.mockResolvedValueOnce(tasks);

      const res = await request(app)
        .post('/api/filters/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria })
        .expect(200);

      expect(mockApplyFilters).toHaveBeenCalledWith(1, criteria);
      expect(res.body).toEqual(tasks);
    });

    it('should map validation-style service errors to 400', async () => {
      mockApplyFilters.mockRejectedValueOnce(new Error('Unsupported operator: like'));

      const res = await request(app)
        .post('/api/filters/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: [{ field: 'title', operator: 'like', value: 'x' }] })
        .expect(400);

      expect(res.body).toEqual({ error: 'Unsupported operator: like' });
    });

    it('should return 500 on unexpected service errors', async () => {
      mockApplyFilters.mockRejectedValueOnce(new Error('Query execution error'));

      const res = await request(app)
        .post('/api/filters/apply')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: [] })
        .expect(500);

      expect(res.body).toEqual({ error: 'Query execution error' });
    });
  });
});
