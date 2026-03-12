import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';

const mockAuthenticate = jest.fn((req, res, next) => {
  req.user = { id: 1, email: 'test@test.com', username: 'testuser', role: 'user' };
  next();
});

jest.unstable_mockModule('../../middleware/auth.js', () => ({
  __esModule: true,
  authenticate: mockAuthenticate,
}));

const mockPrisma = {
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
  },
  user: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: mockPrisma,
}));

const mockBuildFilterWhere = jest.fn();
const mockCreateTask = jest.fn();
const mockUpdateTask = jest.fn();
const mockAddComment = jest.fn();

jest.unstable_mockModule('../../services/TaskService.js', () => ({
  __esModule: true,
  buildFilterWhere: mockBuildFilterWhere,
  createTask: mockCreateTask,
  updateTask: mockUpdateTask,
  addComment: mockAddComment,
}));

const mockAddDependency = jest.fn();
const mockGetDependencies = jest.fn();
const mockGetDependents = jest.fn();
const mockRemoveDependency = jest.fn();
const mockGetBlockedTasksByTask = jest.fn();
const mockCalculateCriticalPath = jest.fn();

jest.unstable_mockModule('../../services/DependencyService.js', () => ({
  __esModule: true,
  default: {
    addDependency: mockAddDependency,
    getDependencies: mockGetDependencies,
    getDependents: mockGetDependents,
    removeDependency: mockRemoveDependency,
    getBlockedTasksByTask: mockGetBlockedTasksByTask,
    calculateCriticalPath: mockCalculateCriticalPath,
  },
}));

const { default: prisma } = await import('../../lib/prisma.js');
const { default: tasksRouter } = await import('../tasks.js');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/tasks', tasksRouter);
  return app;
}

describe('Task Routes (/api/tasks)', () => {
  let app;

  beforeEach(() => {
    app = createApp();
    jest.clearAllMocks();
    mockAuthenticate.mockImplementation((req, res, next) => {
      req.user = { id: 1, email: 'test@test.com', username: 'testuser', role: 'user' };
      next();
    });
  });

  it('GET /api/tasks should return tasks with isHiddenByMe flag', async () => {
    prisma.task.findMany.mockResolvedValueOnce([
      { id: 1, title: 'A', userHiddenBy: [] },
      { id: 2, title: 'B', userHiddenBy: [{ id: 11 }] },
    ]);

    const res = await request(app).get('/api/tasks').expect(200);

    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({ id: 1, isHiddenByMe: false });
    expect(res.body[1]).toMatchObject({ id: 2, isHiddenByMe: true });
    expect(prisma.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.any(Array),
        }),
      })
    );
  });

  it('GET /api/tasks/:id should return task details', async () => {
    prisma.task.findUnique.mockResolvedValueOnce({ id: 42, title: 'Task 42' });

    const res = await request(app).get('/api/tasks/42').expect(200);

    expect(res.body.id).toBe(42);
  });

  it('GET /api/tasks/:id should return 404 when task not found', async () => {
    prisma.task.findUnique.mockResolvedValueOnce(null);

    await request(app).get('/api/tasks/42').expect(404);
  });

  it('POST /api/tasks should create task', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 1, username: 'testuser' });
    mockCreateTask.mockResolvedValueOnce({ id: 10, title: 'Created Task' });

    const payload = { title: 'Created Task', priority: 'high' };
    const res = await request(app).post('/api/tasks').send(payload).expect(201);

    expect(mockCreateTask).toHaveBeenCalledWith(payload, expect.objectContaining({ id: 1 }));
    expect(res.body.id).toBe(10);
  });

  it('POST /api/tasks should return 400 for invalid payload', async () => {
    const res = await request(app).post('/api/tasks').send({}).expect(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('PUT /api/tasks/:id should update task', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 1, username: 'testuser' });
    mockUpdateTask.mockResolvedValueOnce({ id: 5, title: 'Updated' });

    const payload = { title: 'Updated', dueDate: '2026-01-01T00:00:00.000Z' };
    const res = await request(app).put('/api/tasks/5').send(payload).expect(200);

    expect(mockUpdateTask).toHaveBeenCalledWith(5, payload, expect.objectContaining({ id: 1 }));
    expect(res.body.title).toBe('Updated');
  });

  it('PUT /api/tasks/:id should return 404 when service returns null', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 1, username: 'testuser' });
    mockUpdateTask.mockResolvedValueOnce(null);

    await request(app)
      .put('/api/tasks/999')
      .send({ title: 'Updated', dueDate: '2026-01-01T00:00:00.000Z' })
      .expect(404);
  });

  it('DELETE /api/tasks/:id should delete when requester is owner', async () => {
    prisma.task.findUnique.mockResolvedValueOnce({ id: 3, assigneeId: 1, createdById: 2 });
    prisma.task.delete.mockResolvedValueOnce({ id: 3 });

    const res = await request(app).delete('/api/tasks/3').expect(200);
    expect(res.body).toEqual({ success: true });
  });

  it('DELETE /api/tasks/:id should return 403 for non-owner non-admin', async () => {
    mockAuthenticate.mockImplementationOnce((req, res, next) => {
      req.user = { id: 9, role: 'user' };
      next();
    });
    prisma.task.findUnique.mockResolvedValueOnce({ id: 3, assigneeId: 1, createdById: 2 });

    await request(app).delete('/api/tasks/3').expect(403);
  });

  it('POST /api/tasks/:id/notes should create note', async () => {
    prisma.taskNote.create.mockResolvedValueOnce({ id: 100, taskId: 5, content: 'Note' });

    const res = await request(app)
      .post('/api/tasks/5/notes')
      .send({ content: 'Note', noteType: 'technical' })
      .expect(201);

    expect(res.body.id).toBe(100);
  });

  it('POST /api/tasks/:id/subtasks should create subtask', async () => {
    prisma.subTask.create.mockResolvedValueOnce({ id: 200, taskId: 5, title: 'Sub' });

    const res = await request(app)
      .post('/api/tasks/5/subtasks')
      .send({ title: 'Sub' })
      .expect(201);

    expect(res.body.id).toBe(200);
  });

  it('POST /api/tasks/bulk/status should update statuses', async () => {
    prisma.task.updateMany.mockResolvedValueOnce({ count: 2 });

    const res = await request(app)
      .post('/api/tasks/bulk/status')
      .send({ ids: [1, 2], status: 'completed' })
      .expect(200);

    expect(res.body).toEqual({ success: true, updated: 2 });
  });

  it('POST /api/tasks/bulk/priority should update priorities', async () => {
    prisma.task.updateMany.mockResolvedValueOnce({ count: 2 });

    const res = await request(app)
      .post('/api/tasks/bulk/priority')
      .send({ ids: [1, 2], priority: 'high' })
      .expect(200);

    expect(res.body).toEqual({ success: true, updated: 2 });
  });

  it('POST /api/tasks/bulk/delete should delete tasks', async () => {
    prisma.task.deleteMany.mockResolvedValueOnce({ count: 2 });

    const res = await request(app)
      .post('/api/tasks/bulk/delete')
      .send({ ids: [1, 2] })
      .expect(200);

    expect(res.body).toEqual({ success: true, deleted: 2 });
  });

  it('POST /api/tasks/filter should return filtered tasks', async () => {
    const criteria = [{ field: 'status', operator: 'equals', value: 'pending' }];
    mockBuildFilterWhere.mockReturnValueOnce({ status: 'pending' });
    prisma.task.findMany.mockResolvedValueOnce([{ id: 1, title: 'Pending' }]);

    const res = await request(app)
      .post('/api/tasks/filter')
      .send({ criteria })
      .expect(200);

    expect(mockBuildFilterWhere).toHaveBeenCalledWith(criteria, 1);
    expect(res.body).toHaveLength(1);
  });

  it('POST /api/tasks/filter should return 400 when filter builder throws statusCode 400', async () => {
    const err = Object.assign(new Error('Invalid filter criteria'), { statusCode: 400 });
    mockBuildFilterWhere.mockImplementationOnce(() => {
      throw err;
    });

    const res = await request(app)
      .post('/api/tasks/filter')
      .send({ criteria: [{ field: 'status', operator: 'equals', value: 'x' }] })
      .expect(400);

    expect(res.body).toEqual({ error: 'Invalid filter criteria' });
  });

  it('POST /api/tasks/:id/dependencies should add dependency', async () => {
    mockAddDependency.mockResolvedValueOnce({ id: 1, taskId: 5, dependsOnTaskId: 2 });

    const res = await request(app)
      .post('/api/tasks/5/dependencies')
      .send({ dependsOnTaskId: 2, type: 'finish-to-start' })
      .expect(201);

    expect(mockAddDependency).toHaveBeenCalledWith(5, 2, 'finish-to-start', 1);
    expect(res.body.id).toBe(1);
  });

  it('GET /api/tasks/:id/dependencies should return dependencies and dependents', async () => {
    prisma.task.findUnique.mockResolvedValueOnce({ id: 5 });
    mockGetDependencies.mockResolvedValueOnce([
      { id: 1, type: 'finish-to-start', createdAt: new Date(), dependsOnTask: { id: 2, title: 'B' } },
    ]);
    mockGetDependents.mockResolvedValueOnce([
      { id: 2, type: 'finish-to-start', createdAt: new Date(), task: { id: 8, title: 'C' } },
    ]);

    const res = await request(app).get('/api/tasks/5/dependencies').expect(200);

    expect(res.body.taskId).toBe(5);
    expect(res.body.dependencies).toHaveLength(1);
    expect(res.body.dependents).toHaveLength(1);
  });

  it('DELETE /api/tasks/:id/dependencies/:depId should remove dependency', async () => {
    mockRemoveDependency.mockResolvedValueOnce({ success: true, message: 'Dependency removed' });

    const res = await request(app).delete('/api/tasks/5/dependencies/1').expect(200);

    expect(mockRemoveDependency).toHaveBeenCalledWith(5, 1, 1);
    expect(res.body.success).toBe(true);
  });

  it('GET /api/tasks/:id/blocked-tasks should return blocked tasks', async () => {
    mockGetBlockedTasksByTask.mockResolvedValueOnce([{ id: 9, title: 'Blocked' }]);

    const res = await request(app).get('/api/tasks/5/blocked-tasks').expect(200);

    expect(res.body).toEqual({ taskId: 5, blockedTasks: [{ id: 9, title: 'Blocked' }] });
  });

  it('POST /api/tasks/critical-path should calculate critical path with empty body', async () => {
    mockCalculateCriticalPath.mockResolvedValueOnce({ criticalPath: [], totalDuration: 0 });

    const res = await request(app).post('/api/tasks/critical-path').send({}).expect(200);

    expect(mockCalculateCriticalPath).toHaveBeenCalledWith(null);
    expect(res.body.totalDuration).toBe(0);
  });

  it('POST /api/tasks/critical-path should return 400 for invalid taskIds type', async () => {
    const res = await request(app)
      .post('/api/tasks/critical-path')
      .send({ taskIds: 'invalid' })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/tasks/:id/comments should add comment', async () => {
    const created = { id: 1, taskId: 5, content: 'Great progress!' };
    mockAddComment.mockResolvedValueOnce(created);

    const res = await request(app)
      .post('/api/tasks/5/comments')
      .send({ content: 'Great progress!', mentions: [2] })
      .expect(201);

    expect(mockAddComment).toHaveBeenCalledWith(5, 'Great progress!', [2], expect.objectContaining({ id: 1 }));
    expect(res.body.id).toBe(1);
  });

  it('POST /api/tasks/:id/comments should return 404 when task not found', async () => {
    mockAddComment.mockResolvedValueOnce(null);

    await request(app)
      .post('/api/tasks/5/comments')
      .send({ content: 'Missing task' })
      .expect(404);
  });

  it('GET /api/tasks/:id/comments should return paginated comments', async () => {
    prisma.task.findUnique.mockResolvedValueOnce({ id: 5 });
    prisma.comment.findMany.mockResolvedValueOnce([
      { id: 1, taskId: 5, content: 'c1', mentions: '[2]' },
    ]);
    prisma.comment.count.mockResolvedValueOnce(1);

    const res = await request(app).get('/api/tasks/5/comments').expect(200);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].mentions).toEqual([2]);
    expect(res.body.pagination.total).toBe(1);
  });
});
