/**
 * Comprehensive integration tests for task CRUD routes (/api/tasks)
 *
 * Covers: list, get, create, update, delete, notes, subtasks, toggle,
 *         bulk operations, advanced filter, dependencies, blocked tasks,
 *         critical path, comments (with pagination).
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';

// ---------------------------------------------------------------------------
// Mocks -- must be declared before the modules that depend on them are imported
// ---------------------------------------------------------------------------

// Shared mock authenticate implementation (default: passes through as authenticated)
const mockAuthenticate = jest.fn((req, res, next) => {
  req.user = { id: 1, email: 'test@test.com', username: 'testuser', role: 'user' };
  next();
});

// Auth middleware
jest.unstable_mockModule('../../middleware/auth.js', () => ({
  __esModule: true,
  authenticate: mockAuthenticate,
}));

// Prisma
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    subTask: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    taskNote: {
      create: jest.fn(),
    },
    comment: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  },
}));

// TaskService
jest.unstable_mockModule('../../services/TaskService.js', () => ({
  __esModule: true,
  buildFilterWhere: jest.fn(),
  createTask: jest.fn(),
  updateTask: jest.fn(),
  addComment: jest.fn(),
}));

// DependencyService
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

// ---------------------------------------------------------------------------
// Dynamic imports (after mocks are registered)
// ---------------------------------------------------------------------------
const { default: prisma } = await import('../../lib/prisma.js');
const { buildFilterWhere, createTask, updateTask, addComment } = await import('../../services/TaskService.js');
const { default: DependencyService } = await import('../../services/DependencyService.js');
const { default: tasksRouter } = await import('../tasks.js');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal Express app that mounts the tasks router. */
function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/tasks', tasksRouter);
  return app;
}

/** Minimal task object returned by prisma. */
function mockTask(overrides = {}) {
  return {
    id: 1,
    title: 'Test Task',
    description: 'A test task description',
    status: 'pending',
    priority: 'medium',
    category: 'general',
    progress: 0,
    startDate: null,
    dueDate: null,
    completedAt: null,
    estimatedHours: null,
    assigneeId: null,
    projectId: null,
    createdAt: new Date('2024-01-15'),
    updatedAt: new Date('2024-01-15'),
    subtasks: [],
    notes: [],
    taskTags: [],
    _count: { attachments: 0, notes: 0 },
    ...overrides,
  };
}

/** Minimal user object. */
function mockUser(overrides = {}) {
  return {
    id: 1,
    email: 'test@test.com',
    username: 'testuser',
    fullName: 'Test User',
    role: 'user',
    ...overrides,
  };
}

/** Helper to simulate unauthenticated request for the next call only. */
function simulateUnauthenticated() {
  mockAuthenticate.mockImplementationOnce((req, res, _next) => {
    res.status(401).json({ error: 'Token gerekli' });
  });
}

// ---------------------------------------------------------------------------
// Test suites
// ---------------------------------------------------------------------------

describe('Task CRUD Routes (/api/tasks)', () => {
  let app;

  beforeEach(() => {
    app = createApp();
    jest.clearAllMocks();
    // Reset authenticate to default (pass through)
    mockAuthenticate.mockImplementation((req, res, next) => {
      req.user = { id: 1, email: 'test@test.com', username: 'testuser', role: 'user' };
      next();
    });
  });

  // =========================================================================
  // 1. GET /api/tasks  --  List tasks
  // =========================================================================
  describe('GET /api/tasks', () => {
    it('should return all tasks without filters', async () => {
      const tasks = [mockTask({ id: 1 }), mockTask({ id: 2, title: 'Second Task' })];
      prisma.task.findMany.mockResolvedValue(tasks);

      const res = await request(app)
        .get('/api/tasks')
        .expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body[0].id).toBe(1);
      expect(res.body[1].id).toBe(2);

      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: {},
        include: {
          subtasks: true,
          notes: { take: 3, orderBy: { createdAt: 'desc' } },
          taskTags: { include: { tag: true } },
          _count: { select: { attachments: true, notes: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should filter by status', async () => {
      prisma.task.findMany.mockResolvedValue([mockTask({ status: 'completed' })]);

      const res = await request(app)
        .get('/api/tasks?status=completed')
        .expect(200);

      expect(res.body).toHaveLength(1);
      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.where.status).toBe('completed');
    });

    it('should filter by priority', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await request(app)
        .get('/api/tasks?priority=urgent')
        .expect(200);

      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.where.priority).toBe('urgent');
    });

    it('should filter by category', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await request(app)
        .get('/api/tasks?category=development')
        .expect(200);

      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.where.category).toBe('development');
    });

    it('should filter by search (title and description)', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await request(app)
        .get('/api/tasks?search=important')
        .expect(200);

      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.where.OR).toEqual([
        { title: { contains: 'important' } },
        { description: { contains: 'important' } },
      ]);
    });

    it('should apply multiple filters simultaneously', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await request(app)
        .get('/api/tasks?status=pending&priority=high&category=dev&search=bug')
        .expect(200);

      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.where.status).toBe('pending');
      expect(calledWith.where.priority).toBe('high');
      expect(calledWith.where.category).toBe('dev');
      expect(calledWith.where.OR).toBeDefined();
    });

    it('should return lightweight projection for gantt view', async () => {
      const ganttTasks = [
        { id: 1, title: 'Task 1', status: 'pending', priority: 'medium', progress: 50, startDate: null, dueDate: null, createdAt: new Date(), estimatedHours: 4, assigneeId: null, projectId: null, description: 'Desc' },
      ];
      prisma.task.findMany.mockResolvedValue(ganttTasks);

      const res = await request(app)
        .get('/api/tasks?view=gantt')
        .expect(200);

      expect(res.body).toHaveLength(1);
      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.select).toBeDefined();
      expect(calledWith.select.id).toBe(true);
      expect(calledWith.select.title).toBe(true);
      expect(calledWith.select.progress).toBe(true);
      expect(calledWith.select.startDate).toBe(true);
      expect(calledWith.select.dueDate).toBe(true);
      // Gantt view should NOT include full includes
      expect(calledWith.include).toBeUndefined();
    });

    it('should return gantt view with filters applied', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      await request(app)
        .get('/api/tasks?view=gantt&status=in-progress')
        .expect(200);

      const calledWith = prisma.task.findMany.mock.calls[0][0];
      expect(calledWith.where.status).toBe('in-progress');
      expect(calledWith.select).toBeDefined();
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .get('/api/tasks')
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.task.findMany).not.toHaveBeenCalled();
    });

    it('should return 500 on database error', async () => {
      prisma.task.findMany.mockRejectedValue(new Error('Database connection lost'));

      const res = await request(app)
        .get('/api/tasks')
        .expect(500);

      expect(res.body.error).toBe('Database connection lost');
    });
  });

  // =========================================================================
  // 2. GET /api/tasks/:id  --  Get single task
  // =========================================================================
  describe('GET /api/tasks/:id', () => {
    it('should return a single task with all relations', async () => {
      const task = mockTask({
        id: 42,
        title: 'Detailed Task',
        subtasks: [{ id: 1, title: 'Sub 1', completed: false }],
        notes: [{ id: 1, content: 'A note' }],
        attachments: [],
        history: [],
        timeEntries: [],
        taskTags: [{ tag: { id: 1, name: 'bug' } }],
      });
      prisma.task.findUnique.mockResolvedValue(task);

      const res = await request(app)
        .get('/api/tasks/42')
        .expect(200);

      expect(res.body.id).toBe(42);
      expect(res.body.title).toBe('Detailed Task');
      expect(res.body.subtasks).toHaveLength(1);
      expect(res.body.taskTags).toHaveLength(1);

      expect(prisma.task.findUnique).toHaveBeenCalledWith({
        where: { id: 42 },
        include: {
          subtasks: { orderBy: { orderIndex: 'asc' } },
          notes: { orderBy: { createdAt: 'desc' }, include: { createdBy: { select: { username: true } } } },
          attachments: true,
          history: { orderBy: { changedAt: 'desc' }, take: 20 },
          timeEntries: { orderBy: { startTime: 'desc' } },
          taskTags: { include: { tag: true } },
        },
      });
    });

    it('should return 404 when task is not found', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tasks/999')
        .expect(404);

      expect(res.body.error).toContain('bulunamad');
    });

    it('should parse id parameter as integer', async () => {
      prisma.task.findUnique.mockResolvedValue(mockTask({ id: 7 }));

      await request(app)
        .get('/api/tasks/7')
        .expect(200);

      expect(prisma.task.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 7 } })
      );
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .get('/api/tasks/1')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on database error', async () => {
      prisma.task.findUnique.mockRejectedValue(new Error('Read timeout'));

      const res = await request(app)
        .get('/api/tasks/1')
        .expect(500);

      expect(res.body.error).toBe('Read timeout');
    });
  });

  // =========================================================================
  // 3. POST /api/tasks  --  Create task
  // =========================================================================
  describe('POST /api/tasks', () => {
    const createPayload = {
      title: 'New Task',
      description: 'Create this task',
      status: 'pending',
      priority: 'high',
      category: 'development',
    };

    it('should create a task and return 201', async () => {
      const user = mockUser();
      const createdTask = mockTask({ id: 10, ...createPayload });
      prisma.user.findUnique.mockResolvedValue(user);
      createTask.mockResolvedValue(createdTask);

      const res = await request(app)
        .post('/api/tasks')
        .send(createPayload)
        .expect(201);

      expect(res.body.id).toBe(10);
      expect(res.body.title).toBe('New Task');
      expect(res.body.priority).toBe('high');

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(createTask).toHaveBeenCalledWith(createPayload, user);
    });

    it('should pass the full request body to createTask service', async () => {
      const fullPayload = {
        title: 'Complex Task',
        description: 'Detailed description',
        status: 'in-progress',
        priority: 'urgent',
        category: 'ops',
        dueDate: '2024-12-31T23:59:59Z',
        projectId: 5,
        assigneeId: 2,
      };
      prisma.user.findUnique.mockResolvedValue(mockUser());
      createTask.mockResolvedValue(mockTask(fullPayload));

      await request(app)
        .post('/api/tasks')
        .send(fullPayload)
        .expect(201);

      expect(createTask).toHaveBeenCalledWith(fullPayload, expect.any(Object));
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks')
        .send(createPayload)
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(createTask).not.toHaveBeenCalled();
    });

    it('should return 500 when createTask service throws', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser());
      createTask.mockRejectedValue(new Error('Validation failed'));

      const res = await request(app)
        .post('/api/tasks')
        .send(createPayload)
        .expect(500);

      expect(res.body.error).toBe('Validation failed');
    });

    it('should return 500 when user lookup fails', async () => {
      prisma.user.findUnique.mockRejectedValue(new Error('User DB error'));

      const res = await request(app)
        .post('/api/tasks')
        .send(createPayload)
        .expect(500);

      expect(res.body.error).toBe('User DB error');
    });
  });

  // =========================================================================
  // 4. PUT /api/tasks/:id  --  Update task
  // =========================================================================
  describe('PUT /api/tasks/:id', () => {
    const updatePayload = {
      title: 'Updated Title',
      status: 'in-progress',
      progress: 50,
    };

    it('should update a task and return the updated task', async () => {
      const user = mockUser();
      const updatedTask = mockTask({ id: 5, ...updatePayload });
      prisma.user.findUnique.mockResolvedValue(user);
      updateTask.mockResolvedValue(updatedTask);

      const res = await request(app)
        .put('/api/tasks/5')
        .send(updatePayload)
        .expect(200);

      expect(res.body.id).toBe(5);
      expect(res.body.title).toBe('Updated Title');
      expect(res.body.status).toBe('in-progress');
      expect(res.body.progress).toBe(50);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
      expect(updateTask).toHaveBeenCalledWith(5, updatePayload, user);
    });

    it('should return 404 when updateTask returns null', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser());
      updateTask.mockResolvedValue(null);

      const res = await request(app)
        .put('/api/tasks/999')
        .send(updatePayload)
        .expect(404);

      expect(res.body.error).toContain('bulunamad');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .put('/api/tasks/1')
        .send(updatePayload)
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(updateTask).not.toHaveBeenCalled();
    });

    it('should return 500 when updateTask service throws', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser());
      updateTask.mockRejectedValue(new Error('Constraint violation'));

      const res = await request(app)
        .put('/api/tasks/1')
        .send(updatePayload)
        .expect(500);

      expect(res.body.error).toBe('Constraint violation');
    });

    it('should parse id parameter as integer', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser());
      updateTask.mockResolvedValue(mockTask({ id: 123 }));

      await request(app)
        .put('/api/tasks/123')
        .send({ title: 'X' })
        .expect(200);

      expect(updateTask).toHaveBeenCalledWith(123, expect.any(Object), expect.any(Object));
    });
  });

  // =========================================================================
  // 5. DELETE /api/tasks/:id  --  Delete task
  // =========================================================================
  describe('DELETE /api/tasks/:id', () => {
    it('should delete a task and return success', async () => {
      prisma.task.delete.mockResolvedValue({ id: 3 });

      const res = await request(app)
        .delete('/api/tasks/3')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(prisma.task.delete).toHaveBeenCalledWith({ where: { id: 3 } });
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .delete('/api/tasks/1')
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.task.delete).not.toHaveBeenCalled();
    });

    it('should return 500 when delete fails (e.g., record not found in Prisma)', async () => {
      prisma.task.delete.mockRejectedValue(new Error('Record to delete does not exist'));

      const res = await request(app)
        .delete('/api/tasks/999')
        .expect(500);

      expect(res.body.error).toBe('Record to delete does not exist');
    });

    it('should return 500 on database error', async () => {
      prisma.task.delete.mockRejectedValue(new Error('Foreign key constraint'));

      const res = await request(app)
        .delete('/api/tasks/1')
        .expect(500);

      expect(res.body.error).toBe('Foreign key constraint');
    });
  });

  // =========================================================================
  // 6. POST /api/tasks/:id/notes  --  Add note
  // =========================================================================
  describe('POST /api/tasks/:id/notes', () => {
    it('should create a note and return 201', async () => {
      const note = {
        id: 1,
        taskId: 5,
        content: 'Important note',
        noteType: 'general',
        createdById: 1,
        createdAt: new Date(),
      };
      prisma.taskNote.create.mockResolvedValue(note);

      const res = await request(app)
        .post('/api/tasks/5/notes')
        .send({ content: 'Important note' })
        .expect(201);

      expect(res.body.id).toBe(1);
      expect(res.body.content).toBe('Important note');
      expect(res.body.taskId).toBe(5);

      expect(prisma.taskNote.create).toHaveBeenCalledWith({
        data: {
          taskId: 5,
          content: 'Important note',
          noteType: 'general',
          createdById: 1,
        },
      });
    });

    it('should use provided noteType', async () => {
      prisma.taskNote.create.mockResolvedValue({
        id: 2,
        taskId: 3,
        content: 'Technical note',
        noteType: 'technical',
        createdById: 1,
      });

      await request(app)
        .post('/api/tasks/3/notes')
        .send({ content: 'Technical note', noteType: 'technical' })
        .expect(201);

      expect(prisma.taskNote.create).toHaveBeenCalledWith({
        data: {
          taskId: 3,
          content: 'Technical note',
          noteType: 'technical',
          createdById: 1,
        },
      });
    });

    it('should default noteType to general when not provided', async () => {
      prisma.taskNote.create.mockResolvedValue({ id: 1, noteType: 'general' });

      await request(app)
        .post('/api/tasks/1/notes')
        .send({ content: 'No type specified' })
        .expect(201);

      const callData = prisma.taskNote.create.mock.calls[0][0].data;
      expect(callData.noteType).toBe('general');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/1/notes')
        .send({ content: 'test' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.taskNote.create).not.toHaveBeenCalled();
    });

    it('should return 500 on database error', async () => {
      prisma.taskNote.create.mockRejectedValue(new Error('FK violation: task not found'));

      const res = await request(app)
        .post('/api/tasks/999/notes')
        .send({ content: 'test' })
        .expect(500);

      expect(res.body.error).toBe('FK violation: task not found');
    });
  });

  // =========================================================================
  // 7. POST /api/tasks/:id/subtasks  --  Add subtask
  // =========================================================================
  describe('POST /api/tasks/:id/subtasks', () => {
    it('should create a subtask and return 201', async () => {
      const subtask = {
        id: 1,
        taskId: 10,
        title: 'Subtask A',
        description: 'Do this first',
        completed: false,
        completedAt: null,
      };
      prisma.subTask.create.mockResolvedValue(subtask);

      const res = await request(app)
        .post('/api/tasks/10/subtasks')
        .send({ title: 'Subtask A', description: 'Do this first' })
        .expect(201);

      expect(res.body.id).toBe(1);
      expect(res.body.title).toBe('Subtask A');
      expect(res.body.taskId).toBe(10);

      expect(prisma.subTask.create).toHaveBeenCalledWith({
        data: {
          taskId: 10,
          title: 'Subtask A',
          description: 'Do this first',
        },
      });
    });

    it('should create a subtask without description', async () => {
      prisma.subTask.create.mockResolvedValue({ id: 2, taskId: 5, title: 'Quick sub' });

      await request(app)
        .post('/api/tasks/5/subtasks')
        .send({ title: 'Quick sub' })
        .expect(201);

      expect(prisma.subTask.create).toHaveBeenCalledWith({
        data: {
          taskId: 5,
          title: 'Quick sub',
          description: undefined,
        },
      });
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/1/subtasks')
        .send({ title: 'Sub' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.subTask.create).not.toHaveBeenCalled();
    });

    it('should return 500 on database error', async () => {
      prisma.subTask.create.mockRejectedValue(new Error('Task does not exist'));

      const res = await request(app)
        .post('/api/tasks/999/subtasks')
        .send({ title: 'Sub' })
        .expect(500);

      expect(res.body.error).toBe('Task does not exist');
    });
  });

  // =========================================================================
  // 8. PATCH /api/tasks/subtasks/:id/toggle  --  Toggle subtask
  // =========================================================================
  describe('PATCH /api/tasks/subtasks/:id/toggle', () => {
    it('should toggle subtask from incomplete to complete', async () => {
      const subtask = { id: 3, completed: false, completedAt: null };
      const toggled = { id: 3, completed: true, completedAt: new Date() };
      prisma.subTask.findUnique.mockResolvedValue(subtask);
      prisma.subTask.update.mockResolvedValue(toggled);

      const res = await request(app)
        .patch('/api/tasks/subtasks/3/toggle')
        .expect(200);

      expect(res.body.completed).toBe(true);
      expect(res.body.completedAt).toBeDefined();

      expect(prisma.subTask.findUnique).toHaveBeenCalledWith({ where: { id: 3 } });
      expect(prisma.subTask.update).toHaveBeenCalledWith({
        where: { id: 3 },
        data: {
          completed: true,
          completedAt: expect.any(Date),
        },
      });
    });

    it('should toggle subtask from complete to incomplete', async () => {
      const subtask = { id: 4, completed: true, completedAt: new Date() };
      const toggled = { id: 4, completed: false, completedAt: null };
      prisma.subTask.findUnique.mockResolvedValue(subtask);
      prisma.subTask.update.mockResolvedValue(toggled);

      const res = await request(app)
        .patch('/api/tasks/subtasks/4/toggle')
        .expect(200);

      expect(res.body.completed).toBe(false);
      expect(res.body.completedAt).toBeNull();

      expect(prisma.subTask.update).toHaveBeenCalledWith({
        where: { id: 4 },
        data: {
          completed: false,
          completedAt: null,
        },
      });
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .patch('/api/tasks/subtasks/1/toggle')
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.subTask.findUnique).not.toHaveBeenCalled();
    });

    it('should return 500 when subtask is not found', async () => {
      prisma.subTask.findUnique.mockResolvedValue(null);
      prisma.subTask.update.mockRejectedValue(new Error('Cannot read properties of null'));

      const res = await request(app)
        .patch('/api/tasks/subtasks/999/toggle')
        .expect(500);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on database error', async () => {
      prisma.subTask.findUnique.mockRejectedValue(new Error('Connection reset'));

      const res = await request(app)
        .patch('/api/tasks/subtasks/1/toggle')
        .expect(500);

      expect(res.body.error).toBe('Connection reset');
    });
  });

  // =========================================================================
  // 9. POST /api/tasks/bulk/status  --  Bulk status update
  // =========================================================================
  describe('POST /api/tasks/bulk/status', () => {
    it('should update status for multiple tasks', async () => {
      prisma.task.updateMany.mockResolvedValue({ count: 3 });

      const res = await request(app)
        .post('/api/tasks/bulk/status')
        .send({ ids: [1, 2, 3], status: 'completed', completedAt: '2024-06-01T12:00:00Z' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.updated).toBe(3);

      expect(prisma.task.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2, 3] } },
        data: { status: 'completed', completedAt: expect.any(Date) },
      });
    });

    it('should set completedAt to null when not provided', async () => {
      prisma.task.updateMany.mockResolvedValue({ count: 2 });

      await request(app)
        .post('/api/tasks/bulk/status')
        .send({ ids: [1, 2], status: 'pending' })
        .expect(200);

      expect(prisma.task.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2] } },
        data: { status: 'pending', completedAt: null },
      });
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/bulk/status')
        .send({ ids: [1], status: 'completed' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.task.updateMany).not.toHaveBeenCalled();
    });

    it('should return 500 on database error', async () => {
      prisma.task.updateMany.mockRejectedValue(new Error('Bulk update failed'));

      const res = await request(app)
        .post('/api/tasks/bulk/status')
        .send({ ids: [1, 2], status: 'completed' })
        .expect(500);

      expect(res.body.error).toBe('Bulk update failed');
    });
  });

  // =========================================================================
  // 10. POST /api/tasks/bulk/priority  --  Bulk priority update
  // =========================================================================
  describe('POST /api/tasks/bulk/priority', () => {
    it('should update priority for multiple tasks', async () => {
      prisma.task.updateMany.mockResolvedValue({ count: 2 });

      const res = await request(app)
        .post('/api/tasks/bulk/priority')
        .send({ ids: [4, 5], priority: 'urgent' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.updated).toBe(2);

      expect(prisma.task.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [4, 5] } },
        data: { priority: 'urgent' },
      });
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/bulk/priority')
        .send({ ids: [1], priority: 'low' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.task.updateMany).not.toHaveBeenCalled();
    });

    it('should return 500 on database error', async () => {
      prisma.task.updateMany.mockRejectedValue(new Error('Invalid priority value'));

      const res = await request(app)
        .post('/api/tasks/bulk/priority')
        .send({ ids: [1], priority: 'invalid' })
        .expect(500);

      expect(res.body.error).toBe('Invalid priority value');
    });
  });

  // =========================================================================
  // 11. POST /api/tasks/bulk/delete  --  Bulk delete
  // =========================================================================
  describe('POST /api/tasks/bulk/delete', () => {
    it('should delete multiple tasks', async () => {
      prisma.task.deleteMany.mockResolvedValue({ count: 3 });

      const res = await request(app)
        .post('/api/tasks/bulk/delete')
        .send({ ids: [10, 11, 12] })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.deleted).toBe(3);

      expect(prisma.task.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [10, 11, 12] } },
      });
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/bulk/delete')
        .send({ ids: [1] })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(prisma.task.deleteMany).not.toHaveBeenCalled();
    });

    it('should return 500 on database error', async () => {
      prisma.task.deleteMany.mockRejectedValue(new Error('Cascade delete error'));

      const res = await request(app)
        .post('/api/tasks/bulk/delete')
        .send({ ids: [1, 2] })
        .expect(500);

      expect(res.body.error).toBe('Cascade delete error');
    });
  });

  // =========================================================================
  // 12. POST /api/tasks/filter  --  Advanced filter
  // =========================================================================
  describe('POST /api/tasks/filter', () => {
    it('should filter tasks with advanced criteria', async () => {
      const criteria = { status: ['pending', 'in-progress'], priority: ['high'] };
      const builtWhere = { status: { in: ['pending', 'in-progress'] }, priority: { in: ['high'] } };
      const filteredTasks = [mockTask({ id: 1, status: 'pending', priority: 'high' })];

      buildFilterWhere.mockReturnValue(builtWhere);
      prisma.task.findMany.mockResolvedValue(filteredTasks);

      const res = await request(app)
        .post('/api/tasks/filter')
        .send({ criteria })
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(buildFilterWhere).toHaveBeenCalledWith(criteria, 1);
      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: builtWhere,
        include: {
          subtasks: true,
          notes: { take: 3, orderBy: { createdAt: 'desc' } },
          taskTags: { include: { tag: true } },
          _count: { select: { attachments: true, notes: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('should return 400 when buildFilterWhere throws with statusCode 400', async () => {
      const error = new Error('Invalid filter criteria');
      error.statusCode = 400;
      buildFilterWhere.mockImplementation(() => { throw error; });

      const res = await request(app)
        .post('/api/tasks/filter')
        .send({ criteria: { invalid: true } })
        .expect(400);

      expect(res.body.error).toBe('Invalid filter criteria');
    });

    it('should return 500 on generic errors', async () => {
      buildFilterWhere.mockReturnValue({});
      prisma.task.findMany.mockRejectedValue(new Error('Query execution error'));

      const res = await request(app)
        .post('/api/tasks/filter')
        .send({ criteria: {} })
        .expect(500);

      expect(res.body.error).toBe('Query execution error');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/filter')
        .send({ criteria: {} })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(buildFilterWhere).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 13. POST /api/tasks/:id/dependencies  --  Add dependency
  // =========================================================================
  describe('POST /api/tasks/:id/dependencies', () => {
    it('should add a dependency and return 201', async () => {
      const dependency = { id: 1, taskId: 5, dependsOnTaskId: 3, type: 'finish-to-start', createdAt: new Date() };
      DependencyService.addDependency.mockResolvedValue(dependency);

      const res = await request(app)
        .post('/api/tasks/5/dependencies')
        .send({ dependsOnTaskId: 3, type: 'finish-to-start' })
        .expect(201);

      expect(res.body.id).toBe(1);
      expect(res.body.taskId).toBe(5);
      expect(res.body.dependsOnTaskId).toBe(3);

      expect(DependencyService.addDependency).toHaveBeenCalledWith(5, 3, 'finish-to-start', 1);
    });

    it('should return 400 for circular dependency', async () => {
      DependencyService.addDependency.mockRejectedValue(new Error('Detected circular dependency'));

      const res = await request(app)
        .post('/api/tasks/5/dependencies')
        .send({ dependsOnTaskId: 3, type: 'finish-to-start' })
        .expect(400);

      expect(res.body.error).toContain('circular dependency');
    });

    it('should return 409 when dependency already exists', async () => {
      DependencyService.addDependency.mockRejectedValue(new Error('Dependency already exists'));

      const res = await request(app)
        .post('/api/tasks/5/dependencies')
        .send({ dependsOnTaskId: 3, type: 'finish-to-start' })
        .expect(409);

      expect(res.body.error).toContain('already exists');
    });

    it('should return 404 when task is not found', async () => {
      DependencyService.addDependency.mockRejectedValue(new Error('Task not found'));

      const res = await request(app)
        .post('/api/tasks/999/dependencies')
        .send({ dependsOnTaskId: 3, type: 'finish-to-start' })
        .expect(404);

      expect(res.body.error).toContain('not found');
    });

    it('should return 400 for invalid dependency type', async () => {
      DependencyService.addDependency.mockRejectedValue(new Error('Invalid dependency type'));

      const res = await request(app)
        .post('/api/tasks/5/dependencies')
        .send({ dependsOnTaskId: 3, type: 'bad-type' })
        .expect(400);

      expect(res.body.error).toContain('Invalid dependency type');
    });

    it('should return 500 on unexpected errors', async () => {
      DependencyService.addDependency.mockRejectedValue(new Error('Unexpected DB error'));

      const res = await request(app)
        .post('/api/tasks/5/dependencies')
        .send({ dependsOnTaskId: 3, type: 'finish-to-start' })
        .expect(500);

      expect(res.body.error).toBe('Unexpected DB error');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/5/dependencies')
        .send({ dependsOnTaskId: 3, type: 'finish-to-start' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(DependencyService.addDependency).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 14. GET /api/tasks/:id/dependencies  --  Get dependencies
  // =========================================================================
  describe('GET /api/tasks/:id/dependencies', () => {
    it('should return dependencies and dependents for a task', async () => {
      const task = mockTask({ id: 5 });
      prisma.task.findUnique.mockResolvedValue(task);

      const deps = [
        { id: 1, type: 'finish-to-start', createdAt: new Date(), dependsOnTask: { id: 3, title: 'Prereq' } },
      ];
      const dependents = [
        { id: 2, type: 'start-to-start', createdAt: new Date(), task: { id: 7, title: 'Follower' } },
      ];
      DependencyService.getDependencies.mockResolvedValue(deps);
      DependencyService.getDependents.mockResolvedValue(dependents);

      const res = await request(app)
        .get('/api/tasks/5/dependencies')
        .expect(200);

      expect(res.body.taskId).toBe(5);
      expect(res.body.dependencies).toHaveLength(1);
      expect(res.body.dependencies[0].task.id).toBe(3);
      expect(res.body.dependents).toHaveLength(1);
      expect(res.body.dependents[0].task.id).toBe(7);

      expect(prisma.task.findUnique).toHaveBeenCalledWith({ where: { id: 5 } });
      expect(DependencyService.getDependencies).toHaveBeenCalledWith(5);
      expect(DependencyService.getDependents).toHaveBeenCalledWith(5);
    });

    it('should return 404 when task is not found', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tasks/999/dependencies')
        .expect(404);

      expect(res.body.error).toContain('not found');
      expect(DependencyService.getDependencies).not.toHaveBeenCalled();
    });

    it('should return empty arrays when no dependencies exist', async () => {
      prisma.task.findUnique.mockResolvedValue(mockTask({ id: 2 }));
      DependencyService.getDependencies.mockResolvedValue([]);
      DependencyService.getDependents.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/tasks/2/dependencies')
        .expect(200);

      expect(res.body.taskId).toBe(2);
      expect(res.body.dependencies).toEqual([]);
      expect(res.body.dependents).toEqual([]);
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .get('/api/tasks/1/dependencies')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on database error', async () => {
      prisma.task.findUnique.mockResolvedValue(mockTask({ id: 1 }));
      DependencyService.getDependencies.mockRejectedValue(new Error('Query failed'));

      const res = await request(app)
        .get('/api/tasks/1/dependencies')
        .expect(500);

      expect(res.body.error).toBe('Query failed');
    });
  });

  // =========================================================================
  // 15. DELETE /api/tasks/:id/dependencies/:depId  --  Delete dependency
  // =========================================================================
  describe('DELETE /api/tasks/:id/dependencies/:depId', () => {
    it('should remove a dependency and return result', async () => {
      const result = { success: true, message: 'Dependency removed' };
      DependencyService.removeDependency.mockResolvedValue(result);

      const res = await request(app)
        .delete('/api/tasks/5/dependencies/10')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(DependencyService.removeDependency).toHaveBeenCalledWith(5, 10, 1);
    });

    it('should return 404 when dependency is not found', async () => {
      DependencyService.removeDependency.mockRejectedValue(new Error('Dependency not found'));

      const res = await request(app)
        .delete('/api/tasks/5/dependencies/999')
        .expect(404);

      expect(res.body.error).toContain('not found');
    });

    it('should return 400 when dependency does not belong to task', async () => {
      DependencyService.removeDependency.mockRejectedValue(new Error('Dependency does not belong to this task'));

      const res = await request(app)
        .delete('/api/tasks/5/dependencies/10')
        .expect(400);

      expect(res.body.error).toContain('does not belong');
    });

    it('should return 500 on unexpected errors', async () => {
      DependencyService.removeDependency.mockRejectedValue(new Error('DB write error'));

      const res = await request(app)
        .delete('/api/tasks/5/dependencies/10')
        .expect(500);

      expect(res.body.error).toBe('DB write error');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .delete('/api/tasks/5/dependencies/10')
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(DependencyService.removeDependency).not.toHaveBeenCalled();
    });

    it('should parse both id and depId as integers', async () => {
      DependencyService.removeDependency.mockResolvedValue({ success: true });

      await request(app)
        .delete('/api/tasks/42/dependencies/77')
        .expect(200);

      expect(DependencyService.removeDependency).toHaveBeenCalledWith(42, 77, 1);
    });
  });

  // =========================================================================
  // 16. GET /api/tasks/:id/blocked-tasks  --  Get blocked tasks
  // =========================================================================
  describe('GET /api/tasks/:id/blocked-tasks', () => {
    it('should return blocked tasks for a given task', async () => {
      const blockedTasks = [
        { id: 10, title: 'Blocked Task 1', status: 'pending' },
        { id: 11, title: 'Blocked Task 2', status: 'pending' },
      ];
      DependencyService.getBlockedTasksByTask.mockResolvedValue(blockedTasks);

      const res = await request(app)
        .get('/api/tasks/5/blocked-tasks')
        .expect(200);

      expect(res.body.taskId).toBe(5);
      expect(res.body.blockedTasks).toHaveLength(2);
      expect(res.body.blockedTasks[0].id).toBe(10);
      expect(DependencyService.getBlockedTasksByTask).toHaveBeenCalledWith(5);
    });

    it('should return empty blockedTasks when none exist', async () => {
      DependencyService.getBlockedTasksByTask.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .expect(200);

      expect(res.body.taskId).toBe(1);
      expect(res.body.blockedTasks).toEqual([]);
    });

    it('should return 404 when task is not found', async () => {
      DependencyService.getBlockedTasksByTask.mockRejectedValue(new Error('Task not found'));

      const res = await request(app)
        .get('/api/tasks/999/blocked-tasks')
        .expect(404);

      expect(res.body.error).toContain('not found');
    });

    it('should return 500 on unexpected errors', async () => {
      DependencyService.getBlockedTasksByTask.mockRejectedValue(new Error('Internal error'));

      const res = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .expect(500);

      expect(res.body.error).toBe('Internal error');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .get('/api/tasks/1/blocked-tasks')
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(DependencyService.getBlockedTasksByTask).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 17. POST /api/tasks/critical-path  --  Calculate critical path
  // =========================================================================
  describe('POST /api/tasks/critical-path', () => {
    it('should calculate critical path for provided taskIds', async () => {
      const criticalPathResult = {
        criticalPath: [1, 3, 5],
        totalDuration: 120,
        tasks: [
          { id: 1, title: 'Start', duration: 40 },
          { id: 3, title: 'Middle', duration: 40 },
          { id: 5, title: 'End', duration: 40 },
        ],
      };
      DependencyService.calculateCriticalPath.mockResolvedValue(criticalPathResult);

      const res = await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: [1, 2, 3, 4, 5] })
        .expect(200);

      expect(res.body.criticalPath).toEqual([1, 3, 5]);
      expect(res.body.totalDuration).toBe(120);
      expect(DependencyService.calculateCriticalPath).toHaveBeenCalledWith([1, 2, 3, 4, 5]);
    });

    it('should calculate critical path for all tasks when taskIds is not provided', async () => {
      DependencyService.calculateCriticalPath.mockResolvedValue({ criticalPath: [], totalDuration: 0 });

      const res = await request(app)
        .post('/api/tasks/critical-path')
        .send({})
        .expect(200);

      expect(DependencyService.calculateCriticalPath).toHaveBeenCalledWith(null);
    });

    it('should calculate critical path when taskIds is null', async () => {
      DependencyService.calculateCriticalPath.mockResolvedValue({ criticalPath: [] });

      await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: null })
        .expect(200);

      expect(DependencyService.calculateCriticalPath).toHaveBeenCalledWith(null);
    });

    it('should return 400 when taskIds is not an array', async () => {
      const res = await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: 'not-an-array' })
        .expect(400);

      expect(res.body.error).toContain('taskIds must be an array');
      expect(DependencyService.calculateCriticalPath).not.toHaveBeenCalled();
    });

    it('should return 400 when taskIds is a number', async () => {
      const res = await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: 42 })
        .expect(400);

      expect(res.body.error).toContain('taskIds must be an array');
    });

    it('should parse string taskIds to integers', async () => {
      DependencyService.calculateCriticalPath.mockResolvedValue({ criticalPath: [] });

      await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: ['1', '2', '3'] })
        .expect(200);

      expect(DependencyService.calculateCriticalPath).toHaveBeenCalledWith([1, 2, 3]);
    });

    it('should return 500 on service error', async () => {
      DependencyService.calculateCriticalPath.mockRejectedValue(new Error('Graph computation failed'));

      const res = await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: [1, 2] })
        .expect(500);

      expect(res.body.error).toBe('Graph computation failed');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/critical-path')
        .send({ taskIds: [1] })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(DependencyService.calculateCriticalPath).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 18. GET /api/tasks/:id/comments  --  Get comments (pagination)
  // =========================================================================
  describe('GET /api/tasks/:id/comments', () => {
    const taskForComments = { id: 5, title: 'Task with comments' };

    it('should return paginated comments with defaults (page=1, limit=20, order=desc)', async () => {
      prisma.task.findUnique.mockResolvedValue(taskForComments);
      const comments = [
        { id: 1, content: 'First comment', mentions: '["user1"]', user: { id: 1, username: 'testuser', fullName: 'Test', email: 'test@test.com' }, createdAt: new Date() },
        { id: 2, content: 'Second comment', mentions: null, user: { id: 2, username: 'other', fullName: 'Other', email: 'other@test.com' }, createdAt: new Date() },
      ];
      prisma.comment.findMany.mockResolvedValue(comments);
      prisma.comment.count.mockResolvedValue(2);

      const res = await request(app)
        .get('/api/tasks/5/comments')
        .expect(200);

      expect(res.body.data).toHaveLength(2);
      expect(res.body.data[0].mentions).toEqual(['user1']);
      expect(res.body.data[1].mentions).toEqual([]);
      expect(res.body.pagination).toEqual({
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      });

      expect(prisma.comment.findMany).toHaveBeenCalledWith({
        where: { taskId: 5 },
        include: {
          user: { select: { id: true, username: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      });
    });

    it('should support custom page, limit, and order parameters', async () => {
      prisma.task.findUnique.mockResolvedValue(taskForComments);
      prisma.comment.findMany.mockResolvedValue([]);
      prisma.comment.count.mockResolvedValue(50);

      const res = await request(app)
        .get('/api/tasks/5/comments?page=3&limit=10&order=asc')
        .expect(200);

      expect(res.body.pagination.page).toBe(3);
      expect(res.body.pagination.limit).toBe(10);
      expect(res.body.pagination.total).toBe(50);
      expect(res.body.pagination.totalPages).toBe(5);
      expect(res.body.pagination.hasNext).toBe(true);
      expect(res.body.pagination.hasPrev).toBe(true);

      expect(prisma.comment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { createdAt: 'asc' },
          skip: 20, // (3-1) * 10
          take: 10,
        })
      );
    });

    it('should return 404 when task is not found', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/tasks/999/comments')
        .expect(404);

      expect(res.body.error).toContain('not found');
      expect(prisma.comment.findMany).not.toHaveBeenCalled();
    });

    it('should return 400 for invalid page parameter', async () => {
      const res = await request(app)
        .get('/api/tasks/5/comments?page=0')
        .expect(400);

      expect(res.body.error).toContain('Invalid page');
    });

    it('should return 400 for invalid page (NaN)', async () => {
      const res = await request(app)
        .get('/api/tasks/5/comments?page=abc')
        .expect(400);

      expect(res.body.error).toContain('Invalid page');
    });

    it('should return 400 for invalid limit parameter (too high)', async () => {
      const res = await request(app)
        .get('/api/tasks/5/comments?limit=200')
        .expect(400);

      expect(res.body.error).toContain('Invalid limit');
    });

    it('should return 400 for invalid limit parameter (zero)', async () => {
      const res = await request(app)
        .get('/api/tasks/5/comments?limit=0')
        .expect(400);

      expect(res.body.error).toContain('Invalid limit');
    });

    it('should return 400 for invalid order parameter', async () => {
      const res = await request(app)
        .get('/api/tasks/5/comments?order=random')
        .expect(400);

      expect(res.body.error).toContain('Invalid order');
    });

    it('should handle last page with hasNext=false', async () => {
      prisma.task.findUnique.mockResolvedValue(taskForComments);
      prisma.comment.findMany.mockResolvedValue([{ id: 1, content: 'Last', mentions: '[]', user: {} }]);
      prisma.comment.count.mockResolvedValue(21);

      const res = await request(app)
        .get('/api/tasks/5/comments?page=2&limit=20')
        .expect(200);

      expect(res.body.pagination.hasNext).toBe(false);
      expect(res.body.pagination.hasPrev).toBe(true);
      expect(res.body.pagination.totalPages).toBe(2);
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .get('/api/tasks/1/comments')
        .expect(401);

      expect(res.body.error).toBeDefined();
    });

    it('should return 500 on database error', async () => {
      prisma.task.findUnique.mockResolvedValue(taskForComments);
      prisma.comment.findMany.mockRejectedValue(new Error('Comment query failed'));

      const res = await request(app)
        .get('/api/tasks/5/comments')
        .expect(500);

      expect(res.body.error).toBe('Comment query failed');
    });
  });

  // =========================================================================
  // 19. POST /api/tasks/:id/comments  --  Add comment
  // =========================================================================
  describe('POST /api/tasks/:id/comments', () => {
    it('should add a comment and return 201', async () => {
      const commentResult = {
        id: 1,
        taskId: 5,
        content: 'Great progress!',
        mentions: [],
        userId: 1,
        createdAt: new Date(),
        user: { id: 1, username: 'testuser', fullName: 'Test User' },
      };
      addComment.mockResolvedValue(commentResult);

      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: 'Great progress!', mentions: ['user2'] })
        .expect(201);

      expect(res.body.id).toBe(1);
      expect(res.body.content).toBe('Great progress!');

      expect(addComment).toHaveBeenCalledWith(
        5,
        'Great progress!',
        ['user2'],
        { id: 1, email: 'test@test.com', username: 'testuser', role: 'user' }
      );
    });

    it('should add a comment without mentions', async () => {
      addComment.mockResolvedValue({ id: 2, content: 'No mentions', mentions: [] });

      await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: 'No mentions' })
        .expect(201);

      expect(addComment).toHaveBeenCalledWith(5, 'No mentions', undefined, expect.any(Object));
    });

    it('should return 400 when content is missing', async () => {
      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({})
        .expect(400);

      expect(res.body.error).toContain('content is required');
      expect(addComment).not.toHaveBeenCalled();
    });

    it('should return 400 when content is empty string', async () => {
      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: '' })
        .expect(400);

      expect(res.body.error).toContain('content is required');
    });

    it('should return 400 when content is only whitespace', async () => {
      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: '   ' })
        .expect(400);

      expect(res.body.error).toContain('content is required');
    });

    it('should return 400 when content is not a string', async () => {
      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: 12345 })
        .expect(400);

      expect(res.body.error).toContain('content is required');
    });

    it('should return 400 when mentions is not an array', async () => {
      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: 'Hello', mentions: 'user1' })
        .expect(400);

      expect(res.body.error).toContain('Mentions must be an array');
    });

    it('should return 404 when addComment returns null (task not found)', async () => {
      addComment.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/tasks/999/comments')
        .send({ content: 'Hello' })
        .expect(404);

      expect(res.body.error).toContain('not found');
    });

    it('should return 404 when addComment throws not found error', async () => {
      addComment.mockRejectedValue(new Error('Task not found'));

      const res = await request(app)
        .post('/api/tasks/999/comments')
        .send({ content: 'Hello' })
        .expect(404);

      expect(res.body.error).toContain('not found');
    });

    it('should return 500 on unexpected errors', async () => {
      addComment.mockRejectedValue(new Error('Database write error'));

      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: 'Test comment' })
        .expect(500);

      expect(res.body.error).toBe('Database write error');
    });

    it('should return 401 when not authenticated', async () => {
      simulateUnauthenticated();

      const res = await request(app)
        .post('/api/tasks/5/comments')
        .send({ content: 'Hello' })
        .expect(401);

      expect(res.body.error).toBeDefined();
      expect(addComment).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 20. EDGE CASES & CROSS-CUTTING
  // =========================================================================
  describe('Edge cases', () => {
    it('GET /api/tasks should return empty array when no tasks exist', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/tasks')
        .expect(200);

      expect(res.body).toEqual([]);
    });

    it('GET /api/tasks with gantt view should return empty array when no tasks exist', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/tasks?view=gantt')
        .expect(200);

      expect(res.body).toEqual([]);
    });

    it('POST /api/tasks/bulk/status with empty ids array should still call updateMany', async () => {
      prisma.task.updateMany.mockResolvedValue({ count: 0 });

      const res = await request(app)
        .post('/api/tasks/bulk/status')
        .send({ ids: [], status: 'completed' })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.updated).toBe(0);
    });

    it('POST /api/tasks/bulk/delete with empty ids array should still call deleteMany', async () => {
      prisma.task.deleteMany.mockResolvedValue({ count: 0 });

      const res = await request(app)
        .post('/api/tasks/bulk/delete')
        .send({ ids: [] })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.deleted).toBe(0);
    });

    it('comments should parse null mentions as empty array', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1 });
      prisma.comment.findMany.mockResolvedValue([
        { id: 1, content: 'No mentions', mentions: null, user: { id: 1 } },
      ]);
      prisma.comment.count.mockResolvedValue(1);

      const res = await request(app)
        .get('/api/tasks/1/comments')
        .expect(200);

      expect(res.body.data[0].mentions).toEqual([]);
    });

    it('comments should parse JSON mentions string', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1 });
      prisma.comment.findMany.mockResolvedValue([
        { id: 1, content: 'With mentions', mentions: '["alice","bob"]', user: { id: 1 } },
      ]);
      prisma.comment.count.mockResolvedValue(1);

      const res = await request(app)
        .get('/api/tasks/1/comments')
        .expect(200);

      expect(res.body.data[0].mentions).toEqual(['alice', 'bob']);
    });

    it('GET /api/tasks/:id should handle string id that parses to valid int', async () => {
      prisma.task.findUnique.mockResolvedValue(mockTask({ id: 15 }));

      await request(app)
        .get('/api/tasks/15')
        .expect(200);

      expect(prisma.task.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 15 } })
      );
    });

    it('POST /api/tasks/:id/dependencies should parse dependsOnTaskId as integer', async () => {
      DependencyService.addDependency.mockResolvedValue({ id: 1 });

      await request(app)
        .post('/api/tasks/10/dependencies')
        .send({ dependsOnTaskId: '20', type: 'finish-to-start' })
        .expect(201);

      expect(DependencyService.addDependency).toHaveBeenCalledWith(10, 20, 'finish-to-start', 1);
    });
  });
});
