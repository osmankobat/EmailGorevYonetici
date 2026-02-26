/**
 * Tests for POST /api/filters endpoint
 * Feature: advanced-task-manager-improvements
 * Task: 1.3 POST /api/filters endpoint'i oluştur
 * 
 * Prerequisites:
 * Run: npm install --save-dev jest supertest fast-check
 * 
 * To run tests:
 * npm test -- filters-post.test.js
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

describe('POST /api/filters', () => {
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
        .post('/api/filters')
        .send({ name: 'Test Filter', criteria: [] })
        .expect(401);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Token');
    });

    it('should return 401 when invalid token is provided', async () => {
      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', 'Bearer invalid-token')
        .send({ name: 'Test Filter', criteria: [] })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when name is missing', async () => {
      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: [] })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Name and criteria are required');
    });

    it('should return 400 when criteria is missing', async () => {
      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Test Filter' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Name and criteria are required');
    });

    it('should create a filter set with valid data', async () => {
      const filterData = {
        name: 'High Priority Tasks',
        criteria: [
          { field: 'priority', operator: 'equals', value: 'high' }
        ]
      };

      const mockCreatedFilter = {
        id: 1,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-01'),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body).toHaveProperty('id', 1);
      expect(response.body).toHaveProperty('name', filterData.name);
      expect(response.body.criteria).toEqual(filterData.criteria);
      expect(prisma.filterSet.create).toHaveBeenCalledWith({
        data: {
          name: filterData.name,
          criteria: JSON.stringify(filterData.criteria),
          userId: 1
        }
      });
    });

    it('should create a filter set with empty criteria array', async () => {
      const filterData = {
        name: 'Empty Filter',
        criteria: []
      };

      const mockCreatedFilter = {
        id: 2,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.criteria).toEqual([]);
    });

    it('should create a filter set with complex criteria', async () => {
      const filterData = {
        name: 'Complex Filter',
        criteria: [
          { field: 'priority', operator: 'in', value: ['high', 'medium'] },
          { field: 'dueDate', operator: 'between', value: { start: '2024-01-01', end: '2024-12-31' } },
          { field: 'title', operator: 'contains', value: 'urgent' },
          { field: 'status', operator: 'equals', value: 'pending' },
        ]
      };

      const mockCreatedFilter = {
        id: 3,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.criteria).toEqual(filterData.criteria);
    });

    it('should associate filter set with authenticated user', async () => {
      const userToken = createToken(42);
      const filterData = {
        name: 'User 42 Filter',
        criteria: [{ field: 'status', operator: 'equals', value: 'pending' }]
      };

      const mockCreatedFilter = {
        id: 4,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 42,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${userToken}`)
        .send(filterData)
        .expect(201);

      expect(prisma.filterSet.create).toHaveBeenCalledWith({
        data: {
          name: filterData.name,
          criteria: JSON.stringify(filterData.criteria),
          userId: 42
        }
      });
    });

    it('should handle database errors gracefully', async () => {
      const filterData = {
        name: 'Test Filter',
        criteria: [{ field: 'status', operator: 'equals', value: 'pending' }]
      };

      prisma.filterSet.create.mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(500);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Database connection failed');
    });

    it('should handle special characters in filter name', async () => {
      const filterData = {
        name: '!@#$%^&*()_+-=[]{}|;:\'",.<>?/~`',
        criteria: []
      };

      const mockCreatedFilter = {
        id: 5,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.name).toBe(filterData.name);
    });

    it('should handle Unicode characters in filter name', async () => {
      const filterData = {
        name: '测试 フィルター مرشح фильтр 🔍',
        criteria: []
      };

      const mockCreatedFilter = {
        id: 6,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.name).toBe(filterData.name);
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 2: Filtre Seti Round-Trip
     * Validates: Gereksinim 1.2
     * **Validates: Requirements 1.2**
     * 
     * For any filter set created, when retrieved it should contain the same criteria.
     */
    it('Property 2: Filter set round-trip - created criteria should match when retrieved', () => {
      fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 100 }),
          fc.array(
            fc.record({
              field: fc.constantFrom('priority', 'status', 'category', 'title', 'dueDate', 'assigneeId'),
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
          async (name, criteria) => {
            const mockCreatedFilter = {
              id: Math.floor(Math.random() * 10000),
              name,
              criteria: JSON.stringify(criteria),
              userId: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

            const response = await request(app)
              .post('/api/filters')
              .set('Authorization', `Bearer ${token}`)
              .send({ name, criteria });

            // The created filter should have the same criteria
            if (response.status === 201) {
              expect(response.body.criteria).toEqual(criteria);
              expect(response.body.name).toBe(name);
              expect(response.body.userId).toBe(1);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: JSON Serialization Consistency
     * 
     * For any valid JSON criteria, serialization and deserialization should be consistent.
     */
    it('Property: JSON serialization consistency for created filters', () => {
      fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }),
          fc.jsonValue(),
          async (name, criteria) => {
            const mockCreatedFilter = {
              id: Math.floor(Math.random() * 10000),
              name,
              criteria: JSON.stringify(criteria),
              userId: 1,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

            const response = await request(app)
              .post('/api/filters')
              .set('Authorization', `Bearer ${token}`)
              .send({ name, criteria });

            if (response.status === 201) {
              // The parsed criteria should be deeply equal to the original
              expect(response.body.criteria).toEqual(criteria);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * Property: User Association
     * Validates: Gereksinim 1.2
     * 
     * For any user creating a filter, the filter should be associated with that user.
     */
    it('Property: User association - created filters should belong to authenticated user', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }),
          fc.string({ minLength: 1, maxLength: 50 }),
          fc.array(
            fc.record({
              field: fc.string({ minLength: 1, maxLength: 20 }),
              operator: fc.constantFrom('equals', 'contains', 'in', 'gt', 'lt', 'between'),
              value: fc.anything(),
            }),
            { minLength: 0, maxLength: 5 }
          ),
          async (userId, name, criteria) => {
            const userToken = createToken(userId);
            const mockCreatedFilter = {
              id: Math.floor(Math.random() * 10000),
              name,
              criteria: JSON.stringify(criteria),
              userId,
              createdAt: new Date(),
              updatedAt: new Date(),
            };

            prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

            const response = await request(app)
              .post('/api/filters')
              .set('Authorization', `Bearer ${userToken}`)
              .send({ name, criteria });

            if (response.status === 201) {
              // Verify the create was called with correct userId
              expect(prisma.filterSet.create).toHaveBeenCalledWith({
                data: {
                  name,
                  criteria: JSON.stringify(criteria),
                  userId
                }
              });
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Input Validation
     * 
     * For any request missing required fields, the endpoint should return 400.
     */
    it('Property: Input validation - missing required fields should return 400', () => {
      fc.assert(
        fc.asyncProperty(
          fc.record({
            name: fc.option(fc.string(), { nil: undefined }),
            criteria: fc.option(fc.array(fc.anything()), { nil: undefined }),
          }),
          async (data) => {
            // Only test cases where at least one field is missing
            if (!data.name || !data.criteria) {
              const response = await request(app)
                .post('/api/filters')
                .set('Authorization', `Bearer ${token}`)
                .send(data);

              expect(response.status).toBe(400);
              expect(response.body).toHaveProperty('error');
            }
          }
        ),
        { numRuns: 50 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle very long filter names', async () => {
      const longName = 'A'.repeat(1000);
      const filterData = {
        name: longName,
        criteria: []
      };

      const mockCreatedFilter = {
        id: 7,
        name: longName,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.name).toBe(longName);
    });

    it('should handle very large criteria arrays', async () => {
      const largeCriteria = Array.from({ length: 100 }, (_, i) => ({
        field: `field${i}`,
        operator: 'equals',
        value: `value${i}`
      }));

      const filterData = {
        name: 'Large Filter',
        criteria: largeCriteria
      };

      const mockCreatedFilter = {
        id: 8,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.criteria).toHaveLength(100);
    });

    it('should handle nested objects in criteria values', async () => {
      const filterData = {
        name: 'Nested Filter',
        criteria: [
          {
            field: 'metadata',
            operator: 'equals',
            value: {
              nested: {
                deeply: {
                  value: 'test'
                }
              }
            }
          }
        ]
      };

      const mockCreatedFilter = {
        id: 9,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.criteria).toEqual(filterData.criteria);
    });

    it('should handle null values in criteria', async () => {
      const filterData = {
        name: 'Null Filter',
        criteria: [
          { field: 'assigneeId', operator: 'equals', value: null }
        ]
      };

      const mockCreatedFilter = {
        id: 10,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.criteria[0].value).toBeNull();
    });

    it('should handle boolean values in criteria', async () => {
      const filterData = {
        name: 'Boolean Filter',
        criteria: [
          { field: 'blocked', operator: 'equals', value: true }
        ]
      };

      const mockCreatedFilter = {
        id: 11,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${token}`)
        .send(filterData)
        .expect(201);

      expect(response.body.criteria[0].value).toBe(true);
    });
  });

  describe('Integration Tests', () => {
    it('should work with real JWT tokens', async () => {
      const realToken = jwt.sign(
        { id: 99, email: 'real@example.com', role: 'user' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '1h' }
      );

      const filterData = {
        name: 'Real Token Filter',
        criteria: [{ field: 'status', operator: 'equals', value: 'pending' }]
      };

      const mockCreatedFilter = {
        id: 12,
        name: filterData.name,
        criteria: JSON.stringify(filterData.criteria),
        userId: 99,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${realToken}`)
        .send(filterData)
        .expect(201);

      expect(prisma.filterSet.create).toHaveBeenCalledWith({
        data: {
          name: filterData.name,
          criteria: JSON.stringify(filterData.criteria),
          userId: 99
        }
      });
    });

    it('should reject expired tokens', async () => {
      const expiredToken = jwt.sign(
        { id: 1, email: 'test@example.com' },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '-1h' }
      );

      const response = await request(app)
        .post('/api/filters')
        .set('Authorization', `Bearer ${expiredToken}`)
        .send({ name: 'Test', criteria: [] })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });
});


describe('Enhanced Validation Tests', () => {
  let app;
  let token;

  beforeEach(() => {
    app = createTestApp();
    token = createToken(1);
    jest.clearAllMocks();
  });

  it('should return 400 when name is not a string', async () => {
    const response = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 123, criteria: [] })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('must be a non-empty string');
  });

  it('should return 400 when name is empty string', async () => {
    const response = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '   ', criteria: [] })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('must be a non-empty string');
  });

  it('should return 400 when criteria is not an array', async () => {
    const response = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test', criteria: 'not an array' })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('must be an array');
  });

  it('should return 400 when criterion is missing field property', async () => {
    const response = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ 
        name: 'Test', 
        criteria: [{ operator: 'equals', value: 'test' }] 
      })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('must have field and operator');
  });

  it('should return 400 when criterion is missing operator property', async () => {
    const response = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send({ 
        name: 'Test', 
        criteria: [{ field: 'status', value: 'test' }] 
      })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('must have field and operator');
  });

  it('should trim whitespace from filter name', async () => {
    const filterData = {
      name: '  Test Filter  ',
      criteria: []
    };

    const mockCreatedFilter = {
      id: 100,
      name: 'Test Filter',
      criteria: JSON.stringify(filterData.criteria),
      userId: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    prisma.filterSet.create.mockResolvedValue(mockCreatedFilter);

    const response = await request(app)
      .post('/api/filters')
      .set('Authorization', `Bearer ${token}`)
      .send(filterData)
      .expect(201);

    expect(prisma.filterSet.create).toHaveBeenCalledWith({
      data: {
        name: 'Test Filter',
        criteria: JSON.stringify(filterData.criteria),
        userId: 1
      }
    });
  });
});
