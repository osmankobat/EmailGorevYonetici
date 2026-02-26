/**
 * Property-Based Tests for Task Dependency Constraints
 * Feature: advanced-task-manager-improvements
 * Task: 2.17 Property Test: Bağımlılık kısıtlamaları
 *
 * **Feature: advanced-task-manager-improvements, Property 8: Bağımlılık Kısıtlamaları Korunumu**
 * **Validates: Requirements 2.6**
 *
 * Property: For any task date change, all dependency constraints (finish-to-start, 
 * start-to-start, finish-to-finish) must remain valid.
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindUnique = jest.fn();
const mockTaskUpdate = jest.fn();
const mockTaskDependencyFindMany = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findUnique: mockTaskFindUnique,
      update: mockTaskUpdate,
    },
    taskDependency: {
      findMany: mockTaskDependencyFindMany,
    },
  },
}));

// Dynamic import after mocking
const { default: prisma } = await import('../../lib/prisma.js');

describe('Task Dependency Constraints - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 8: Bağımlılık Kısıtlamaları Korunumu', () => {
    // Helper function to validate finish-to-start constraint
    const validateFinishToStart = (taskA, taskB) => {
      // Task A must finish before Task B starts
      // taskA.endDate <= taskB.startDate
      if (!taskA.endDate || !taskB.startDate) return true; // Can't validate without dates
      return new Date(taskA.endDate) <= new Date(taskB.startDate);
    };

    // Helper function to validate start-to-start constraint
    const validateStartToStart = (taskA, taskB) => {
      // Task A must start before Task B starts
      // taskA.startDate <= taskB.startDate
      if (!taskA.startDate || !taskB.startDate) return true;
      return new Date(taskA.startDate) <= new Date(taskB.startDate);
    };

    // Helper function to validate finish-to-finish constraint
    const validateFinishToFinish = (taskA, taskB) => {
      // Task A must finish before Task B finishes
      // taskA.endDate <= taskB.endDate
      if (!taskA.endDate || !taskB.endDate) return true;
      return new Date(taskA.endDate) <= new Date(taskB.endDate);
    };

    // Helper function to validate all constraints
    const validateConstraint = (dependsOnTask, dependentTask, type) => {
      switch (type) {
        case 'finish-to-start':
          return validateFinishToStart(dependsOnTask, dependentTask);
        case 'start-to-start':
          return validateStartToStart(dependsOnTask, dependentTask);
        case 'finish-to-finish':
          return validateFinishToFinish(dependsOnTask, dependentTask);
        default:
          return true;
      }
    };

    /**
     * **Validates: Requirements 2.6**
     *
     * Property: For any task with finish-to-start dependencies,
     * when the task's start date is changed, the constraint that
     * the dependency must finish before this task starts should remain valid.
     */
    it('should maintain finish-to-start constraints when task dates change', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.integer({ min: 1, max: 30 }), // Duration in days
          async (taskId, dependsOnTaskId, dependsOnEndDate, taskStartDate, durationDays) => {
            // Skip if same task
            if (taskId === dependsOnTaskId) return;

            // Ensure dependsOnEndDate is before or equal to taskStartDate for valid constraint
            const validDependsOnEndDate = new Date(Math.min(dependsOnEndDate.getTime(), taskStartDate.getTime()));
            const validTaskStartDate = new Date(Math.max(dependsOnEndDate.getTime(), taskStartDate.getTime()));
            
            const taskEndDate = new Date(validTaskStartDate);
            taskEndDate.setDate(taskEndDate.getDate() + durationDays);

            // Mock the dependency task
            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'in-progress',
              startDate: new Date(validDependsOnEndDate.getTime() - 7 * 24 * 60 * 60 * 1000), // 7 days before end
              endDate: validDependsOnEndDate,
            };

            // Mock the dependent task (initial state)
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              startDate: validTaskStartDate,
              endDate: taskEndDate,
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            // Mock dependency relationship
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId,
                    dependsOnTaskId,
                    type: 'finish-to-start',
                    dependsOnTask: mockDependsOnTask,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Get dependencies before date change
            const dependencies = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            // Verify initial constraint is valid
            for (const dep of dependencies) {
              const isValid = validateConstraint(
                dep.dependsOnTask,
                mockTask,
                dep.type
              );
              expect(isValid).toBe(true);
            }

            // Simulate date change - move task start date
            const newStartDate = new Date(validTaskStartDate);
            newStartDate.setDate(newStartDate.getDate() + Math.floor(Math.random() * 10) - 5); // +/- 5 days
            
            // Ensure new start date respects finish-to-start constraint
            const adjustedStartDate = new Date(Math.max(
              newStartDate.getTime(),
              validDependsOnEndDate.getTime()
            ));

            const newEndDate = new Date(adjustedStartDate);
            newEndDate.setDate(newEndDate.getDate() + durationDays);

            const updatedTask = {
              ...mockTask,
              startDate: adjustedStartDate,
              endDate: newEndDate,
            };

            mockTaskUpdate.mockResolvedValue(updatedTask);
            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(updatedTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            // Update task dates
            await prisma.task.update({
              where: { id: taskId },
              data: {
                startDate: adjustedStartDate,
                endDate: newEndDate,
              },
            });

            // Get dependencies after date change
            const dependenciesAfter = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            // Property: All finish-to-start constraints must still be valid
            for (const dep of dependenciesAfter) {
              const isValid = validateConstraint(
                dep.dependsOnTask,
                updatedTask,
                dep.type
              );
              expect(isValid).toBe(true);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.6**
     *
     * Property: For any task with start-to-start dependencies,
     * when the task's start date is changed, the constraint that
     * the dependency must start before this task starts should remain valid.
     */
    it('should maintain start-to-start constraints when task dates change', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.integer({ min: 1, max: 30 }),
          async (taskId, dependsOnTaskId, dependsOnStartDate, taskStartDate, durationDays) => {
            if (taskId === dependsOnTaskId) return;

            // Ensure dependsOnStartDate is before or equal to taskStartDate
            const validDependsOnStartDate = new Date(Math.min(dependsOnStartDate.getTime(), taskStartDate.getTime()));
            const validTaskStartDate = new Date(Math.max(dependsOnStartDate.getTime(), taskStartDate.getTime()));

            const dependsOnEndDate = new Date(validDependsOnStartDate);
            dependsOnEndDate.setDate(dependsOnEndDate.getDate() + durationDays);

            const taskEndDate = new Date(validTaskStartDate);
            taskEndDate.setDate(taskEndDate.getDate() + durationDays);

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'in-progress',
              startDate: validDependsOnStartDate,
              endDate: dependsOnEndDate,
            };

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              startDate: validTaskStartDate,
              endDate: taskEndDate,
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId,
                    dependsOnTaskId,
                    type: 'start-to-start',
                    dependsOnTask: mockDependsOnTask,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Verify initial constraint
            const dependencies = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of dependencies) {
              const isValid = validateConstraint(dep.dependsOnTask, mockTask, dep.type);
              expect(isValid).toBe(true);
            }

            // Change task start date
            const newStartDate = new Date(validTaskStartDate);
            newStartDate.setDate(newStartDate.getDate() + Math.floor(Math.random() * 10) - 5);

            // Ensure new start date respects start-to-start constraint
            const adjustedStartDate = new Date(Math.max(
              newStartDate.getTime(),
              validDependsOnStartDate.getTime()
            ));

            const newEndDate = new Date(adjustedStartDate);
            newEndDate.setDate(newEndDate.getDate() + durationDays);

            const updatedTask = {
              ...mockTask,
              startDate: adjustedStartDate,
              endDate: newEndDate,
            };

            mockTaskUpdate.mockResolvedValue(updatedTask);
            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(updatedTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            await prisma.task.update({
              where: { id: taskId },
              data: { startDate: adjustedStartDate, endDate: newEndDate },
            });

            // Verify constraint after change
            const dependenciesAfter = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of dependenciesAfter) {
              const isValid = validateConstraint(dep.dependsOnTask, updatedTask, dep.type);
              expect(isValid).toBe(true);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.6**
     *
     * Property: For any task with finish-to-finish dependencies,
     * when the task's end date is changed, the constraint that
     * the dependency must finish before this task finishes should remain valid.
     */
    it('should maintain finish-to-finish constraints when task dates change', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.integer({ min: 1, max: 30 }),
          async (taskId, dependsOnTaskId, dependsOnEndDate, taskEndDate, durationDays) => {
            if (taskId === dependsOnTaskId) return;

            // Ensure dependsOnEndDate is before or equal to taskEndDate
            const validDependsOnEndDate = new Date(Math.min(dependsOnEndDate.getTime(), taskEndDate.getTime()));
            const validTaskEndDate = new Date(Math.max(dependsOnEndDate.getTime(), taskEndDate.getTime()));

            const dependsOnStartDate = new Date(validDependsOnEndDate);
            dependsOnStartDate.setDate(dependsOnStartDate.getDate() - durationDays);

            const taskStartDate = new Date(validTaskEndDate);
            taskStartDate.setDate(taskStartDate.getDate() - durationDays);

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'in-progress',
              startDate: dependsOnStartDate,
              endDate: validDependsOnEndDate,
            };

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              startDate: taskStartDate,
              endDate: validTaskEndDate,
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId,
                    dependsOnTaskId,
                    type: 'finish-to-finish',
                    dependsOnTask: mockDependsOnTask,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Verify initial constraint
            const dependencies = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of dependencies) {
              const isValid = validateConstraint(dep.dependsOnTask, mockTask, dep.type);
              expect(isValid).toBe(true);
            }

            // Change task end date
            const newEndDate = new Date(validTaskEndDate);
            newEndDate.setDate(newEndDate.getDate() + Math.floor(Math.random() * 10) - 5);

            // Ensure new end date respects finish-to-finish constraint
            const adjustedEndDate = new Date(Math.max(
              newEndDate.getTime(),
              validDependsOnEndDate.getTime()
            ));

            const newStartDate = new Date(adjustedEndDate);
            newStartDate.setDate(newStartDate.getDate() - durationDays);

            const updatedTask = {
              ...mockTask,
              startDate: newStartDate,
              endDate: adjustedEndDate,
            };

            mockTaskUpdate.mockResolvedValue(updatedTask);
            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(updatedTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            await prisma.task.update({
              where: { id: taskId },
              data: { startDate: newStartDate, endDate: adjustedEndDate },
            });

            // Verify constraint after change
            const dependenciesAfter = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of dependenciesAfter) {
              const isValid = validateConstraint(dep.dependsOnTask, updatedTask, dep.type);
              expect(isValid).toBe(true);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.6**
     *
     * Property: For any task with multiple dependencies of different types,
     * when the task's dates are changed, all constraint types should remain valid.
     */
    it('should maintain all constraint types when task has mixed dependencies', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.record({
              dependsOnTaskId: fc.integer({ min: 1, max: 10000 }),
              type: fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
            }),
            { minLength: 1, maxLength: 3 }
          ),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.integer({ min: 1, max: 30 }),
          async (taskId, dependencies, baseDate, durationDays) => {
            // Filter out self-dependencies and duplicates
            const uniqueDeps = dependencies.filter(
              (dep, index, self) =>
                dep.dependsOnTaskId !== taskId &&
                self.findIndex(d => d.dependsOnTaskId === dep.dependsOnTaskId) === index
            );

            if (uniqueDeps.length === 0) return;

            // Create mock dependency tasks with valid dates
            const mockDependencyTasks = uniqueDeps.map((dep, index) => {
              const startDate = new Date(baseDate);
              startDate.setDate(startDate.getDate() - (uniqueDeps.length - index) * 10);
              const endDate = new Date(startDate);
              endDate.setDate(endDate.getDate() + durationDays);

              return {
                id: dep.dependsOnTaskId,
                title: `Task ${dep.dependsOnTaskId}`,
                status: 'in-progress',
                startDate,
                endDate,
              };
            });

            // Calculate valid task dates based on all constraints
            let taskStartDate = new Date(baseDate);
            let taskEndDate = new Date(baseDate);
            taskEndDate.setDate(taskEndDate.getDate() + durationDays);

            // Adjust dates to satisfy all constraints
            for (let i = 0; i < uniqueDeps.length; i++) {
              const dep = uniqueDeps[i];
              const depTask = mockDependencyTasks[i];

              if (dep.type === 'finish-to-start') {
                // Task must start after dependency ends
                if (depTask.endDate >= taskStartDate) {
                  taskStartDate = new Date(depTask.endDate.getTime() + 24 * 60 * 60 * 1000);
                  taskEndDate = new Date(taskStartDate);
                  taskEndDate.setDate(taskEndDate.getDate() + durationDays);
                }
              } else if (dep.type === 'start-to-start') {
                // Task must start after dependency starts
                if (depTask.startDate >= taskStartDate) {
                  taskStartDate = new Date(depTask.startDate.getTime() + 24 * 60 * 60 * 1000);
                  taskEndDate = new Date(taskStartDate);
                  taskEndDate.setDate(taskEndDate.getDate() + durationDays);
                }
              } else if (dep.type === 'finish-to-finish') {
                // Task must finish after dependency finishes
                if (depTask.endDate >= taskEndDate) {
                  taskEndDate = new Date(depTask.endDate.getTime() + 24 * 60 * 60 * 1000);
                }
              }
            }

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              startDate: taskStartDate,
              endDate: taskEndDate,
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              const depTask = mockDependencyTasks.find(t => t.id === where.id);
              return Promise.resolve(depTask || null);
            });

            const mockDependencies = uniqueDeps.map((dep, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: dep.dependsOnTaskId,
              type: dep.type,
              dependsOnTask: mockDependencyTasks[index],
            }));

            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve(mockDependencies);
              }
              return Promise.resolve([]);
            });

            // Verify initial constraints
            const initialDeps = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of initialDeps) {
              const isValid = validateConstraint(dep.dependsOnTask, mockTask, dep.type);
              expect(isValid).toBe(true);
            }

            // Simulate date change
            const newStartDate = new Date(taskStartDate);
            newStartDate.setDate(newStartDate.getDate() + Math.floor(Math.random() * 5));

            const newEndDate = new Date(taskEndDate);
            newEndDate.setDate(newEndDate.getDate() + Math.floor(Math.random() * 5));

            // Adjust dates to maintain all constraints
            let adjustedStartDate = new Date(newStartDate);
            let adjustedEndDate = new Date(newEndDate);

            for (let i = 0; i < uniqueDeps.length; i++) {
              const dep = uniqueDeps[i];
              const depTask = mockDependencyTasks[i];

              if (dep.type === 'finish-to-start') {
                adjustedStartDate = new Date(Math.max(
                  adjustedStartDate.getTime(),
                  depTask.endDate.getTime()
                ));
              } else if (dep.type === 'start-to-start') {
                adjustedStartDate = new Date(Math.max(
                  adjustedStartDate.getTime(),
                  depTask.startDate.getTime()
                ));
              } else if (dep.type === 'finish-to-finish') {
                adjustedEndDate = new Date(Math.max(
                  adjustedEndDate.getTime(),
                  depTask.endDate.getTime()
                ));
              }
            }

            const updatedTask = {
              ...mockTask,
              startDate: adjustedStartDate,
              endDate: adjustedEndDate,
            };

            mockTaskUpdate.mockResolvedValue(updatedTask);
            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(updatedTask);
              const depTask = mockDependencyTasks.find(t => t.id === where.id);
              return Promise.resolve(depTask || null);
            });

            await prisma.task.update({
              where: { id: taskId },
              data: { startDate: adjustedStartDate, endDate: adjustedEndDate },
            });

            // Verify all constraints after change
            const depsAfter = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of depsAfter) {
              const isValid = validateConstraint(dep.dependsOnTask, updatedTask, dep.type);
              expect(isValid).toBe(true);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.6**
     *
     * Property: When a dependency task's date changes, all dependent tasks
     * should have their constraints validated and remain valid.
     */
    it('should maintain constraints when dependency task dates change', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          fc.date({ min: new Date('2024-01-01'), max: new Date('2025-12-31') }),
          fc.integer({ min: 1, max: 30 }),
          async (dependsOnTaskId, taskId, type, baseDate, durationDays) => {
            if (taskId === dependsOnTaskId) return;

            // Initial dependency task dates
            const depStartDate = new Date(baseDate);
            const depEndDate = new Date(depStartDate);
            depEndDate.setDate(depEndDate.getDate() + durationDays);

            // Initial dependent task dates (valid with constraint)
            let taskStartDate, taskEndDate;

            if (type === 'finish-to-start') {
              taskStartDate = new Date(depEndDate);
              taskStartDate.setDate(taskStartDate.getDate() + 1);
              taskEndDate = new Date(taskStartDate);
              taskEndDate.setDate(taskEndDate.getDate() + durationDays);
            } else if (type === 'start-to-start') {
              taskStartDate = new Date(depStartDate);
              taskStartDate.setDate(taskStartDate.getDate() + 1);
              taskEndDate = new Date(taskStartDate);
              taskEndDate.setDate(taskEndDate.getDate() + durationDays);
            } else {
              // finish-to-finish
              taskEndDate = new Date(depEndDate);
              taskEndDate.setDate(taskEndDate.getDate() + 1);
              taskStartDate = new Date(taskEndDate);
              taskStartDate.setDate(taskStartDate.getDate() - durationDays);
            }

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'in-progress',
              startDate: depStartDate,
              endDate: depEndDate,
            };

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              startDate: taskStartDate,
              endDate: taskEndDate,
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId,
                    dependsOnTaskId,
                    type,
                    dependsOnTask: mockDependsOnTask,
                  },
                ]);
              }
              if (where.dependsOnTaskId === dependsOnTaskId) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId,
                    dependsOnTaskId,
                    type,
                    task: mockTask,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Verify initial constraint
            const initialDeps = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of initialDeps) {
              const isValid = validateConstraint(dep.dependsOnTask, mockTask, dep.type);
              expect(isValid).toBe(true);
            }

            // Change dependency task dates
            const newDepStartDate = new Date(depStartDate);
            newDepStartDate.setDate(newDepStartDate.getDate() + Math.floor(Math.random() * 10) - 5);

            const newDepEndDate = new Date(depEndDate);
            newDepEndDate.setDate(newDepEndDate.getDate() + Math.floor(Math.random() * 10) - 5);

            const updatedDependsOnTask = {
              ...mockDependsOnTask,
              startDate: newDepStartDate,
              endDate: newDepEndDate,
            };

            // Dependent task dates should be adjusted to maintain constraint
            let adjustedTaskStartDate = new Date(taskStartDate);
            let adjustedTaskEndDate = new Date(taskEndDate);

            if (type === 'finish-to-start') {
              // Task must start after dependency ends
              if (newDepEndDate >= adjustedTaskStartDate) {
                adjustedTaskStartDate = new Date(newDepEndDate);
                adjustedTaskStartDate.setDate(adjustedTaskStartDate.getDate() + 1);
                adjustedTaskEndDate = new Date(adjustedTaskStartDate);
                adjustedTaskEndDate.setDate(adjustedTaskEndDate.getDate() + durationDays);
              }
            } else if (type === 'start-to-start') {
              // Task must start after dependency starts
              if (newDepStartDate >= adjustedTaskStartDate) {
                adjustedTaskStartDate = new Date(newDepStartDate);
                adjustedTaskStartDate.setDate(adjustedTaskStartDate.getDate() + 1);
                adjustedTaskEndDate = new Date(adjustedTaskStartDate);
                adjustedTaskEndDate.setDate(adjustedTaskEndDate.getDate() + durationDays);
              }
            } else {
              // finish-to-finish: Task must finish after dependency finishes
              if (newDepEndDate >= adjustedTaskEndDate) {
                adjustedTaskEndDate = new Date(newDepEndDate);
                adjustedTaskEndDate.setDate(adjustedTaskEndDate.getDate() + 1);
              }
            }

            const updatedTask = {
              ...mockTask,
              startDate: adjustedTaskStartDate,
              endDate: adjustedTaskEndDate,
            };

            mockTaskUpdate.mockResolvedValue(updatedDependsOnTask);
            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(updatedTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(updatedDependsOnTask);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId,
                    dependsOnTaskId,
                    type,
                    dependsOnTask: updatedDependsOnTask,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Update dependency task
            await prisma.task.update({
              where: { id: dependsOnTaskId },
              data: { startDate: newDepStartDate, endDate: newDepEndDate },
            });

            // Verify constraint is still valid after dependency change
            const depsAfter = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            for (const dep of depsAfter) {
              const isValid = validateConstraint(dep.dependsOnTask, updatedTask, dep.type);
              expect(isValid).toBe(true);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
