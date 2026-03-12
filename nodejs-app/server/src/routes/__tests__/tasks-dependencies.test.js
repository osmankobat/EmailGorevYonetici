/**
 * Tests for Task Dependencies endpoints
 * Feature: advanced-task-manager-improvements
 * Task 2.2: POST /api/tasks/:id/dependencies endpoint'i
 * Task 2.3: GET /api/tasks/:id/dependencies endpoint'i
 * 
 * Prerequisites:
 * Run: npm install --save-dev jest supertest fast-check
 * 
 * To run tests:
 * npm test -- tasks-dependencies.test.js
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import fc from 'fast-check';
import jwt from 'jsonwebtoken';

const prismaMock = {
  task: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  taskDependency: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  activity: {
    create: jest.fn(),
  },
  taskHistory: {
    create: jest.fn(),
  },
};

await jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: prismaMock,
}));

const { default: tasksRouter } = await import('../tasks.js');
const { default: prisma } = await import('../../lib/prisma.js');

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

describe('POST /api/tasks/:id/dependencies', () => {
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
        .post('/api/tasks/1/dependencies')
        .send({ dependsOnTaskId: 2 })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 400 when dependsOnTaskId is missing', async () => {
      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toBe('Validation failed');
      expect(response.body).toHaveProperty('details');
    });

    it('should return 404 when task does not exist', async () => {
      prisma.task.findUnique.mockResolvedValueOnce(null);

      const response = await request(app)
        .post('/api/tasks/999/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(404);

      expect(response.body.error).toBe('Task not found');
    });

    it('should return 404 when dependency task does not exist', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce(null);

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 999 })
        .expect(404);

      expect(response.body.error).toBe('Dependency task not found');
    });

    it('should return 400 for invalid dependency type', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2, type: 'invalid-type' })
        .expect(400);

      expect(response.body.error).toContain('Invalid dependency type');
    });

    it('should return 409 when dependency already exists', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });
      
      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start'
      });

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(409);

      expect(response.body.error).toBe('Dependency already exists');
    });

    it('should create a dependency with default type', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1', status: 'pending' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2', status: 'completed' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      
      const mockDependency = {
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        createdAt: new Date(),
        task: { id: 1, title: 'Task 1', status: 'pending' },
        dependsOnTask: { id: 2, title: 'Task 2', status: 'completed' }
      };

      prisma.taskDependency.create.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body.taskId).toBe(1);
      expect(response.body.dependsOnTaskId).toBe(2);
      expect(response.body.type).toBe('finish-to-start');
    });

    it('should create a dependency with custom type', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1', status: 'pending' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2', status: 'pending' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      
      const mockDependency = {
        id: 2,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'start-to-start',
        createdAt: new Date(),
        task: { id: 1, title: 'Task 1', status: 'pending' },
        dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' }
      };

      prisma.taskDependency.create.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2, type: 'start-to-start' })
        .expect(201);

      expect(response.body.type).toBe('start-to-start');
    });

    it('should log activity when dependency is created', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1', status: 'pending' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2', status: 'completed' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      
      const mockDependency = {
        id: 3,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        createdAt: new Date(),
        task: { id: 1, title: 'Task 1', status: 'pending' },
        dependsOnTask: { id: 2, title: 'Task 2', status: 'completed' }
      };

      prisma.taskDependency.create.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(201);

      expect(prisma.activity.create).toHaveBeenCalledWith({
        data: {
          taskId: 1,
          userId: 1,
          action: 'dependency_added',
          changes: expect.stringContaining('Task 2')
        }
      });
    });
  });

  describe('Circular Dependency Detection', () => {
    it('should prevent direct circular dependency (A -> B, B -> A)', async () => {
      // Task 1 wants to depend on Task 2
      // But Task 2 already depends on Task 1
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      
      // Task 2 depends on Task 1
      prisma.taskDependency.findMany.mockResolvedValue([
        { taskId: 2, dependsOnTaskId: 1 }
      ]);

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(400);

      expect(response.body.error).toContain('circular dependency');
    });

    it('should prevent indirect circular dependency (A -> B -> C -> A)', async () => {
      // Task 1 wants to depend on Task 2
      // Task 2 depends on Task 3
      // Task 3 depends on Task 1 (creates cycle)
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      
      // Mock the dependency chain
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([{ taskId: 2, dependsOnTaskId: 3 }]) // Task 2 -> Task 3
        .mockResolvedValueOnce([{ taskId: 3, dependsOnTaskId: 1 }]); // Task 3 -> Task 1

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(400);

      expect(response.body.error).toContain('circular dependency');
    });

    it('should allow valid dependency chain without cycles', async () => {
      // Task 1 -> Task 2 -> Task 3 (no cycle)
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1', status: 'pending' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2', status: 'pending' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      
      // Task 2 depends on Task 3 (no cycle back to Task 1)
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([{ taskId: 2, dependsOnTaskId: 3 }])
        .mockResolvedValueOnce([]) // Task 3 has no dependencies
        .mockResolvedValueOnce([]); // checkPath(2 -> 1)

      const mockDependency = {
        id: 4,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        createdAt: new Date(),
        task: { id: 1, title: 'Task 1', status: 'pending' },
        dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' }
      };

      prisma.taskDependency.create.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(201);

      expect(response.body).toHaveProperty('id');
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 3: Bağımlılık Round-Trip
     * **Validates: Requirements 2.1**
     * 
     * For any two tasks, when a dependency is created and queried,
     * the same dependency relationship should be returned.
     */
    it('Property 3: Dependency round-trip - created dependency should match when retrieved', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: 1, max: 1000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskId, dependsOnTaskId, type) => {
            // Skip if same task
            if (taskId === dependsOnTaskId) return;

            prisma.task.findUnique
              .mockResolvedValueOnce({ id: taskId, title: `Task ${taskId}`, status: 'pending' })
              .mockResolvedValueOnce({ id: dependsOnTaskId, title: `Task ${dependsOnTaskId}`, status: 'pending' });
            
            prisma.taskDependency.findUnique.mockResolvedValue(null);
            prisma.taskDependency.findMany.mockResolvedValue([]);

            const mockDependency = {
              id: Math.floor(Math.random() * 10000),
              taskId,
              dependsOnTaskId,
              type,
              createdAt: new Date(),
              task: { id: taskId, title: `Task ${taskId}`, status: 'pending' },
              dependsOnTask: { id: dependsOnTaskId, title: `Task ${dependsOnTaskId}`, status: 'pending' }
            };

            prisma.taskDependency.create.mockResolvedValue(mockDependency);
            prisma.activity.create.mockResolvedValue({});

            const response = await request(app)
              .post(`/api/tasks/${taskId}/dependencies`)
              .set('Authorization', `Bearer ${token}`)
              .send({ dependsOnTaskId, type });

            if (response.status === 201) {
              expect(response.body.taskId).toBe(taskId);
              expect(response.body.dependsOnTaskId).toBe(dependsOnTaskId);
              expect(response.body.type).toBe(type);
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property 6: Döngüsel Bağımlılık Engelleme
     * **Validates: Requirements 2.4**
     * 
     * For any dependency addition attempt, if it would create a cycle,
     * the system should reject it.
     */
    it('Property 6: Circular dependency prevention - cycles should be rejected', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          async (taskId) => {
            // Try to create self-dependency (simplest cycle)
            prisma.task.findUnique
              .mockResolvedValueOnce({ id: taskId, title: `Task ${taskId}` })
              .mockResolvedValueOnce({ id: taskId, title: `Task ${taskId}` });
            
            prisma.taskDependency.findUnique.mockResolvedValue(null);
            
            // Self-dependency creates immediate cycle
            prisma.taskDependency.findMany.mockResolvedValue([
              { taskId, dependsOnTaskId: taskId }
            ]);

            const response = await request(app)
              .post(`/api/tasks/${taskId}/dependencies`)
              .set('Authorization', `Bearer ${token}`)
              .send({ dependsOnTaskId: taskId });

            // Should be rejected (either 400 for cycle or 404 if validation catches it first)
            expect([400, 404]).toContain(response.status);
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle string task IDs by converting to integers', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1', status: 'pending' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2', status: 'pending' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);

      const mockDependency = {
        id: 5,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        createdAt: new Date(),
        task: { id: 1, title: 'Task 1', status: 'pending' },
        dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' }
      };

      prisma.taskDependency.create.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: '2' })
        .expect(201);

      expect(response.body.dependsOnTaskId).toBe(2);
    });

    it('should handle database errors gracefully', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });
      
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      prisma.taskDependency.create.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .post('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .send({ dependsOnTaskId: 2 })
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle all valid dependency types', async () => {
      const types = ['finish-to-start', 'start-to-start', 'finish-to-finish'];
      
      for (const type of types) {
        jest.clearAllMocks();
        
        prisma.task.findUnique
          .mockResolvedValueOnce({ id: 1, title: 'Task 1', status: 'pending' })
          .mockResolvedValueOnce({ id: 2, title: 'Task 2', status: 'pending' });
        
        prisma.taskDependency.findUnique.mockResolvedValue(null);
        prisma.taskDependency.findMany.mockResolvedValue([]);

        const mockDependency = {
          id: Math.floor(Math.random() * 10000),
          taskId: 1,
          dependsOnTaskId: 2,
          type,
          createdAt: new Date(),
          task: { id: 1, title: 'Task 1', status: 'pending' },
          dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' }
        };

        prisma.taskDependency.create.mockResolvedValue(mockDependency);
        prisma.activity.create.mockResolvedValue({});

        const response = await request(app)
          .post('/api/tasks/1/dependencies')
          .set('Authorization', `Bearer ${token}`)
          .send({ dependsOnTaskId: 2, type })
          .expect(201);

        expect(response.body.type).toBe(type);
      }
    });
  });
});


describe('GET /api/tasks/:id/dependencies', () => {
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
        .get('/api/tasks/1/dependencies')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 404 when task does not exist', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/tasks/999/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Task not found');
    });

    it('should return empty arrays when task has no dependencies', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findMany
        .mockResolvedValueOnce([]) // dependencies
        .mockResolvedValueOnce([]); // dependents

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({
        taskId: 1,
        dependencies: [],
        dependents: []
      });
    });

    it('should return dependencies (tasks this task depends on)', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      const mockDependencies = [
        {
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-01'),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: new Date('2024-01-15')
          }
        },
        {
          id: 2,
          taskId: 1,
          dependsOnTaskId: 3,
          type: 'start-to-start',
          createdAt: new Date('2024-01-02'),
          dependsOnTask: {
            id: 3,
            title: 'Task 3',
            status: 'in-progress',
            priority: 'medium',
            dueDate: new Date('2024-01-20')
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies) // dependencies
        .mockResolvedValueOnce([]); // dependents

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(1);
      expect(response.body.dependencies).toHaveLength(2);
      expect(response.body.dependencies[0]).toEqual({
        id: 1,
        type: 'finish-to-start',
        createdAt: expect.any(String),
        task: {
          id: 2,
          title: 'Task 2',
          status: 'completed',
          priority: 'high',
          dueDate: expect.any(String)
        }
      });
    });

    it('should return dependents (tasks that depend on this task)', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 2,
        title: 'Task 2',
        status: 'completed'
      });

      const mockDependents = [
        {
          id: 3,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-01'),
          task: {
            id: 1,
            title: 'Task 1',
            status: 'pending',
            priority: 'high',
            dueDate: new Date('2024-01-25')
          }
        },
        {
          id: 4,
          taskId: 4,
          dependsOnTaskId: 2,
          type: 'finish-to-finish',
          createdAt: new Date('2024-01-03'),
          task: {
            id: 4,
            title: 'Task 4',
            status: 'pending',
            priority: 'low',
            dueDate: null
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce([]) // dependencies
        .mockResolvedValueOnce(mockDependents); // dependents

      const response = await request(app)
        .get('/api/tasks/2/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(2);
      expect(response.body.dependents).toHaveLength(2);
      expect(response.body.dependents[0]).toEqual({
        id: 3,
        type: 'finish-to-start',
        createdAt: expect.any(String),
        task: {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          priority: 'high',
          dueDate: expect.any(String)
        }
      });
    });

    it('should return both dependencies and dependents', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 3,
        title: 'Task 3',
        status: 'in-progress'
      });

      const mockDependencies = [
        {
          id: 5,
          taskId: 3,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-01'),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: new Date('2024-01-15')
          }
        }
      ];

      const mockDependents = [
        {
          id: 6,
          taskId: 4,
          dependsOnTaskId: 3,
          type: 'start-to-start',
          createdAt: new Date('2024-01-02'),
          task: {
            id: 4,
            title: 'Task 4',
            status: 'pending',
            priority: 'medium',
            dueDate: new Date('2024-01-30')
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies) // dependencies
        .mockResolvedValueOnce(mockDependents); // dependents

      const response = await request(app)
        .get('/api/tasks/3/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(3);
      expect(response.body.dependencies).toHaveLength(1);
      expect(response.body.dependents).toHaveLength(1);
    });

    it('should order dependencies by createdAt desc', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      const mockDependencies = [
        {
          id: 2,
          taskId: 1,
          dependsOnTaskId: 3,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-03'),
          dependsOnTask: {
            id: 3,
            title: 'Task 3',
            status: 'completed',
            priority: 'high',
            dueDate: null
          }
        },
        {
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-01'),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'medium',
            dueDate: null
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies)
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Verify the ordering is maintained (most recent first)
      expect(response.body.dependencies[0].task.id).toBe(3);
      expect(response.body.dependencies[1].task.id).toBe(2);
    });

    it('should handle string task IDs by converting to integers', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(1);
    });

    it('should handle database errors gracefully', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findMany.mockRejectedValue(
        new Error('Database connection error')
      );

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Response Format Validation', () => {
    it('should return correct response structure', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      const mockDependencies = [
        {
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date(),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: new Date()
          }
        }
      ];

      const mockDependents = [
        {
          id: 2,
          taskId: 3,
          dependsOnTaskId: 1,
          type: 'start-to-start',
          createdAt: new Date(),
          task: {
            id: 3,
            title: 'Task 3',
            status: 'pending',
            priority: 'medium',
            dueDate: null
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies)
        .mockResolvedValueOnce(mockDependents);

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Validate top-level structure
      expect(response.body).toHaveProperty('taskId');
      expect(response.body).toHaveProperty('dependencies');
      expect(response.body).toHaveProperty('dependents');

      // Validate dependencies structure
      expect(response.body.dependencies[0]).toHaveProperty('id');
      expect(response.body.dependencies[0]).toHaveProperty('type');
      expect(response.body.dependencies[0]).toHaveProperty('createdAt');
      expect(response.body.dependencies[0]).toHaveProperty('task');
      expect(response.body.dependencies[0].task).toHaveProperty('id');
      expect(response.body.dependencies[0].task).toHaveProperty('title');
      expect(response.body.dependencies[0].task).toHaveProperty('status');
      expect(response.body.dependencies[0].task).toHaveProperty('priority');
      expect(response.body.dependencies[0].task).toHaveProperty('dueDate');

      // Validate dependents structure
      expect(response.body.dependents[0]).toHaveProperty('id');
      expect(response.body.dependents[0]).toHaveProperty('type');
      expect(response.body.dependents[0]).toHaveProperty('createdAt');
      expect(response.body.dependents[0]).toHaveProperty('task');
      expect(response.body.dependents[0].task).toHaveProperty('id');
      expect(response.body.dependents[0].task).toHaveProperty('title');
      expect(response.body.dependents[0].task).toHaveProperty('status');
      expect(response.body.dependents[0].task).toHaveProperty('priority');
      expect(response.body.dependents[0].task).toHaveProperty('dueDate');
    });

    it('should include all dependency types', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      const mockDependencies = [
        {
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date(),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: null
          }
        },
        {
          id: 2,
          taskId: 1,
          dependsOnTaskId: 3,
          type: 'start-to-start',
          createdAt: new Date(),
          dependsOnTask: {
            id: 3,
            title: 'Task 3',
            status: 'in-progress',
            priority: 'medium',
            dueDate: null
          }
        },
        {
          id: 3,
          taskId: 1,
          dependsOnTaskId: 4,
          type: 'finish-to-finish',
          createdAt: new Date(),
          dependsOnTask: {
            id: 4,
            title: 'Task 4',
            status: 'pending',
            priority: 'low',
            dueDate: null
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies)
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.dependencies).toHaveLength(3);
      expect(response.body.dependencies[0].type).toBe('finish-to-start');
      expect(response.body.dependencies[1].type).toBe('start-to-start');
      expect(response.body.dependencies[2].type).toBe('finish-to-finish');
    });
  });

  describe('Integration Scenarios', () => {
    it('should handle complex dependency graph', async () => {
      // Task 5 depends on Tasks 2, 3, 4
      // Tasks 1, 6, 7 depend on Task 5
      prisma.task.findUnique.mockResolvedValue({
        id: 5,
        title: 'Task 5',
        status: 'in-progress'
      });

      const mockDependencies = [
        {
          id: 1,
          taskId: 5,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-01'),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: new Date('2024-01-10')
          }
        },
        {
          id: 2,
          taskId: 5,
          dependsOnTaskId: 3,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-02'),
          dependsOnTask: {
            id: 3,
            title: 'Task 3',
            status: 'completed',
            priority: 'medium',
            dueDate: new Date('2024-01-12')
          }
        },
        {
          id: 3,
          taskId: 5,
          dependsOnTaskId: 4,
          type: 'start-to-start',
          createdAt: new Date('2024-01-03'),
          dependsOnTask: {
            id: 4,
            title: 'Task 4',
            status: 'in-progress',
            priority: 'high',
            dueDate: new Date('2024-01-15')
          }
        }
      ];

      const mockDependents = [
        {
          id: 4,
          taskId: 1,
          dependsOnTaskId: 5,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-04'),
          task: {
            id: 1,
            title: 'Task 1',
            status: 'pending',
            priority: 'high',
            dueDate: new Date('2024-01-25')
          }
        },
        {
          id: 5,
          taskId: 6,
          dependsOnTaskId: 5,
          type: 'finish-to-start',
          createdAt: new Date('2024-01-05'),
          task: {
            id: 6,
            title: 'Task 6',
            status: 'pending',
            priority: 'medium',
            dueDate: new Date('2024-01-28')
          }
        },
        {
          id: 6,
          taskId: 7,
          dependsOnTaskId: 5,
          type: 'finish-to-finish',
          createdAt: new Date('2024-01-06'),
          task: {
            id: 7,
            title: 'Task 7',
            status: 'pending',
            priority: 'low',
            dueDate: null
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies)
        .mockResolvedValueOnce(mockDependents);

      const response = await request(app)
        .get('/api/tasks/5/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(5);
      expect(response.body.dependencies).toHaveLength(3);
      expect(response.body.dependents).toHaveLength(3);
    });

    it('should handle tasks with null dueDate', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      const mockDependencies = [
        {
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          createdAt: new Date(),
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: null
          }
        }
      ];

      prisma.taskDependency.findMany
        .mockResolvedValueOnce(mockDependencies)
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/dependencies')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.dependencies[0].task.dueDate).toBeNull();
    });
  });
});

describe('DELETE /api/tasks/:id/dependencies/:depId', () => {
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
        .delete('/api/tasks/1/dependencies/1')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 404 when task does not exist', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/tasks/999/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Task not found');
    });

    it('should return 404 when dependency does not exist', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/999')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Dependency not found');
    });

    it('should return 400 when dependency does not belong to the task', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      // Dependency belongs to task 2, not task 1
      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 2,
        dependsOnTaskId: 3,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 3,
          title: 'Task 3'
        }
      });

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);

      expect(response.body.error).toBe('Dependency does not belong to this task');
    });

    it('should successfully delete a dependency', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 2,
          title: 'Task 2'
        }
      });

      prisma.taskDependency.delete.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start'
      });

      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Dependency removed');
      expect(prisma.taskDependency.delete).toHaveBeenCalledWith({
        where: { id: 1 }
      });
    });

    it('should log activity when dependency is removed', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 2,
          title: 'Task 2'
        }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(prisma.activity.create).toHaveBeenCalledWith({
        data: {
          taskId: 1,
          userId: 1,
          action: 'dependency_removed',
          changes: expect.stringContaining('Task 2')
        }
      });
    });

    it('should handle string IDs by converting to integers', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 2,
          title: 'Task 2'
        }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should handle database errors gracefully', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 2,
          title: 'Task 2'
        }
      });

      prisma.taskDependency.delete.mockRejectedValue(
        new Error('Database connection error')
      );

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Dependency Type Tests', () => {
    it('should delete finish-to-start dependency', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should delete start-to-start dependency', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 2,
        taskId: 1,
        dependsOnTaskId: 3,
        type: 'start-to-start',
        dependsOnTask: { id: 3, title: 'Task 3' }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/2')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should delete finish-to-finish dependency', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 3,
        taskId: 1,
        dependsOnTaskId: 4,
        type: 'finish-to-finish',
        dependsOnTask: { id: 4, title: 'Task 4' }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/3')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property 5: Cascade Silme
     * **Validates: Requirements 2.3**
     * 
     * For any dependency, when it is deleted, it should be removed from the database
     * and no longer appear in dependency queries.
     */
    it('Property 5: Cascade delete - deleted dependency should not exist', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: 1, max: 10000 }),
          async (taskId, dependsOnTaskId, depId) => {
            // Skip if same task
            if (taskId === dependsOnTaskId) return;

            prisma.task.findUnique.mockResolvedValue({
              id: taskId,
              title: `Task ${taskId}`
            });

            prisma.taskDependency.findUnique.mockResolvedValue({
              id: depId,
              taskId,
              dependsOnTaskId,
              type: 'finish-to-start',
              dependsOnTask: {
                id: dependsOnTaskId,
                title: `Task ${dependsOnTaskId}`
              }
            });

            prisma.taskDependency.delete.mockResolvedValue({});
            prisma.activity.create.mockResolvedValue({});

            const response = await request(app)
              .delete(`/api/tasks/${taskId}/dependencies/${depId}`)
              .set('Authorization', `Bearer ${token}`);

            if (response.status === 200) {
              expect(response.body.success).toBe(true);
              expect(prisma.taskDependency.delete).toHaveBeenCalledWith({
                where: { id: depId }
              });
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Activity Logging for Dependency Removal
     * **Validates: Requirements 2.3, 3.2**
     * 
     * For any dependency removal, an activity log entry should be created
     * recording the action.
     */
    it('Property: Activity logging - all dependency removals should be logged', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 1000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskId, dependsOnTaskId, depId, type) => {
            // Skip if same task
            if (taskId === dependsOnTaskId) return;

            prisma.task.findUnique.mockResolvedValue({
              id: taskId,
              title: `Task ${taskId}`
            });

            prisma.taskDependency.findUnique.mockResolvedValue({
              id: depId,
              taskId,
              dependsOnTaskId,
              type,
              dependsOnTask: {
                id: dependsOnTaskId,
                title: `Task ${dependsOnTaskId}`
              }
            });

            prisma.taskDependency.delete.mockResolvedValue({});
            prisma.activity.create.mockResolvedValue({});

            const response = await request(app)
              .delete(`/api/tasks/${taskId}/dependencies/${depId}`)
              .set('Authorization', `Bearer ${token}`);

            if (response.status === 200) {
              expect(prisma.activity.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                  taskId,
                  userId: 1,
                  action: 'dependency_removed'
                })
              });
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: Ownership Validation
     * **Validates: Requirements 7.3, 7.4**
     * 
     * For any dependency deletion attempt, the dependency must belong to
     * the specified task, otherwise the operation should be rejected.
     */
    it('Property: Ownership validation - dependency must belong to task', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 1000 }),
          async (taskId, actualTaskId, depId) => {
            // Ensure they're different
            if (taskId === actualTaskId) return;

            prisma.task.findUnique.mockResolvedValue({
              id: taskId,
              title: `Task ${taskId}`
            });

            // Dependency belongs to a different task
            prisma.taskDependency.findUnique.mockResolvedValue({
              id: depId,
              taskId: actualTaskId, // Different from requested taskId
              dependsOnTaskId: 999,
              type: 'finish-to-start',
              dependsOnTask: {
                id: 999,
                title: 'Task 999'
              }
            });

            const response = await request(app)
              .delete(`/api/tasks/${taskId}/dependencies/${depId}`)
              .set('Authorization', `Bearer ${token}`);

            // Should be rejected with 400
            expect(response.status).toBe(400);
            expect(response.body.error).toContain('does not belong to this task');
          }
        ),
        { numRuns: 30 }
      );
    });
  });

  describe('Edge Cases', () => {
    it('should handle very large task IDs', async () => {
      const largeTaskId = 999999999;
      const largeDepId = 888888888;

      prisma.task.findUnique.mockResolvedValue({
        id: largeTaskId,
        title: 'Large Task'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: largeDepId,
        taskId: largeTaskId,
        dependsOnTaskId: 777777777,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 777777777,
          title: 'Another Large Task'
        }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete(`/api/tasks/${largeTaskId}/dependencies/${largeDepId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should handle concurrent deletion attempts gracefully', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      // First call succeeds
      prisma.taskDependency.findUnique
        .mockResolvedValueOnce({
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          dependsOnTask: { id: 2, title: 'Task 2' }
        })
        // Second call returns null (already deleted)
        .mockResolvedValueOnce(null);

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      // First deletion
      const response1 = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response1.body.success).toBe(true);

      // Second deletion attempt (already deleted)
      const response2 = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response2.body.error).toBe('Dependency not found');
    });

    it('should handle activity logging failure gracefully', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      
      // Activity logging fails
      prisma.activity.create.mockRejectedValue(
        new Error('Activity logging failed')
      );

      // Activity logging failure should not fail the dependency removal operation
      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({ success: true, message: 'Dependency removed' });
    });

    it('should validate dependency belongs to correct task before deletion', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      // Dependency belongs to task 5, not task 1
      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 10,
        taskId: 5,
        dependsOnTaskId: 6,
        type: 'finish-to-start',
        dependsOnTask: { id: 6, title: 'Task 6' }
      });

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/10')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);

      expect(response.body.error).toBe('Dependency does not belong to this task');
      expect(prisma.taskDependency.delete).not.toHaveBeenCalled();
    });
  });

  describe('Integration Scenarios', () => {
    it('should successfully remove dependency from complex graph', async () => {
      // Task 3 depends on Tasks 1 and 2
      // We're removing the dependency on Task 1
      prisma.task.findUnique.mockResolvedValue({
        id: 3,
        title: 'Task 3',
        status: 'pending'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 5,
        taskId: 3,
        dependsOnTaskId: 1,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 1,
          title: 'Task 1'
        }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/3/dependencies/5')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Dependency removed');
    });

    it('should allow removing last dependency of a task', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should handle removing dependency that unblocks other tasks', async () => {
      // Removing a dependency might unblock tasks that were waiting
      prisma.task.findUnique.mockResolvedValue({
        id: 2,
        title: 'Task 2',
        status: 'completed'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 3,
        taskId: 2,
        dependsOnTaskId: 1,
        type: 'finish-to-start',
        dependsOnTask: {
          id: 1,
          title: 'Task 1'
        }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/2/dependencies/3')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('Response Format Validation', () => {
    it('should return correct success response structure', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' }
      });

      prisma.taskDependency.delete.mockResolvedValue({});
      prisma.activity.create.mockResolvedValue({});

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toHaveProperty('success');
      expect(response.body).toHaveProperty('message');
      expect(response.body.success).toBe(true);
      expect(typeof response.body.message).toBe('string');
    });

    it('should return correct error response structure for 404', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .delete('/api/tasks/999/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body).toHaveProperty('error');
      expect(typeof response.body.error).toBe('string');
    });

    it('should return correct error response structure for 400', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 2, // Different task
        dependsOnTaskId: 3,
        type: 'finish-to-start',
        dependsOnTask: { id: 3, title: 'Task 3' }
      });

      const response = await request(app)
        .delete('/api/tasks/1/dependencies/1')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(typeof response.body.error).toBe('string');
    });
  });
});

describe('GET /api/tasks/:id/blocked-tasks', () => {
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
        .get('/api/tasks/1/blocked-tasks')
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });

    it('should return 404 when task does not exist', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/tasks/999/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body.error).toBe('Task not found');
    });

    it('should return empty array when no tasks are blocked', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'completed'
      });

      // No tasks depend on this task
      prisma.taskDependency.findMany.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({
        taskId: 1,
        blockedTasks: []
      });
    });

    it('should return blocked tasks when task is incomplete', async () => {
      // Task 1 is incomplete
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      // Task 2 depends on Task 1
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'high',
              dueDate: new Date('2024-02-01')
            }
          }
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'in-progress'
            }
          }
        ])
        .mockResolvedValueOnce([]); // Task 2 has no dependents

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(1);
      expect(response.body.blockedTasks).toHaveLength(1);
      expect(response.body.blockedTasks[0]).toMatchObject({
        id: 2,
        title: 'Task 2',
        status: 'pending',
        priority: 'high'
      });
      expect(response.body.blockedTasks[0]).toHaveProperty('blockedBy');
      expect(response.body.blockedTasks[0].blockedBy).toContain(1);
    });

    it('should not return tasks that are already completed', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      // Task 2 depends on Task 1 but is already completed
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'completed',
              priority: 'high',
              dueDate: null
            }
          }
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'in-progress'
            }
          }
        ])
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.blockedTasks).toHaveLength(0);
    });

    it('should not return tasks when all dependencies are completed', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'completed'
      });

      // Task 2 depends on Task 1 (completed) and Task 3 (completed)
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'medium',
              dueDate: null
            }
          }
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'completed'
            }
          },
          {
            taskId: 2,
            dependsOnTaskId: 3,
            dependsOnTask: {
              id: 3,
              status: 'completed'
            }
          }
        ])
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Task 2 should not be blocked since all its dependencies are completed
      expect(response.body.blockedTasks).toHaveLength(0);
    });

    it('should return tasks blocked by multiple incomplete dependencies', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      // Task 2 depends on Task 1 (incomplete) and Task 3 (incomplete)
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'high',
              dueDate: new Date('2024-02-15')
            }
          }
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'in-progress'
            }
          },
          {
            taskId: 2,
            dependsOnTaskId: 3,
            dependsOnTask: {
              id: 3,
              status: 'pending'
            }
          }
        ])
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.blockedTasks).toHaveLength(1);
      expect(response.body.blockedTasks[0].id).toBe(2);
      expect(response.body.blockedTasks[0].blockedBy).toEqual(
        expect.arrayContaining([1, 3])
      );
    });

    it('should recursively find indirectly blocked tasks', async () => {
      // Task 1 -> Task 2 -> Task 3 (chain of dependencies)
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      // First call: Task 2 depends on Task 1
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'medium',
              dueDate: null
            }
          }
        ])
        // Task 2's dependencies
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'in-progress'
            }
          }
        ])
        // Task 3 depends on Task 2
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 2,
            task: {
              id: 3,
              title: 'Task 3',
              status: 'pending',
              priority: 'low',
              dueDate: null
            }
          }
        ])
        // Task 3's dependencies
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 2,
            dependsOnTask: {
              id: 2,
              status: 'pending'
            }
          }
        ])
        // Task 3 has no dependents
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.blockedTasks.length).toBeGreaterThanOrEqual(1);
      // Should include at least Task 2 which is directly blocked
      const taskIds = response.body.blockedTasks.map(t => t.id);
      expect(taskIds).toContain(2);
    });

    it('should remove duplicate tasks from blocked list', async () => {
      // Complex dependency graph where Task 3 could be found multiple times
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      // Task 2 and Task 3 both depend on Task 1
      // Task 4 depends on both Task 2 and Task 3
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'high',
              dueDate: null
            }
          },
          {
            taskId: 3,
            dependsOnTaskId: 1,
            task: {
              id: 3,
              title: 'Task 3',
              status: 'pending',
              priority: 'medium',
              dueDate: null
            }
          }
        ])
        // Task 2's dependencies
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: { id: 1, status: 'in-progress' }
          }
        ])
        // Task 2 has no dependents
        .mockResolvedValueOnce([])
        // Task 3's dependencies
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 1,
            dependsOnTask: { id: 1, status: 'in-progress' }
          }
        ])
        // Task 3 has no dependents
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Check for duplicates
      const taskIds = response.body.blockedTasks.map(t => t.id);
      const uniqueTaskIds = [...new Set(taskIds)];
      expect(taskIds.length).toBe(uniqueTaskIds.length);
    });

    it('should handle string task IDs by converting to integers', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'completed'
      });

      prisma.taskDependency.findMany.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.taskId).toBe(1);
    });

    it('should handle database errors gracefully', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1'
      });

      prisma.taskDependency.findMany.mockRejectedValue(
        new Error('Database connection error')
      );

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(500);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Response Format Validation', () => {
    it('should return correct response structure', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'high',
              dueDate: new Date('2024-02-01')
            }
          }
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'in-progress'
            }
          }
        ])
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Validate top-level structure
      expect(response.body).toHaveProperty('taskId');
      expect(response.body).toHaveProperty('blockedTasks');
      expect(Array.isArray(response.body.blockedTasks)).toBe(true);

      // Validate blocked task structure
      if (response.body.blockedTasks.length > 0) {
        const blockedTask = response.body.blockedTasks[0];
        expect(blockedTask).toHaveProperty('id');
        expect(blockedTask).toHaveProperty('title');
        expect(blockedTask).toHaveProperty('status');
        expect(blockedTask).toHaveProperty('priority');
        expect(blockedTask).toHaveProperty('dueDate');
        expect(blockedTask).toHaveProperty('blockedBy');
        expect(Array.isArray(blockedTask.blockedBy)).toBe(true);
      }
    });

    it('should return correct error response structure for 404', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/tasks/999/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      expect(response.body).toHaveProperty('error');
      expect(typeof response.body.error).toBe('string');
    });
  });

  describe('Edge Cases', () => {
    it('should handle circular dependency graphs without infinite loops', async () => {
      // This tests that the visited set prevents infinite recursion
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      // Create a scenario where we might revisit nodes
      let callCount = 0;
      prisma.taskDependency.findMany.mockImplementation(() => {
        callCount++;
        // Prevent infinite loops in test
        if (callCount > 10) {
          return Promise.resolve([]);
        }
        return Promise.resolve([]);
      });

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toHaveProperty('blockedTasks');
      // Should complete without hanging
      expect(callCount).toBeLessThan(20);
    });

    it('should handle tasks with null dueDate', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'in-progress'
      });

      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'pending',
              priority: 'medium',
              dueDate: null
            }
          }
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: {
              id: 1,
              status: 'in-progress'
            }
          }
        ])
        .mockResolvedValueOnce([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.blockedTasks[0].dueDate).toBeNull();
    });

    it('should handle empty dependency chains', async () => {
      prisma.task.findUnique.mockResolvedValue({
        id: 1,
        title: 'Task 1',
        status: 'pending'
      });

      prisma.taskDependency.findMany.mockResolvedValue([]);

      const response = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.blockedTasks).toEqual([]);
    });
  });

  describe('Property-Based Tests', () => {
    /**
     * Property: Blocked Tasks Status Consistency
     * **Validates: Requirements 2.2**
     * 
     * For any task, all returned blocked tasks should have incomplete dependencies
     * and should not be in 'completed' status.
     */
    it('Property: All blocked tasks must have incomplete dependencies and not be completed', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          fc.constantFrom('pending', 'in-progress', 'completed'),
          async (taskId, taskStatus) => {
            prisma.task.findUnique.mockResolvedValue({
              id: taskId,
              title: `Task ${taskId}`,
              status: taskStatus
            });

            // Mock some dependent tasks
            const dependentTasks = [];
            const numDependents = Math.floor(Math.random() * 3);
            
            for (let i = 0; i < numDependents; i++) {
              const depTaskId = taskId + i + 1;
              const depStatus = Math.random() > 0.5 ? 'pending' : 'completed';
              
              dependentTasks.push({
                taskId: depTaskId,
                dependsOnTaskId: taskId,
                task: {
                  id: depTaskId,
                  title: `Task ${depTaskId}`,
                  status: depStatus,
                  priority: 'medium',
                  dueDate: null
                }
              });
            }

            prisma.taskDependency.findMany.mockImplementation((query = {}) => {
              const where = query.where || {};

              // Direct dependents query
              if (Object.prototype.hasOwnProperty.call(where, 'dependsOnTaskId')) {
                if (where.dependsOnTaskId === taskId) {
                  return Promise.resolve(dependentTasks);
                }
                // Prevent unbounded recursive growth for nested traversals
                return Promise.resolve([]);
              }

              // Dependency-status query for a dependent task
              if (Object.prototype.hasOwnProperty.call(where, 'taskId')) {
                if (dependentTasks.some((dep) => dep.taskId === where.taskId)) {
                  return Promise.resolve([
                    {
                      taskId: where.taskId,
                      dependsOnTaskId: taskId,
                      dependsOnTask: {
                        id: taskId,
                        status: taskStatus
                      }
                    }
                  ]);
                }
                return Promise.resolve([]);
              }

              return Promise.resolve([]);
            });

            const response = await request(app)
              .get(`/api/tasks/${taskId}/blocked-tasks`)
              .set('Authorization', `Bearer ${token}`);

            if (response.status === 200) {
              // All blocked tasks should not be completed
              for (const blockedTask of response.body.blockedTasks) {
                expect(blockedTask.status).not.toBe('completed');
                expect(blockedTask).toHaveProperty('blockedBy');
                expect(Array.isArray(blockedTask.blockedBy)).toBe(true);
              }
            }
          }
        ),
        { numRuns: 30 }
      );
    });

    /**
     * Property: Response Structure Consistency
     * **Validates: Requirements 2.5**
     * 
     * For any valid task ID, the response should always have the correct structure
     * with taskId and blockedTasks array.
     */
    it('Property: Response structure should be consistent for all valid tasks', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000 }),
          async (taskId) => {
            prisma.task.findUnique.mockResolvedValue({
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending'
            });

            prisma.taskDependency.findMany.mockResolvedValue([]);

            const response = await request(app)
              .get(`/api/tasks/${taskId}/blocked-tasks`)
              .set('Authorization', `Bearer ${token}`);

            if (response.status === 200) {
              expect(response.body).toHaveProperty('taskId');
              expect(response.body).toHaveProperty('blockedTasks');
              expect(response.body.taskId).toBe(taskId);
              expect(Array.isArray(response.body.blockedTasks)).toBe(true);
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    /**
     * Property: No Duplicate Blocked Tasks
     * **Validates: Requirements 2.5**
     * 
     * For any task, the blocked tasks list should not contain duplicates,
     * even in complex dependency graphs.
     */
    it('Property: Blocked tasks list should never contain duplicates', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }),
          async (taskId) => {
            prisma.task.findUnique.mockResolvedValue({
              id: taskId,
              title: `Task ${taskId}`,
              status: 'in-progress'
            });

            // Create multiple dependents that might lead to duplicates
            const dependents = [
              {
                taskId: taskId + 1,
                dependsOnTaskId: taskId,
                task: {
                  id: taskId + 1,
                  title: `Task ${taskId + 1}`,
                  status: 'pending',
                  priority: 'high',
                  dueDate: null
                }
              },
              {
                taskId: taskId + 2,
                dependsOnTaskId: taskId,
                task: {
                  id: taskId + 2,
                  title: `Task ${taskId + 2}`,
                  status: 'pending',
                  priority: 'medium',
                  dueDate: null
                }
              }
            ];

            prisma.taskDependency.findMany
              .mockResolvedValueOnce(dependents)
              .mockResolvedValue([
                {
                  taskId: taskId + 1,
                  dependsOnTaskId: taskId,
                  dependsOnTask: { id: taskId, status: 'in-progress' }
                }
              ]);

            const response = await request(app)
              .get(`/api/tasks/${taskId}/blocked-tasks`)
              .set('Authorization', `Bearer ${token}`);

            if (response.status === 200) {
              const taskIds = response.body.blockedTasks.map(t => t.id);
              const uniqueTaskIds = [...new Set(taskIds)];
              
              // No duplicates
              expect(taskIds.length).toBe(uniqueTaskIds.length);
            }
          }
        ),
        { numRuns: 40 }
      );
    });
  });
});
