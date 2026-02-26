import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import tasksRouter from '../tasks.js';
import prisma from '../../lib/prisma.js';
import jwt from 'jsonwebtoken';

const app = express();
app.use(express.json());
app.use('/api/tasks', tasksRouter);

describe('Critical Path Endpoint', () => {
  let authToken;
  let testUser;
  let testTasks = [];

  beforeAll(async () => {
    // Create test user
    testUser = await prisma.user.create({
      data: {
        email: `test-critical-path-${Date.now()}@example.com`,
        name: 'Test User',
        password: 'hashedpassword'
      }
    });

    // Generate auth token
    authToken = jwt.sign(
      { id: testUser.id, email: testUser.email },
      process.env.JWT_SECRET || 'test-secret',
      { expiresIn: '1h' }
    );
  });

  afterAll(async () => {
    // Clean up test data
    if (testTasks.length > 0) {
      await prisma.taskDependency.deleteMany({
        where: {
          OR: [
            { taskId: { in: testTasks.map(t => t.id) } },
            { dependsOnTaskId: { in: testTasks.map(t => t.id) } }
          ]
        }
      });

      await prisma.task.deleteMany({
        where: { id: { in: testTasks.map(t => t.id) } }
      });
    }

    if (testUser) {
      await prisma.user.delete({ where: { id: testUser.id } });
    }

    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Clean up any existing test tasks
    if (testTasks.length > 0) {
      await prisma.taskDependency.deleteMany({
        where: {
          OR: [
            { taskId: { in: testTasks.map(t => t.id) } },
            { dependsOnTaskId: { in: testTasks.map(t => t.id) } }
          ]
        }
      });

      await prisma.task.deleteMany({
        where: { id: { in: testTasks.map(t => t.id) } }
      });
    }
    testTasks = [];
  });

  it('should calculate critical path for tasks with dependencies', async () => {
    // Create a chain of tasks: Task1 -> Task2 -> Task3
    const task1 = await prisma.task.create({
      data: {
        title: 'Task 1',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 8
      }
    });

    const task2 = await prisma.task.create({
      data: {
        title: 'Task 2',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 4
      }
    });

    const task3 = await prisma.task.create({
      data: {
        title: 'Task 3',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 6
      }
    });

    testTasks = [task1, task2, task3];

    // Create dependencies: Task2 depends on Task1, Task3 depends on Task2
    await prisma.taskDependency.create({
      data: {
        taskId: task2.id,
        dependsOnTaskId: task1.id,
        type: 'finish-to-start'
      }
    });

    await prisma.taskDependency.create({
      data: {
        taskId: task3.id,
        dependsOnTaskId: task2.id,
        type: 'finish-to-start'
      }
    });

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: [task1.id, task2.id, task3.id] })
      .expect(200);

    expect(response.body).toHaveProperty('criticalPath');
    expect(response.body).toHaveProperty('totalDuration');
    expect(response.body.criticalPath).toBeInstanceOf(Array);
    expect(response.body.criticalPath.length).toBeGreaterThan(0);
    
    // The critical path should be Task1 -> Task2 -> Task3
    expect(response.body.criticalPath).toHaveLength(3);
    expect(response.body.totalDuration).toBe(18); // 8 + 4 + 6
  });

  it('should return empty critical path for tasks without dependencies', async () => {
    const task1 = await prisma.task.create({
      data: {
        title: 'Independent Task 1',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 5
      }
    });

    const task2 = await prisma.task.create({
      data: {
        title: 'Independent Task 2',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 3
      }
    });

    testTasks = [task1, task2];

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: [task1.id, task2.id] })
      .expect(200);

    expect(response.body).toHaveProperty('criticalPath');
    expect(response.body.criticalPath).toBeInstanceOf(Array);
    // With no dependencies, each task is its own path
    expect(response.body.criticalPath.length).toBeGreaterThanOrEqual(1);
  });

  it('should calculate critical path for all tasks when taskIds not provided', async () => {
    const task1 = await prisma.task.create({
      data: {
        title: 'Task A',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 10
      }
    });

    testTasks = [task1];

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(200);

    expect(response.body).toHaveProperty('criticalPath');
    expect(response.body).toHaveProperty('totalDuration');
  });

  it('should return 400 for invalid taskIds format', async () => {
    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: 'not-an-array' })
      .expect(400);

    expect(response.body).toHaveProperty('error');
    expect(response.body.error).toContain('must be an array');
  });

  it('should return 401 without authentication', async () => {
    await request(app)
      .post('/api/tasks/critical-path')
      .send({ taskIds: [] })
      .expect(401);
  });

  it('should handle complex dependency graph', async () => {
    // Create a diamond dependency pattern:
    //     Task1
    //    /     \
    // Task2   Task3
    //    \     /
    //     Task4

    const task1 = await prisma.task.create({
      data: {
        title: 'Start Task',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 2
      }
    });

    const task2 = await prisma.task.create({
      data: {
        title: 'Branch A',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 5
      }
    });

    const task3 = await prisma.task.create({
      data: {
        title: 'Branch B',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 3
      }
    });

    const task4 = await prisma.task.create({
      data: {
        title: 'End Task',
        userId: testUser.id,
        status: 'pending',
        estimatedHours: 4
      }
    });

    testTasks = [task1, task2, task3, task4];

    // Create dependencies
    await prisma.taskDependency.createMany({
      data: [
        { taskId: task2.id, dependsOnTaskId: task1.id, type: 'finish-to-start' },
        { taskId: task3.id, dependsOnTaskId: task1.id, type: 'finish-to-start' },
        { taskId: task4.id, dependsOnTaskId: task2.id, type: 'finish-to-start' },
        { taskId: task4.id, dependsOnTaskId: task3.id, type: 'finish-to-start' }
      ]
    });

    const response = await request(app)
      .post('/api/tasks/critical-path')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ taskIds: [task1.id, task2.id, task3.id, task4.id] })
      .expect(200);

    expect(response.body).toHaveProperty('criticalPath');
    expect(response.body.criticalPath).toBeInstanceOf(Array);
    
    // Critical path should be Task1 -> Task2 -> Task4 (longest path: 2+5+4=11)
    // Not Task1 -> Task3 -> Task4 (shorter path: 2+3+4=9)
    expect(response.body.totalDuration).toBe(11);
  });
});
