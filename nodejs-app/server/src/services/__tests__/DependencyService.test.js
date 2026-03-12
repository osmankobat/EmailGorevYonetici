/**
 * Unit tests for DependencyService
 * Feature: advanced-task-manager-improvements
 * Task 2.6: DependencyService sınıfı oluştur
 */

import { jest } from '@jest/globals';

const mockPrisma = {
  task: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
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
};

jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: mockPrisma,
}));

const { default: prisma } = await import('../../lib/prisma.js');
const { default: DependencyService } = await import('../DependencyService.js');

describe('DependencyService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('addDependency', () => {
    it('should add a dependency successfully', async () => {
      const mockTask = { id: 1, title: 'Task 1', status: 'pending' };
      const mockDependsOnTask = { id: 2, title: 'Task 2', status: 'completed' };
      const mockDependency = {
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        createdAt: new Date(),
        task: mockTask,
        dependsOnTask: mockDependsOnTask,
      };

      prisma.task.findUnique
        .mockResolvedValueOnce(mockTask)
        .mockResolvedValueOnce(mockDependsOnTask);
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      prisma.taskDependency.create.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      const result = await DependencyService.addDependency(1, 2, 'finish-to-start', 1);

      expect(result).toEqual(mockDependency);
      expect(prisma.taskDependency.create).toHaveBeenCalledWith({
        data: {
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
        },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              status: true,
            },
          },
          dependsOnTask: {
            select: {
              id: true,
              title: true,
              status: true,
            },
          },
        },
      });
    });

    it('should throw error when task not found', async () => {
      prisma.task.findUnique.mockResolvedValueOnce(null);

      await expect(
        DependencyService.addDependency(999, 2, 'finish-to-start', 1)
      ).rejects.toThrow('Task not found');
    });

    it('should throw error when dependency task not found', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce(null);

      await expect(
        DependencyService.addDependency(1, 999, 'finish-to-start', 1)
      ).rejects.toThrow('Dependency task not found');
    });

    it('should throw error when dependency already exists', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });
      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
      });

      await expect(
        DependencyService.addDependency(1, 2, 'finish-to-start', 1)
      ).rejects.toThrow('Dependency already exists');
    });

    it('should throw error for invalid dependency type', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });

      await expect(
        DependencyService.addDependency(1, 2, 'invalid-type', 1)
      ).rejects.toThrow('Invalid dependency type');
    });

    it('should throw error when circular dependency detected', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ id: 1, title: 'Task 1' })
        .mockResolvedValueOnce({ id: 2, title: 'Task 2' });
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      // Task 2 already depends on Task 1
      prisma.taskDependency.findMany.mockResolvedValue([
        { taskId: 2, dependsOnTaskId: 1 },
      ]);

      await expect(
        DependencyService.addDependency(1, 2, 'finish-to-start', 1)
      ).rejects.toThrow('circular dependency');
    });
  });

  describe('removeDependency', () => {
    it('should remove a dependency successfully', async () => {
      const mockTask = { id: 1, title: 'Task 1' };
      const mockDependency = {
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' },
      };

      prisma.task.findUnique.mockResolvedValue(mockTask);
      prisma.taskDependency.findUnique.mockResolvedValue(mockDependency);
      prisma.taskDependency.delete.mockResolvedValue(mockDependency);
      prisma.activity.create.mockResolvedValue({});

      const result = await DependencyService.removeDependency(1, 1, 1);

      expect(result).toEqual({ success: true, message: 'Dependency removed' });
      expect(prisma.taskDependency.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should throw error when task not found', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      await expect(
        DependencyService.removeDependency(999, 1, 1)
      ).rejects.toThrow('Task not found');
    });

    it('should throw error when dependency not found', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1, title: 'Task 1' });
      prisma.taskDependency.findUnique.mockResolvedValue(null);

      await expect(
        DependencyService.removeDependency(1, 999, 1)
      ).rejects.toThrow('Dependency not found');
    });

    it('should throw error when dependency does not belong to task', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1, title: 'Task 1' });
      prisma.taskDependency.findUnique.mockResolvedValue({
        id: 1,
        taskId: 2, // Different task
        dependsOnTaskId: 3,
        dependsOnTask: { id: 3, title: 'Task 3' },
      });

      await expect(
        DependencyService.removeDependency(1, 1, 1)
      ).rejects.toThrow('does not belong to this task');
    });
  });

  describe('getDependencies', () => {
    it('should get all dependencies for a task', async () => {
      const mockDependencies = [
        {
          id: 1,
          taskId: 1,
          dependsOnTaskId: 2,
          type: 'finish-to-start',
          dependsOnTask: {
            id: 2,
            title: 'Task 2',
            status: 'completed',
            priority: 'high',
            dueDate: new Date(),
            estimatedHours: 5,
          },
        },
      ];

      prisma.taskDependency.findMany.mockResolvedValue(mockDependencies);

      const result = await DependencyService.getDependencies(1);

      expect(result).toEqual(mockDependencies);
      expect(prisma.taskDependency.findMany).toHaveBeenCalledWith({
        where: { taskId: 1 },
        include: {
          dependsOnTask: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
              estimatedHours: true,
            },
          },
        },
      });
    });
  });

  describe('getDependents', () => {
    it('should get all dependents for a task', async () => {
      const mockDependents = [
        {
          id: 1,
          taskId: 3,
          dependsOnTaskId: 1,
          type: 'finish-to-start',
          task: {
            id: 3,
            title: 'Task 3',
            status: 'pending',
            priority: 'medium',
            dueDate: new Date(),
            estimatedHours: 3,
          },
        },
      ];

      prisma.taskDependency.findMany.mockResolvedValue(mockDependents);

      const result = await DependencyService.getDependents(1);

      expect(result).toEqual(mockDependents);
      expect(prisma.taskDependency.findMany).toHaveBeenCalledWith({
        where: { dependsOnTaskId: 1 },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
              estimatedHours: true,
            },
          },
        },
      });
    });
  });

  describe('wouldCreateCycle', () => {
    it('should detect self-dependency', async () => {
      const result = await DependencyService.wouldCreateCycle(1, 1);
      expect(result).toBe(true);
    });

    it('should detect direct cycle', async () => {
      // Task 2 already depends on Task 1
      prisma.taskDependency.findMany.mockResolvedValue([
        { taskId: 2, dependsOnTaskId: 1 },
      ]);

      const result = await DependencyService.wouldCreateCycle(1, 2);
      expect(result).toBe(true);
    });

    it('should allow valid dependency', async () => {
      prisma.taskDependency.findMany.mockResolvedValue([]);

      const result = await DependencyService.wouldCreateCycle(1, 2);
      expect(result).toBe(false);
    });
  });

  describe('getBlockedTasksByTask', () => {
    it('should throw error when task not found', async () => {
      prisma.task.findUnique.mockResolvedValue(null);

      await expect(
        DependencyService.getBlockedTasksByTask(999)
      ).rejects.toThrow('Task not found');
    });

    it('should return empty array when no blocked tasks', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1, title: 'Task 1' });
      prisma.taskDependency.findMany.mockResolvedValue([]);

      const result = await DependencyService.getBlockedTasksByTask(1);

      expect(result).toEqual([]);
    });
  });

  describe('canCompleteTask', () => {
    it('should return true when no incomplete dependencies', async () => {
      prisma.taskDependency.findMany.mockResolvedValue([
        {
          dependsOnTask: { id: 2, title: 'Task 2', status: 'completed' },
        },
      ]);

      const result = await DependencyService.canCompleteTask(1);

      expect(result.canComplete).toBe(true);
      expect(result.blockedBy).toEqual([]);
    });

    it('should return false when has incomplete dependencies', async () => {
      const incompleteDep = { id: 2, title: 'Task 2', status: 'pending' };
      prisma.taskDependency.findMany.mockResolvedValue([
        { dependsOnTask: incompleteDep },
      ]);

      const result = await DependencyService.canCompleteTask(1);

      expect(result.canComplete).toBe(false);
      expect(result.blockedBy).toEqual([incompleteDep]);
    });

    it('should return true when task has no dependencies', async () => {
      prisma.taskDependency.findMany.mockResolvedValue([]);

      const result = await DependencyService.canCompleteTask(1);

      expect(result.canComplete).toBe(true);
      expect(result.blockedBy).toEqual([]);
    });

    it('should return false when multiple dependencies are incomplete', async () => {
      const incompleteDeps = [
        { dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' } },
        { dependsOnTask: { id: 3, title: 'Task 3', status: 'in_progress' } },
      ];
      prisma.taskDependency.findMany.mockResolvedValue(incompleteDeps);

      const result = await DependencyService.canCompleteTask(1);

      expect(result.canComplete).toBe(false);
      expect(result.blockedBy).toHaveLength(2);
    });
  });

  describe('getBlockedTasks', () => {
    it('should return empty array when no dependencies exist', async () => {
      prisma.taskDependency.findMany.mockResolvedValue([]);

      const result = await DependencyService.getBlockedTasks();

      expect(result).toEqual([]);
    });

    it('should return blocked tasks with incomplete dependencies', async () => {
      const mockDependencies = [
        {
          taskId: 1,
          task: { id: 1, title: 'Task 1', status: 'pending' },
          dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' },
        },
      ];
      prisma.taskDependency.findMany.mockResolvedValue(mockDependencies);

      const result = await DependencyService.getBlockedTasks();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(1);
      expect(result[0].isBlocked).toBe(true);
      expect(result[0].blockedBy).toHaveLength(1);
      expect(result[0].blockedBy[0].id).toBe(2);
    });

    it('should not return tasks with all dependencies completed', async () => {
      const mockDependencies = [
        {
          taskId: 1,
          task: { id: 1, title: 'Task 1', status: 'pending' },
          dependsOnTask: { id: 2, title: 'Task 2', status: 'completed' },
        },
      ];
      prisma.taskDependency.findMany.mockResolvedValue(mockDependencies);

      const result = await DependencyService.getBlockedTasks();

      expect(result).toEqual([]);
    });

    it('should not return completed tasks even if dependencies are incomplete', async () => {
      const mockDependencies = [
        {
          taskId: 1,
          task: { id: 1, title: 'Task 1', status: 'completed' },
          dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' },
        },
      ];
      prisma.taskDependency.findMany.mockResolvedValue(mockDependencies);

      const result = await DependencyService.getBlockedTasks();

      expect(result).toEqual([]);
    });

    it('should filter blocked tasks for specific taskId', async () => {
      const mockDependencies = [
        {
          taskId: 1,
          task: { id: 1, title: 'Task 1', status: 'pending' },
          dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' },
        },
      ];
      prisma.taskDependency.findMany.mockResolvedValue(mockDependencies);

      const result = await DependencyService.getBlockedTasks(1);

      expect(result).toHaveLength(1);
      expect(prisma.taskDependency.findMany).toHaveBeenCalledWith({
        where: { taskId: 1 },
        include: expect.any(Object),
      });
    });

    it('should handle multiple dependencies for same task', async () => {
      const mockDependencies = [
        {
          taskId: 1,
          task: { id: 1, title: 'Task 1', status: 'pending' },
          dependsOnTask: { id: 2, title: 'Task 2', status: 'pending' },
        },
        {
          taskId: 1,
          task: { id: 1, title: 'Task 1', status: 'pending' },
          dependsOnTask: { id: 3, title: 'Task 3', status: 'completed' },
        },
      ];
      prisma.taskDependency.findMany.mockResolvedValue(mockDependencies);

      const result = await DependencyService.getBlockedTasks();

      expect(result).toHaveLength(1);
      expect(result[0].blockedBy).toHaveLength(1);
      expect(result[0].blockedBy[0].id).toBe(2);
    });
  });

  describe('calculateCriticalPath', () => {
    it('should return empty path when no tasks provided', async () => {
      prisma.task.findMany.mockResolvedValue([]);

      const result = await DependencyService.calculateCriticalPath();

      expect(result.criticalPath).toEqual([]);
      expect(result.totalDuration).toBe(0);
    });

    it('should calculate critical path for single task', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          estimatedHours: 5,
          dueDate: new Date(),
          dependencies: [],
        },
      ];
      prisma.task.findMany.mockResolvedValue(mockTasks);

      const result = await DependencyService.calculateCriticalPath();

      expect(result.criticalPath).toHaveLength(1);
      expect(result.criticalPath[0].id).toBe(1);
      expect(result.totalDuration).toBe(5);
    });

    it('should calculate critical path for linear dependency chain', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          estimatedHours: 3,
          dueDate: new Date(),
          dependencies: [],
        },
        {
          id: 2,
          title: 'Task 2',
          status: 'pending',
          estimatedHours: 5,
          dueDate: new Date(),
          dependencies: [{ dependsOnTaskId: 1, type: 'finish-to-start' }],
        },
        {
          id: 3,
          title: 'Task 3',
          status: 'pending',
          estimatedHours: 2,
          dueDate: new Date(),
          dependencies: [{ dependsOnTaskId: 2, type: 'finish-to-start' }],
        },
      ];
      prisma.task.findMany.mockResolvedValue(mockTasks);

      const result = await DependencyService.calculateCriticalPath();

      expect(result.criticalPath).toHaveLength(3);
      expect(result.criticalPath[0].id).toBe(1);
      expect(result.criticalPath[1].id).toBe(2);
      expect(result.criticalPath[2].id).toBe(3);
      expect(result.totalDuration).toBe(10); // 3 + 5 + 2
    });

    it('should find longest path in branching dependencies', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          estimatedHours: 2,
          dueDate: new Date(),
          dependencies: [],
        },
        {
          id: 2,
          title: 'Task 2',
          status: 'pending',
          estimatedHours: 5,
          dueDate: new Date(),
          dependencies: [{ dependsOnTaskId: 1, type: 'finish-to-start' }],
        },
        {
          id: 3,
          title: 'Task 3',
          status: 'pending',
          estimatedHours: 3,
          dueDate: new Date(),
          dependencies: [{ dependsOnTaskId: 1, type: 'finish-to-start' }],
        },
        {
          id: 4,
          title: 'Task 4',
          status: 'pending',
          estimatedHours: 1,
          dueDate: new Date(),
          dependencies: [
            { dependsOnTaskId: 2, type: 'finish-to-start' },
            { dependsOnTaskId: 3, type: 'finish-to-start' },
          ],
        },
      ];
      prisma.task.findMany.mockResolvedValue(mockTasks);

      const result = await DependencyService.calculateCriticalPath();

      // Critical path should be 1 -> 2 -> 4 (2 + 5 + 1 = 8)
      // Not 1 -> 3 -> 4 (2 + 3 + 1 = 6)
      expect(result.totalDuration).toBe(8);
      expect(result.criticalPath).toContainEqual(
        expect.objectContaining({ id: 1 })
      );
      expect(result.criticalPath).toContainEqual(
        expect.objectContaining({ id: 2 })
      );
      expect(result.criticalPath).toContainEqual(
        expect.objectContaining({ id: 4 })
      );
    });

    it('should use default 1 hour for tasks without estimatedHours', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          estimatedHours: null,
          dueDate: new Date(),
          dependencies: [],
        },
      ];
      prisma.task.findMany.mockResolvedValue(mockTasks);

      const result = await DependencyService.calculateCriticalPath();

      expect(result.totalDuration).toBe(1);
      expect(result.criticalPath[0].estimatedHours).toBe(1);
    });

    it('should filter by taskIds when provided', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          estimatedHours: 3,
          dueDate: new Date(),
          dependencies: [],
        },
      ];
      prisma.task.findMany.mockResolvedValue(mockTasks);

      await DependencyService.calculateCriticalPath([1, 2, 3]);

      expect(prisma.task.findMany).toHaveBeenCalledWith({
        where: { id: { in: [1, 2, 3] } },
        select: expect.any(Object),
      });
    });

    it('should identify start and end nodes', async () => {
      const mockTasks = [
        {
          id: 1,
          title: 'Task 1',
          status: 'pending',
          estimatedHours: 2,
          dueDate: new Date(),
          dependencies: [],
        },
        {
          id: 2,
          title: 'Task 2',
          status: 'pending',
          estimatedHours: 3,
          dueDate: new Date(),
          dependencies: [{ dependsOnTaskId: 1, type: 'finish-to-start' }],
        },
      ];
      prisma.task.findMany.mockResolvedValue(mockTasks);

      const result = await DependencyService.calculateCriticalPath();

      expect(result.startNodes).toHaveLength(1);
      expect(result.startNodes[0].id).toBe(1);
      expect(result.endNodes).toHaveLength(1);
      expect(result.endNodes[0].id).toBe(2);
    });
  });

  describe('wouldCreateCycle - advanced cases', () => {
    it('should detect indirect cycle (A->B->C, trying C->A)', async () => {
      // Existing graph: 1 -> 2 -> 3 (task depends on dependsOnTaskId)
      // Trying to add: 3 -> 1 should create a cycle.
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([{ dependsOnTaskId: 2 }]) // deps of task 1
        .mockResolvedValueOnce([{ dependsOnTaskId: 3 }]) // dfs deps of task 2
        .mockResolvedValueOnce([]) // dfs deps of task 3
        .mockResolvedValueOnce([{ dependsOnTaskId: 2 }]) // checkPath deps of task 1
        .mockResolvedValueOnce([{ dependsOnTaskId: 3 }]); // checkPath deps of task 2

      const result = await DependencyService.wouldCreateCycle(3, 1);
      expect(result).toBe(true);
    });

    it('should allow valid dependency in complex graph', async () => {
      // Task 1 and Task 2 are independent
      // Adding Task 3 -> Task 1 should be allowed
      prisma.taskDependency.findMany
        .mockResolvedValueOnce([]) // Task 1 has no dependencies
        .mockResolvedValueOnce([]); // Task 3 has no path to Task 1

      const result = await DependencyService.wouldCreateCycle(3, 1);
      expect(result).toBe(false);
    });
  });

  describe('getBlockedTasksByTask - advanced cases', () => {
    it('should find recursively blocked tasks', async () => {
      // Task 1 is incomplete
      // Task 2 depends on Task 1 (blocked)
      // Task 3 depends on Task 2 (also blocked)
      prisma.task.findUnique.mockResolvedValue({ id: 1, title: 'Task 1' });

      // First call: get dependents of Task 1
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
              dueDate: new Date(),
            },
          },
        ])
        // Second call: check all dependencies of Task 2
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: { id: 1, status: 'pending' },
          },
        ])
        // Third call: get dependents of Task 2
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 2,
            task: {
              id: 3,
              title: 'Task 3',
              status: 'pending',
              priority: 'medium',
              dueDate: new Date(),
            },
          },
        ])
        // Fourth call: check all dependencies of Task 3
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 2,
            dependsOnTask: { id: 2, status: 'pending' },
          },
        ])
        // Fifth call: get dependents of Task 3 (none)
        .mockResolvedValueOnce([]);

      const result = await DependencyService.getBlockedTasksByTask(1);

      expect(result.length).toBeGreaterThan(0);
      expect(result.some((t) => t.id === 2)).toBe(true);
    });

    it('should not include completed tasks in blocked list', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1, title: 'Task 1' });

      prisma.taskDependency.findMany
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            task: {
              id: 2,
              title: 'Task 2',
              status: 'completed', // Already completed
              priority: 'high',
              dueDate: new Date(),
            },
          },
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: { id: 1, status: 'pending' },
          },
        ])
        .mockResolvedValueOnce([]);

      const result = await DependencyService.getBlockedTasksByTask(1);

      expect(result).toEqual([]);
    });

    it('should remove duplicate tasks from result', async () => {
      prisma.task.findUnique.mockResolvedValue({ id: 1, title: 'Task 1' });

      // Task 2 depends on Task 1
      // Task 3 depends on both Task 1 and Task 2
      // Task 3 should appear only once in the result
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
              dueDate: new Date(),
            },
          },
          {
            taskId: 3,
            dependsOnTaskId: 1,
            task: {
              id: 3,
              title: 'Task 3',
              status: 'pending',
              priority: 'medium',
              dueDate: new Date(),
            },
          },
        ])
        .mockResolvedValueOnce([
          {
            taskId: 2,
            dependsOnTaskId: 1,
            dependsOnTask: { id: 1, status: 'pending' },
          },
        ])
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 2,
            task: {
              id: 3,
              title: 'Task 3',
              status: 'pending',
              priority: 'medium',
              dueDate: new Date(),
            },
          },
        ])
        .mockResolvedValueOnce([
          {
            taskId: 3,
            dependsOnTaskId: 1,
            dependsOnTask: { id: 1, status: 'pending' },
          },
          {
            taskId: 3,
            dependsOnTaskId: 2,
            dependsOnTask: { id: 2, status: 'pending' },
          },
        ])
        .mockResolvedValueOnce([]);

      const result = await DependencyService.getBlockedTasksByTask(1);

      // Task 3 should appear only once even though it's found through multiple paths
      const task3Count = result.filter((t) => t.id === 3).length;
      expect(task3Count).toBeLessThanOrEqual(1);
    });
  });

  describe('edge cases and error handling', () => {
    it('addDependency should handle missing taskId', async () => {
      await expect(
        DependencyService.addDependency(null, 2, 'finish-to-start', 1)
      ).rejects.toThrow('Both taskId and dependsOnTaskId are required');
    });

    it('addDependency should handle missing dependsOnTaskId', async () => {
      await expect(
        DependencyService.addDependency(1, null, 'finish-to-start', 1)
      ).rejects.toThrow('Both taskId and dependsOnTaskId are required');
    });

    it('addDependency should use default type when not provided', async () => {
      const mockTask = { id: 1, title: 'Task 1', status: 'pending' };
      const mockDependsOnTask = { id: 2, title: 'Task 2', status: 'completed' };

      prisma.task.findUnique
        .mockResolvedValueOnce(mockTask)
        .mockResolvedValueOnce(mockDependsOnTask);
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      prisma.taskDependency.create.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        task: mockTask,
        dependsOnTask: mockDependsOnTask,
      });
      prisma.activity.create.mockResolvedValue({});

      await DependencyService.addDependency(1, 2, null, 1);

      expect(prisma.taskDependency.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'finish-to-start',
          }),
        })
      );
    });

    it('addDependency should work without userId (no activity logging)', async () => {
      const mockTask = { id: 1, title: 'Task 1', status: 'pending' };
      const mockDependsOnTask = { id: 2, title: 'Task 2', status: 'completed' };

      prisma.task.findUnique
        .mockResolvedValueOnce(mockTask)
        .mockResolvedValueOnce(mockDependsOnTask);
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      prisma.taskDependency.create.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        task: mockTask,
        dependsOnTask: mockDependsOnTask,
      });

      await DependencyService.addDependency(1, 2, 'finish-to-start');

      expect(prisma.activity.create).not.toHaveBeenCalled();
    });

    it('removeDependency should handle missing taskId', async () => {
      await expect(
        DependencyService.removeDependency(null, 1, 1)
      ).rejects.toThrow('Both taskId and depId are required');
    });

    it('removeDependency should handle missing depId', async () => {
      await expect(
        DependencyService.removeDependency(1, null, 1)
      ).rejects.toThrow('Both taskId and depId are required');
    });

    it('removeDependency should work without userId (no activity logging)', async () => {
      const mockTask = { id: 1, title: 'Task 1' };
      const mockDependency = {
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' },
      };

      prisma.task.findUnique.mockResolvedValue(mockTask);
      prisma.taskDependency.findUnique.mockResolvedValue(mockDependency);
      prisma.taskDependency.delete.mockResolvedValue(mockDependency);

      await DependencyService.removeDependency(1, 1);

      expect(prisma.activity.create).not.toHaveBeenCalled();
    });

    it('should handle activity logging failure gracefully in addDependency', async () => {
      const mockTask = { id: 1, title: 'Task 1', status: 'pending' };
      const mockDependsOnTask = { id: 2, title: 'Task 2', status: 'completed' };
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();

      prisma.task.findUnique
        .mockResolvedValueOnce(mockTask)
        .mockResolvedValueOnce(mockDependsOnTask);
      prisma.taskDependency.findUnique.mockResolvedValue(null);
      prisma.taskDependency.findMany.mockResolvedValue([]);
      prisma.taskDependency.create.mockResolvedValue({
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        task: mockTask,
        dependsOnTask: mockDependsOnTask,
      });
      prisma.activity.create.mockRejectedValue(new Error('Activity log failed'));

      const result = await DependencyService.addDependency(1, 2, 'finish-to-start', 1);

      expect(result).toBeDefined();
      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });

    it('should handle activity logging failure gracefully in removeDependency', async () => {
      const mockTask = { id: 1, title: 'Task 1' };
      const mockDependency = {
        id: 1,
        taskId: 1,
        dependsOnTaskId: 2,
        type: 'finish-to-start',
        dependsOnTask: { id: 2, title: 'Task 2' },
      };
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();

      prisma.task.findUnique.mockResolvedValue(mockTask);
      prisma.taskDependency.findUnique.mockResolvedValue(mockDependency);
      prisma.taskDependency.delete.mockResolvedValue(mockDependency);
      prisma.activity.create.mockRejectedValue(new Error('Activity log failed'));

      const result = await DependencyService.removeDependency(1, 1, 1);

      expect(result.success).toBe(true);
      expect(consoleErrorSpy).toHaveBeenCalled();
      consoleErrorSpy.mockRestore();
    });
  });
});
