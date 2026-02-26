/**
 * Tests for POST /api/tasks/filter endpoint
 * Feature: advanced-task-manager-improvements
 * Task: 1.5 POST /api/tasks/filter endpoint'i oluştur
 * 
 * Prerequisites:
 * Run: npm install --save-dev jest supertest fast-check
 * 
 * To run tests:
 * npm test -- tasks-filter.test.js
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import fc from 'fast-check';
import tasksRouter from '../tasks.js';
import prisma from '../../lib/prisma.js';
import jwt from 'jsonwebtoken';

// Mock Prisma
jest.mock('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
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
const createToken = (userId = 1) => {
  return jwt.sign(
    { id: userId, email: 'test@example.com' },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );
};

describe('POST /api/tasks/filter', () => {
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
        .post('/api/tasks/filter')
        .send({ criteria: [] })
        .expect(401);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Token');
    });

    it('should return 400 when criteria is not provided', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(400);

      expect(response.body.error).toBe('Criteria must be an array');
    });

    it('should return 400 when criteria is not an array', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: 'not-an-array' })
        .expect(400);

      expect(response.body.error).toBe('Criteria must be an array');
    });

    it('should return empty array when no tasks match empty criteria', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: [] })
        .expect(200);

      expect(response.body).toEqual([]);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: { assigneeId: 1 },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should filter tasks with equals operator', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'High Priority Task',
          priority: 'high',
          status: 'pending',
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'equals', value: 'high' }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [{ priority: 'high' }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should filter tasks with contains operator', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Urgent task',
          priority: 'high',
          status: 'pending',
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'title', operator: 'contains', value: 'urgent' }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [{ title: { contains: 'urgent' } }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should filter tasks with in operator', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          priority: 'high',
          status: 'pending',
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        },
        {
          id: 2,
          title: 'Task 2',
          priority: 'medium',
          status: 'pending',
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'in', value: ['high', 'medium'] }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [{ priority: { in: ['high', 'medium'] } }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should return 400 when in operator value is not an array', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'in', value: 'high' }
          ]
        })
        .expect(400);

      expect(response.body.error).toContain('must be an array');
    });

    it('should filter tasks with gt operator', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          progress: 75,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'progress', operator: 'gt', value: 50 }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [{ progress: { gt: 50 } }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should filter tasks with lt operator', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          progress: 25,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'progress', operator: 'lt', value: 50 }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [{ progress: { lt: 50 } }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should filter tasks with between operator', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          progress: 50,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'progress', operator: 'between', value: { min: 25, max: 75 } }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [{ progress: { gte: 25, lte: 75 } }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should return 400 when between operator value missing min or max', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'progress', operator: 'between', value: { min: 25 } }
          ]
        })
        .expect(400);

      expect(response.body.error).toContain('must have min and max');
    });

    it('should apply multiple criteria with AND logic', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Urgent high priority task',
          priority: 'high',
          status: 'pending',
          progress: 60,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'equals', value: 'high' },
            { field: 'status', operator: 'equals', value: 'pending' },
            { field: 'progress', operator: 'gt', value: 50 }
          ]
        })
        .expect(200);

      expect(response.body).toEqual(mockTasks);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 1,
          AND: [
            { priority: 'high' },
            { status: 'pending' },
            { progress: { gt: 50 } }
          ]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should return 400 when criterion is missing field', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { operator: 'equals', value: 'high' }
          ]
        })
        .expect(400);

      expect(response.body.error).toContain('must have field, operator, and value');
    });

    it('should return 400 when criterion is missing operator', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', value: 'high' }
          ]
        })
        .expect(400);

      expect(response.body.error).toContain('must have field, operator, and value');
    });

    it('should return 400 when criterion is missing value', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'equals' }
          ]
        })
        .expect(400);

      expect(response.body.error).toContain('must have field, operator, and value');
    });

    it('should return 400 for unsupported operator', async () => {
      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'unsupported', value: 'high' }
          ]
        })
        .expect(400);

      expect(response.body.error).toContain('Unsupported operator');
    });

    it('should only return tasks for authenticated user', async () => {
      const userToken = createToken(5);
      const mockTasks = [
        {
          id: 10,
          title: 'User 5 Task',
          priority: 'high',
          assigneeId: 5,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'equals', value: 'high' }
          ]
        })
        .expect(200);

      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {
          assigneeId: 5,
          AND: [{ priority: 'high' }]
        },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' }
      });
    });

    it('should handle database errors gracefully', async () => {
      prisma.task.findMany.mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: [] })
        .expect(500);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Database connection failed');
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 1: Çoklu Filtre Kombinasyonları
     * Validates: Gereksinim 1.1, 1.3, 1.4, 1.5, 1.6
     * 
     * For any set of filter criteria, all returned tasks must match ALL criteria.
     */
    it('Property 1: Multiple filter combinations - all results must match all criteria', () => {
      fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              field: fc.constantFrom('priority', 'status', 'category'),
              operator: fc.constant('equals'),
              value: fc.oneof(
                fc.constantFrom('high', 'medium', 'low'),
                fc.constantFrom('pending', 'in-progress', 'completed'),
                fc.constantFrom('work', 'personal', 'general')
              )
            }),
            { minLength: 1, maxLength: 5 }
          ),
          async (criteria) => {
            // Generate mock tasks that match all criteria
            const matchingTask = {
              id: 1,
              title: 'Test Task',
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            // Apply all criteria to the mock task
            criteria.forEach(criterion => {
              matchingTask[criterion.field] = criterion.value;
            });

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({ criteria });

            expect(response.status).toBe(200);
            
            // Verify all returned tasks match all criteria
            response.body.forEach(task => {
              criteria.forEach(criterion => {
                expect(task[criterion.field]).toBe(criterion.value);
              });
            });
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: User Isolation
     * Validates: Gereksinim 3.7, 7.3
     * 
     * For any user, filtered tasks should only belong to that user.
     */
    it('Property: User isolation - filtered tasks should only belong to authenticated user', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          fc.array(
            fc.record({
              id: fc.integer({ min: 1, max: 10000 }),
              title: fc.string({ minLength: 1, maxLength: 100 }),
              priority: fc.constantFrom('high', 'medium', 'low'),
              assigneeId: fc.integer({ min: 1, max: 100 }),
              subtasks: fc.constant([]),
              notes: fc.constant([]),
              taskTags: fc.constant([]),
              _count: fc.constant({ attachments: 0, notes: 0 })
            }),
            { minLength: 0, maxLength: 20 }
          ),
          async (userId, allTasks) => {
            const userToken = createToken(userId);
            const userTasks = allTasks.filter(t => t.assigneeId === userId);

            prisma.task.findMany.mockImplementation(({ where }) => {
              if (where.assigneeId === userId) {
                return Promise.resolve(userTasks);
              }
              return Promise.resolve([]);
            });

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${userToken}`)
              .send({ criteria: [] });

            expect(response.status).toBe(200);
            
            // All returned tasks should belong to the authenticated user
            response.body.forEach(task => {
              expect(task.assigneeId).toBe(userId);
            });
          }
        ),
        { numRuns: 30 }
      );
    });

    /**
     * Property: Operator Consistency
     * 
     * For any operator, the filtering behavior should be consistent.
     */
    it('Property: Operator consistency - equals operator should match exact values', () => {
      fc.assert(
        fc.asyncProperty(
          fc.constantFrom('priority', 'status', 'category'),
          fc.string({ minLength: 1, maxLength: 20 }),
          async (field, value) => {
            const matchingTask = {
              id: 1,
              title: 'Test',
              [field]: value,
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({
                criteria: [
                  { field, operator: 'equals', value }
                ]
              });

            expect(response.status).toBe(200);
            
            // All returned tasks should have exact match
            response.body.forEach(task => {
              expect(task[field]).toBe(value);
            });
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Contains Operator Behavior
     * 
     * For contains operator, all results should contain the search value.
     */
    it('Property: Contains operator - results should contain search value', () => {
      fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 10 }),
          async (searchValue) => {
            const matchingTask = {
              id: 1,
              title: `Task with ${searchValue} in title`,
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({
                criteria: [
                  { field: 'title', operator: 'contains', value: searchValue }
                ]
              });

            expect(response.status).toBe(200);
            
            // All returned tasks should contain the search value
            response.body.forEach(task => {
              expect(task.title.toLowerCase()).toContain(searchValue.toLowerCase());
            });
          }
        ),
        { numRuns: 30 }
      );
    });

    /**
     * Property: In Operator Behavior
     * 
     * For in operator, all results should have field value in the provided array.
     */
    it('Property: In operator - results should have value in provided array', () => {
      fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.constantFrom('high', 'medium', 'low'),
            { minLength: 1, maxLength: 3 }
          ),
          async (values) => {
            const matchingTask = {
              id: 1,
              title: 'Test Task',
              priority: values[0],
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({
                criteria: [
                  { field: 'priority', operator: 'in', value: values }
                ]
              });

            expect(response.status).toBe(200);
            
            // All returned tasks should have priority in the values array
            response.body.forEach(task => {
              expect(values).toContain(task.priority);
            });
          }
        ),
        { numRuns: 30 }
      );
    });

    /**
     * Property: Greater Than Operator Behavior
     * 
     * For gt operator, all results should have field value greater than the threshold.
     */
    it('Property: GT operator - results should have value greater than threshold', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 0, max: 100 }),
          async (threshold) => {
            const matchingTask = {
              id: 1,
              title: 'Test Task',
              progress: threshold + 10,
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({
                criteria: [
                  { field: 'progress', operator: 'gt', value: threshold }
                ]
              });

            expect(response.status).toBe(200);
            
            // All returned tasks should have progress > threshold
            response.body.forEach(task => {
              expect(task.progress).toBeGreaterThan(threshold);
            });
          }
        ),
        { numRuns: 30 }
      );
    });

    /**
     * Property: Less Than Operator Behavior
     * 
     * For lt operator, all results should have field value less than the threshold.
     */
    it('Property: LT operator - results should have value less than threshold', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          async (threshold) => {
            const matchingTask = {
              id: 1,
              title: 'Test Task',
              progress: Math.max(0, threshold - 10),
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({
                criteria: [
                  { field: 'progress', operator: 'lt', value: threshold }
                ]
              });

            expect(response.status).toBe(200);
            
            // All returned tasks should have progress < threshold
            response.body.forEach(task => {
              expect(task.progress).toBeLessThan(threshold);
            });
          }
        ),
        { numRuns: 30 }
      );
    });

    /**
     * Property: Between Operator Behavior
     * 
     * For between operator, all results should have field value within the range.
     */
    it('Property: Between operator - results should have value within range', () => {
      fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 0, max: 50 }),
          fc.integer({ min: 51, max: 100 }),
          async (min, max) => {
            const midValue = Math.floor((min + max) / 2);
            const matchingTask = {
              id: 1,
              title: 'Test Task',
              progress: midValue,
              assigneeId: 1,
              subtasks: [],
              notes: [],
              taskTags: [],
              _count: { attachments: 0, notes: 0 }
            };

            prisma.task.findMany.mockResolvedValue([matchingTask]);

            const response = await request(app)
              .post('/api/tasks/filter')
              .set('Authorization', `Bearer ${token}`)
              .send({
                criteria: [
                  { field: 'progress', operator: 'between', value: { min, max } }
                ]
              });

            expect(response.status).toBe(200);
            
            // All returned tasks should have progress within range
            response.body.forEach(task => {
              expect(task.progress).toBeGreaterThanOrEqual(min);
              expect(task.progress).toBeLessThanOrEqual(max);
            });
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty criteria array', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria: [] })
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it('should handle very long criteria arrays', async () => {
      const criteria = Array.from({ length: 50 }, (_, i) => ({
        field: 'priority',
        operator: 'equals',
        value: 'high'
      }));

      prisma.task.findMany.mockResolvedValue([]);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({ criteria })
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it('should handle special characters in string values', async () => {
      const specialValue = '!@#$%^&*()_+-=[]{}|;:\'",.<>?/~`';
      const mockTasks = [
        {
          id: 1,
          title: specialValue,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'title', operator: 'equals', value: specialValue }
          ]
        })
        .expect(200);

      expect(response.body[0].title).toBe(specialValue);
    });

    it('should handle Unicode characters in string values', async () => {
      const unicodeValue = '测试 フィルター مرشح фильтр 🔍';
      const mockTasks = [
        {
          id: 1,
          title: unicodeValue,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'title', operator: 'contains', value: '测试' }
          ]
        })
        .expect(200);

      expect(response.body[0].title).toBe(unicodeValue);
    });

    it('should handle zero values in numeric comparisons', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task',
          progress: 0,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'progress', operator: 'equals', value: 0 }
          ]
        })
        .expect(200);

      expect(response.body[0].progress).toBe(0);
    });

    it('should handle negative values in numeric comparisons', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task',
          estimatedHours: -5,
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'estimatedHours', operator: 'lt', value: 0 }
          ]
        })
        .expect(200);

      expect(response.body[0].estimatedHours).toBeLessThan(0);
    });

    it('should handle empty string values', async () => {
      const mockTasks = [
        {
          id: 1,
          title: '',
          assigneeId: 1,
          subtasks: [],
          notes: [],
          taskTags: [],
          _count: { attachments: 0, notes: 0 }
        }
      ];

      prisma.task.findMany.mockResolvedValue(mockTasks);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'title', operator: 'equals', value: '' }
          ]
        })
        .expect(200);

      expect(response.body[0].title).toBe('');
    });

    it('should handle empty arrays in in operator', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      const response = await request(app)
        .post('/api/tasks/filter')
        .set('Authorization', `Bearer ${token}`)
        .send({
          criteria: [
            { field: 'priority', operator: 'in', value: [] }
          ]
        })
        .expect(200);

      expect(response.body).toEqual([]);
    });
  });
});
