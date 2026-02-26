/**
 * Tests for GET /api/filters endpoint
 * Feature: advanced-task-manager-improvements
 * Task: 1.2 GET /api/filters endpoint'i oluştur
 * 
 * Prerequisites:
 * Run: npm install --save-dev jest supertest fast-check
 * 
 * To run tests:
 * npm test -- filters.test.js
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import fc from 'fast-check';
import filtersRouter from '../filters.js';
import prisma from '../../lib/prisma.js';
import jwt from 'jsonwebtoken';

// Mock Prisma
jest.mock('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    filterSet: {
      findMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    task: {
      findMany: jest.fn(),
    },
  },
}));

// Create test app
const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/api/filters', filtersRouter);
  return app;
};

// Helper to create valid JWT token
const createToken = (userId = 1) => {
  return jwt.sign(
    { id: userId, email: 'test@example.com' },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );
};

describe('GET /api/filters', () => {
  let app;
  let token;

  beforeEach(() => {
    app = createTestApp();
    token = createToken(1);
    jest.clearAllMocks();
  });

  describe('Unit Tests', () => {
    it('should return 401 when no token is provided', async () => {
      const response = await request(app)
        .get('/api/filters')
        .expect(401);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Token');
    });

    it('should return 401 when invalid token is provided', async () => {
      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return empty array when user has no saved filters', async () => {
      prisma.filterSet.findMany.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual([]);
      expect(prisma.filterSet.findMany).toHaveBeenCalledWith({
        where: { userId: 1 },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should return user filter sets with parsed criteria', async () => {
      const mockFilterSets = [
        {
          id: 1,
          name: 'High Priority Tasks',
          criteria: JSON.stringify([
            { field: 'priority', operator: 'equals', value: 'high' }
          ]),
          userId: 1,
          createdAt: new Date('2024-01-01'),
          updatedAt: new Date('2024-01-01'),
        },
        {
          id: 2,
          name: 'Pending Tasks',
          criteria: JSON.stringify([
            { field: 'status', operator: 'equals', value: 'pending' }
          ]),
          userId: 1,
          createdAt: new Date('2024-01-02'),
          updatedAt: new Date('2024-01-02'),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toHaveLength(2);
      expect(response.body[0].criteria).toEqual([
        { field: 'priority', operator: 'equals', value: 'high' }
      ]);
      expect(response.body[1].criteria).toEqual([
        { field: 'status', operator: 'equals', value: 'pending' }
      ]);
    });

    it('should return filters ordered by creation date descending', async () => {
      const mockFilterSets = [
        {
          id: 3,
          name: 'Newest Filter',
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date('2024-01-03'),
          updatedAt: new Date('2024-01-03'),
        },
        {
          id: 2,
          name: 'Middle Filter',
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date('2024-01-02'),
          updatedAt: new Date('2024-01-02'),
        },
        {
          id: 1,
          name: 'Oldest Filter',
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date('2024-01-01'),
          updatedAt: new Date('2024-01-01'),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body[0].id).toBe(3);
      expect(response.body[1].id).toBe(2);
      expect(response.body[2].id).toBe(1);
      expect(prisma.filterSet.findMany).toHaveBeenCalledWith({
        where: { userId: 1 },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should only return filters belonging to the authenticated user', async () => {
      const userToken = createToken(5);
      const mockFilterSets = [
        {
          id: 10,
          name: 'User 5 Filter',
          criteria: JSON.stringify([]),
          userId: 5,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(prisma.filterSet.findMany).toHaveBeenCalledWith({
        where: { userId: 5 },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should handle database errors gracefully', async () => {
      prisma.filterSet.findMany.mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Database connection failed');
    });

    it('should handle malformed JSON in criteria gracefully', async () => {
      const mockFilterSets = [
        {
          id: 1,
          name: 'Broken Filter',
          criteria: 'invalid json{',
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle complex filter criteria with multiple operators', async () => {
      const complexCriteria = [
        { field: 'priority', operator: 'in', value: ['high', 'medium'] },
        { field: 'dueDate', operator: 'between', value: { start: '2024-01-01', end: '2024-12-31' } },
        { field: 'title', operator: 'contains', value: 'urgent' },
        { field: 'status', operator: 'equals', value: 'pending' },
      ];

      const mockFilterSets = [
        {
          id: 1,
          name: 'Complex Filter',
          criteria: JSON.stringify(complexCriteria),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body[0].criteria).toEqual(complexCriteria);
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 2: Filtre Seti Round-Trip
     * Validates: Gereksinim 1.2
     * 
     * For any filter set saved and retrieved, it should contain the same criteria.
     */
    it('Property 2: Filter set round-trip - saved criteria should match retrieved criteria', () => {
      fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              field: fc.constantFrom('priority', 'status', 'category', 'title', 'dueDate'),
              operator: fc.constantFrom('equals', 'contains', 'in', 'gt', 'lt', 'between'),
              value: fc.oneof(
                fc.string(),
                fc.integer(),
                fc.array(fc.string()),
                fc.record({ start: fc.string(), end: fc.string() })
              ),
            }),
            { minLength: 0, maxLength: 10 }
          ),
          async (criteria) => {
            const mockFilterSet = {
              id: 1,
              name: 'Test Filter',
              criteria: JSON.stringify(criteria),
              userId: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.findMany.mockResolvedValue([mockFilterSet]);

            const response = await request(app)
              .get('/api/filters')
              .set('Authorization', `Bearer ${token}`);

            // The retrieved criteria should match the original criteria
            expect(response.status).toBe(200);
            expect(response.body[0].criteria).toEqual(criteria);
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: User Isolation
     * Validates: Gereksinim 3.7, 7.3
     * 
     * For any user ID, the endpoint should only return filters belonging to that user.
     */
    it('Property: User isolation - endpoint should only return filters for authenticated user', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }),
          fc.array(
            fc.record({
              id: fc.integer({ min: 1, max: 10000 }),
              name: fc.string({ minLength: 1, maxLength: 50 }),
              criteria: fc.jsonValue(),
              userId: fc.integer({ min: 1, max: 1000 }),
              createdAt: fc.date(),
              updatedAt: fc.date(),
            }),
            { minLength: 0, maxLength: 20 }
          ),
          async (userId, allFilters) => {
            const userToken = createToken(userId);
            const userFilters = allFilters.filter(f => f.userId === userId);

            prisma.filterSet.findMany.mockImplementation(({ where }) => {
              if (where.userId === userId) {
                return Promise.resolve(
                  userFilters.map(f => ({
                    ...f,
                    criteria: JSON.stringify(f.criteria),
                  }))
                );
              }
              return Promise.resolve([]);
            });

            const response = await request(app)
              .get('/api/filters')
              .set('Authorization', `Bearer ${userToken}`);

            expect(response.status).toBe(200);
            
            // All returned filters should belong to the authenticated user
            response.body.forEach(filter => {
              const originalFilter = allFilters.find(f => f.id === filter.id);
              if (originalFilter) {
                expect(originalFilter.userId).toBe(userId);
              }
            });
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: JSON Serialization Consistency
     * 
     * For any valid JSON criteria, serialization and deserialization should be consistent.
     */
    it('Property: JSON serialization consistency', () => {
      fc.assert(
        fc.asyncProperty(
          fc.jsonValue(),
          async (criteria) => {
            const mockFilterSet = {
              id: 1,
              name: 'Test',
              criteria: JSON.stringify(criteria),
              userId: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.findMany.mockResolvedValue([mockFilterSet]);

            const response = await request(app)
              .get('/api/filters')
              .set('Authorization', `Bearer ${token}`);

            if (response.status === 200) {
              // The parsed criteria should be deeply equal to the original
              expect(response.body[0].criteria).toEqual(criteria);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty criteria array', async () => {
      const mockFilterSets = [
        {
          id: 1,
          name: 'Empty Filter',
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body[0].criteria).toEqual([]);
    });

    it('should handle very long filter names', async () => {
      const longName = 'A'.repeat(1000);
      const mockFilterSets = [
        {
          id: 1,
          name: longName,
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body[0].name).toBe(longName);
    });

    it('should handle large number of filter sets', async () => {
      const mockFilterSets = Array.from({ length: 1000 }, (_, i) => ({
        id: i + 1,
        name: `Filter ${i + 1}`,
        criteria: JSON.stringify([{ field: 'status', operator: 'equals', value: 'pending' }]),
        userId: 1,
        createdAt: new Date(Date.now() - i * 1000),
        updatedAt: new Date(Date.now() - i * 1000),
      }));

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toHaveLength(1000);
    });

    it('should handle special characters in filter names', async () => {
      const specialName = '!@#$%^&*()_+-=[]{}|;:\'",.<>?/~`';
      const mockFilterSets = [
        {
          id: 1,
          name: specialName,
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body[0].name).toBe(specialName);
    });

    it('should handle Unicode characters in filter names', async () => {
      const unicodeName = '测试 フィルター مرشح фильтр 🔍';
      const mockFilterSets = [
        {
          id: 1,
          name: unicodeName,
          criteria: JSON.stringify([]),
          userId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];

      prisma.filterSet.findMany.mockResolvedValue(mockFilterSets);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body[0].name).toBe(unicodeName);
    });
  });

  describe('Integration Tests', () => {
    it('should work with real JWT tokens', async () => {
      const realToken = jwt.sign(
        { id: 42, email: 'real@example.com', role: 'user' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      prisma.filterSet.findMany.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${realToken}`)
        .expect(200);

      expect(prisma.filterSet.findMany).toHaveBeenCalledWith({
        where: { userId: 42 },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should reject expired tokens', async () => {
      const expiredToken = jwt.sign(
        { id: 1, email: 'test@example.com' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '-1h' } // Already expired
      );

      const response = await request(app)
        .get('/api/filters')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });
});

describe('DELETE /api/filters/:id', () => {
  let app;
  let token;

  beforeEach(() => {
    app = createTestApp();
    token = createToken(1);
    jest.clearAllMocks();
  });

  describe('Unit Tests', () => {
    it('should return 401 when no token is provided', async () => {
      const response = await request(app)
        .delete('/api/filters/1')
        .expect(401);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Token');
    });

    it('should return 401 when invalid token is provided', async () => {
      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 404 when filter set does not exist', async () => {
      prisma.filterSet.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/filters/999')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Filter set not found');
      expect(prisma.filterSet.findUnique).toHaveBeenCalledWith({
        where: { id: 999 },
      });
    });

    it('should return 403 when user tries to delete another user\'s filter', async () => {
      const mockFilterSet = {
        id: 1,
        name: 'Other User Filter',
        criteria: JSON.stringify([]),
        userId: 999, // Different user
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Unauthorized');
      expect(prisma.filterSet.delete).not.toHaveBeenCalled();
    });

    it('should successfully delete filter set when user owns it', async () => {
      const mockFilterSet = {
        id: 1,
        name: 'My Filter',
        criteria: JSON.stringify([]),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({ success: true });
      expect(prisma.filterSet.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
      });
      expect(prisma.filterSet.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should handle database errors during lookup gracefully', async () => {
      prisma.filterSet.findUnique.mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Database connection failed');
    });

    it('should handle database errors during deletion gracefully', async () => {
      const mockFilterSet = {
        id: 1,
        name: 'My Filter',
        criteria: JSON.stringify([]),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      prisma.filterSet.delete.mockRejectedValue(new Error('Delete operation failed'));

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Delete operation failed');
    });

    it('should handle non-numeric filter IDs', async () => {
      const response = await request(app)
        .delete('/api/filters/abc')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle negative filter IDs', async () => {
      prisma.filterSet.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/filters/-1')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Filter set not found');
    });

    it('should handle zero as filter ID', async () => {
      prisma.filterSet.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/filters/0')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Filter set not found');
    });

    it('should handle very large filter IDs', async () => {
      const largeId = 999999999;
      prisma.filterSet.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete(`/api/filters/${largeId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Filter set not found');
      expect(prisma.filterSet.findUnique).toHaveBeenCalledWith({
        where: { id: largeId },
      });
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 14: Yetkilendirme Kontrolü
     * Validates: Gereksinim 3.7, 7.3, 7.4
     * 
     * For any filter deletion attempt, if the user doesn't own the filter,
     * the system should reject access and return 403 error.
     */
    it('Property 14: Authorization control - should reject deletion of filters not owned by user', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }), // Filter owner ID
          fc.integer({ min: 1, max: 1000 }), // Requesting user ID
          fc.integer({ min: 1, max: 10000 }), // Filter ID
          async (ownerId, requesterId, filterId) => {
            // Skip when owner and requester are the same
            fc.pre(ownerId !== requesterId);

            const mockFilterSet = {
              id: filterId,
              name: 'Test Filter',
              criteria: JSON.stringify([]),
              userId: ownerId,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
            const requesterToken = createToken(requesterId);

            const response = await request(app)
              .delete(`/api/filters/${filterId}`)
              .set('Authorization', `Bearer ${requesterToken}`);

            // Should return 403 Forbidden
            expect(response.status).toBe(403);
            expect(response.body.error).toBe('Unauthorized');
            
            // Delete should not be called
            expect(prisma.filterSet.delete).not.toHaveBeenCalled();
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Successful Deletion for Owner
     * Validates: Gereksinim 1.4
     * 
     * For any filter owned by the authenticated user, deletion should succeed.
     */
    it('Property: Successful deletion - owner should be able to delete their own filters', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }), // User ID
          fc.integer({ min: 1, max: 10000 }), // Filter ID
          fc.string({ minLength: 1, maxLength: 100 }), // Filter name
          async (userId, filterId, filterName) => {
            const mockFilterSet = {
              id: filterId,
              name: filterName,
              criteria: JSON.stringify([]),
              userId: userId,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
            prisma.filterSet.delete.mockResolvedValue(mockFilterSet);
            
            const userToken = createToken(userId);

            const response = await request(app)
              .delete(`/api/filters/${filterId}`)
              .set('Authorization', `Bearer ${userToken}`);

            // Should return 200 with success
            expect(response.status).toBe(200);
            expect(response.body).toEqual({ success: true });
            
            // Delete should be called with correct ID
            expect(prisma.filterSet.delete).toHaveBeenCalledWith({
              where: { id: filterId },
            });
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Non-existent Filter Handling
     * Validates: Gereksinim 1.4
     * 
     * For any non-existent filter ID, the system should return 404.
     */
    it('Property: Non-existent filter - should return 404 for any non-existent filter', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          async (filterId) => {
            prisma.filterSet.findUnique.mockResolvedValue(null);

            const response = await request(app)
              .delete(`/api/filters/${filterId}`)
              .set('Authorization', `Bearer ${token}`);

            // Should return 404
            expect(response.status).toBe(404);
            expect(response.body.error).toBe('Filter set not found');
            
            // Delete should not be called
            expect(prisma.filterSet.delete).not.toHaveBeenCalled();
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Idempotency Check
     * 
     * Attempting to delete the same filter twice should fail on the second attempt.
     */
    it('Property: Idempotency - second deletion attempt should fail', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          async (filterId) => {
            const mockFilterSet = {
              id: filterId,
              name: 'Test Filter',
              criteria: JSON.stringify([]),
              userId: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            // First deletion succeeds
            prisma.filterSet.findUnique.mockResolvedValueOnce(mockFilterSet);
            prisma.filterSet.delete.mockResolvedValueOnce(mockFilterSet);

            const firstResponse = await request(app)
              .delete(`/api/filters/${filterId}`)
              .set('Authorization', `Bearer ${token}`);

            expect(firstResponse.status).toBe(200);

            // Second deletion fails (filter no longer exists)
            prisma.filterSet.findUnique.mockResolvedValueOnce(null);

            const secondResponse = await request(app)
              .delete(`/api/filters/${filterId}`)
              .set('Authorization', `Bearer ${token}`);

            expect(secondResponse.status).toBe(404);
            expect(secondResponse.body.error).toBe('Filter set not found');
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle filter with complex criteria being deleted', async () => {
      const complexCriteria = [
        { field: 'priority', operator: 'in', value: ['high', 'medium'] },
        { field: 'dueDate', operator: 'between', value: { start: '2024-01-01', end: '2024-12-31' } },
        { field: 'title', operator: 'contains', value: 'urgent' },
      ];

      const mockFilterSet = {
        id: 1,
        name: 'Complex Filter',
        criteria: JSON.stringify(complexCriteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({ success: true });
    });

    it('should handle deletion of filter with special characters in name', async () => {
      const mockFilterSet = {
        id: 1,
        name: '!@#$%^&*()_+-=[]{}|;:\'",.<>?/~`',
        criteria: JSON.stringify([]),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({ success: true });
    });

    it('should handle deletion of filter with Unicode characters in name', async () => {
      const mockFilterSet = {
        id: 1,
        name: '测试 フィルター مرشح фильтр 🔍',
        criteria: JSON.stringify([]),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({ success: true });
    });

    it('should handle concurrent deletion attempts', async () => {
      const mockFilterSet = {
        id: 1,
        name: 'Test Filter',
        criteria: JSON.stringify([]),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // First request finds the filter
      prisma.filterSet.findUnique.mockResolvedValueOnce(mockFilterSet);
      prisma.filterSet.delete.mockResolvedValueOnce(mockFilterSet);

      // Second concurrent request also finds the filter initially
      prisma.filterSet.findUnique.mockResolvedValueOnce(mockFilterSet);
      // But deletion fails due to race condition
      prisma.filterSet.delete.mockRejectedValueOnce(new Error('Record not found'));

      const [response1, response2] = await Promise.all([
        request(app)
          .delete('/api/filters/1')
          .set('Authorization', `Bearer ${token}`),
        request(app)
          .delete('/api/filters/1')
          .set('Authorization', `Bearer ${token}`)
      ]);

      // One should succeed, one should fail
      const statuses = [response1.status, response2.status].sort();
      expect(statuses).toContain(200);
      expect(statuses).toContain(500);
    });
  });

  describe('Integration Tests', () => {
    it('should work with real JWT tokens', async () => {
      const realToken = jwt.sign(
        { id: 42, email: 'real@example.com', role: 'user' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const mockFilterSet = {
        id: 1,
        name: 'Test Filter',
        criteria: JSON.stringify([]),
        userId: 42,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${realToken}`)
        .expect(200);

      expect(response.body).toEqual({ success: true });
      expect(prisma.filterSet.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should reject expired tokens', async () => {
      const expiredToken = jwt.sign(
        { id: 1, email: 'test@example.com' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '-1h' }
      );

      const response = await request(app)
        .delete('/api/filters/1')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle complete delete workflow', async () => {
      // Create a filter (simulated)
      const mockFilterSet = {
        id: 123,
        name: 'Workflow Test Filter',
        criteria: JSON.stringify([
          { field: 'status', operator: 'equals', value: 'pending' }
        ]),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // Verify it exists
      prisma.filterSet.findUnique.mockResolvedValue(mockFilterSet);
      
      // Delete it
      prisma.filterSet.delete.mockResolvedValue(mockFilterSet);

      const deleteResponse = await request(app)
        .delete('/api/filters/123')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(deleteResponse.body).toEqual({ success: true });

      // Verify it's gone
      prisma.filterSet.findUnique.mockResolvedValue(null);

      const verifyResponse = await request(app)
        .delete('/api/filters/123')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(verifyResponse.body.error).toBe('Filter set not found');
    });
  });
});
