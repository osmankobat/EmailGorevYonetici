/**
 * Property-Based Tests for Task Dependency Status
 * Feature: advanced-task-manager-improvements
 * Task: 2.13 Property Test: Bağımlılık durumu
 *
 * **Feature: advanced-task-manager-improvements, Property 4: Bağımlılık Durumu**
 * **Validates: Requirements 2.2**
 *
 * Property: For any task, if any of its dependencies are incomplete,
 * the task should be marked as "blocked" or "waiting" status.
 * Conversely, if all dependencies are complete, the task can proceed.
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindUnique = jest.fn();
const mockTaskDependencyFindMany = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findUnique: mockTaskFindUnique,
    },
    taskDependency: {
      findMany: mockTaskDependencyFindMany,
    },
  },
}));

// Dynamic import after mocking
const { default: DependencyService } = await import('../../services/DependencyService.js');

describe('Task Dependency Status - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 4: Bağımlılık Durumu', () => {
    /**
     * **Validates: Requirements 2.2**
     *
     * Property: For any task with incomplete dependencies,
     * the task should be identified as blocked and cannot be completed.
     */
    it('should identify tasks as blocked when any dependency is incomplete', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.record({
              id: fc.integer({ min: 1, max: 10000 }),
              status: fc.constantFrom('pending', 'in-progress', 'on-hold'),
            }),
            { minLength: 1, maxLength: 5 }
          ),
          async (taskId, incompleteDependencies) => {
            // Ensure unique dependency IDs
            const uniqueDeps = incompleteDependencies.filter(
              (dep, index, self) =>
                dep.id !== taskId &&
                self.findIndex(d => d.id === dep.id) === index
            );

            if (uniqueDeps.length === 0) {
              return;
            }

            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // Mock dependencies with incomplete statuses
            const mockDependencies = uniqueDeps.map((dep, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: dep.id,
              type: 'finish-to-start',
              createdAt: new Date(),
              dependsOnTask: {
                id: dep.id,
                title: `Task ${dep.id}`,
                status: dep.status,
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(mockDependencies);

            // Check if task can be completed
            const result = await DependencyService.canCompleteTask(taskId);

            // Property: Task with incomplete dependencies cannot be completed
            expect(result.canComplete).toBe(false);
            expect(result.blockedBy).toBeDefined();
            expect(result.blockedBy.length).toBeGreaterThan(0);

            // Verify all blocking dependencies are incomplete
            for (const blocker of result.blockedBy) {
              expect(blocker.status).not.toBe('completed');
              expect(['pending', 'in-progress', 'on-hold']).toContain(blocker.status);
            }

            // Verify the number of blockers matches incomplete dependencies
            expect(result.blockedBy.length).toBe(uniqueDeps.length);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: For any task with all dependencies completed,
     * the task should not be blocked and can proceed.
     */
    it('should allow tasks to proceed when all dependencies are completed', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.integer({ min: 1, max: 10000 }),
            { minLength: 0, maxLength: 5 }
          ),
          async (taskId, dependencyIds) => {
            // Ensure unique dependency IDs and not self-referencing
            const uniqueDepIds = [...new Set(dependencyIds)].filter(id => id !== taskId);

            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // Mock dependencies with all completed statuses
            const mockDependencies = uniqueDepIds.map((depId, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: depId,
              type: 'finish-to-start',
              createdAt: new Date(),
              dependsOnTask: {
                id: depId,
                title: `Task ${depId}`,
                status: 'completed',
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(mockDependencies);

            // Check if task can be completed
            const result = await DependencyService.canCompleteTask(taskId);

            // Property: Task with all completed dependencies can proceed
            expect(result.canComplete).toBe(true);
            expect(result.blockedBy).toBeDefined();
            expect(result.blockedBy.length).toBe(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: For any task with mixed dependency statuses,
     * if at least one dependency is incomplete, the task is blocked.
     */
    it('should block tasks when at least one dependency is incomplete among mixed statuses', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.record({
              id: fc.integer({ min: 1, max: 10000 }),
              status: fc.constantFrom('completed'),
            }),
            { minLength: 0, maxLength: 3 }
          ),
          fc.array(
            fc.record({
              id: fc.integer({ min: 1, max: 10000 }),
              status: fc.constantFrom('pending', 'in-progress', 'on-hold'),
            }),
            { minLength: 1, maxLength: 3 }
          ),
          async (taskId, completedDeps, incompleteDeps) => {
            // Combine and ensure unique IDs
            const allDeps = [...completedDeps, ...incompleteDeps];
            const uniqueDeps = allDeps.filter(
              (dep, index, self) =>
                dep.id !== taskId &&
                self.findIndex(d => d.id === dep.id) === index
            );

            if (uniqueDeps.length === 0) {
              return;
            }

            // Count incomplete dependencies
            const incompleteCount = uniqueDeps.filter(
              dep => dep.status !== 'completed'
            ).length;

            if (incompleteCount === 0) {
              return; // Skip if no incomplete dependencies
            }

            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // Mock dependencies with mixed statuses
            const mockDependencies = uniqueDeps.map((dep, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: dep.id,
              type: 'finish-to-start',
              createdAt: new Date(),
              dependsOnTask: {
                id: dep.id,
                title: `Task ${dep.id}`,
                status: dep.status,
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(mockDependencies);

            // Check if task can be completed
            const result = await DependencyService.canCompleteTask(taskId);

            // Property: Task with at least one incomplete dependency is blocked
            expect(result.canComplete).toBe(false);
            expect(result.blockedBy.length).toBe(incompleteCount);

            // Verify all blockers are incomplete
            for (const blocker of result.blockedBy) {
              expect(blocker.status).not.toBe('completed');
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: Tasks with no dependencies should never be blocked
     * by dependency status.
     */
    it('should never block tasks that have no dependencies', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          async (taskId) => {
            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // Mock no dependencies
            mockTaskDependencyFindMany.mockResolvedValue([]);

            // Check if task can be completed
            const result = await DependencyService.canCompleteTask(taskId);

            // Property: Task with no dependencies can always proceed
            expect(result.canComplete).toBe(true);
            expect(result.blockedBy).toBeDefined();
            expect(result.blockedBy.length).toBe(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: The getBlockedTasks method should return all tasks
     * that are blocked by incomplete dependencies.
     */
    it('should correctly identify all blocked tasks in a set', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              taskId: fc.integer({ min: 1, max: 10000 }),
              dependsOnTaskId: fc.integer({ min: 1, max: 10000 }),
              dependsOnStatus: fc.constantFrom('pending', 'in-progress', 'completed'),
              taskStatus: fc.constantFrom('pending', 'in-progress'),
            }),
            { minLength: 1, maxLength: 10 }
          ),
          async (dependencies) => {
            // Filter out self-dependencies
            const validDeps = dependencies.filter(
              dep => dep.taskId !== dep.dependsOnTaskId
            );

            if (validDeps.length === 0) {
              return;
            }

            // Mock dependencies
            const mockDependencies = validDeps.map((dep, index) => ({
              id: index + 1,
              taskId: dep.taskId,
              dependsOnTaskId: dep.dependsOnTaskId,
              type: 'finish-to-start',
              createdAt: new Date(),
              task: {
                id: dep.taskId,
                title: `Task ${dep.taskId}`,
                status: dep.taskStatus,
              },
              dependsOnTask: {
                id: dep.dependsOnTaskId,
                title: `Task ${dep.dependsOnTaskId}`,
                status: dep.dependsOnStatus,
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(mockDependencies);

            // Get blocked tasks
            const blockedTasks = await DependencyService.getBlockedTasks();

            // Property: All returned tasks should have at least one incomplete dependency
            for (const blockedTask of blockedTasks) {
              expect(blockedTask.isBlocked).toBe(true);
              expect(blockedTask.blockedBy).toBeDefined();
              expect(blockedTask.blockedBy.length).toBeGreaterThan(0);

              // Verify all blockers are incomplete
              for (const blocker of blockedTask.blockedBy) {
                expect(blocker.status).not.toBe('completed');
              }

              // Verify the task itself is not completed
              expect(blockedTask.status).not.toBe('completed');
            }

            // Property: Count of blocked tasks should match tasks with incomplete dependencies
            const expectedBlockedCount = new Set(
              validDeps
                .filter(dep => dep.dependsOnStatus !== 'completed' && dep.taskStatus !== 'completed')
                .map(dep => dep.taskId)
            ).size;

            expect(blockedTasks.length).toBe(expectedBlockedCount);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: A task's blocked status should be transitive -
     * if Task A depends on Task B, and Task B depends on incomplete Task C,
     * then Task A should be blocked.
     */
    it('should handle transitive blocking through dependency chains', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('pending', 'in-progress', 'on-hold'),
          async (taskA, taskB, taskC, taskCStatus) => {
            // Ensure unique task IDs
            if (taskA === taskB || taskB === taskC || taskA === taskC) {
              return;
            }

            // Setup: Task A depends on Task B, Task B depends on Task C
            // Task C is incomplete, so both Task B and Task A should be blocked

            // Mock Task A checking its dependencies (depends on Task B)
            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskA) {
                return Promise.resolve({
                  id: taskA,
                  title: `Task ${taskA}`,
                  status: 'pending',
                });
              }
              if (where.id === taskB) {
                return Promise.resolve({
                  id: taskB,
                  title: `Task ${taskB}`,
                  status: 'pending',
                });
              }
              if (where.id === taskC) {
                return Promise.resolve({
                  id: taskC,
                  title: `Task ${taskC}`,
                  status: taskCStatus,
                });
              }
              return Promise.resolve(null);
            });

            // Mock Task A's dependencies (depends on Task B which is not completed)
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskA) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId: taskA,
                    dependsOnTaskId: taskB,
                    type: 'finish-to-start',
                    dependsOnTask: {
                      id: taskB,
                      title: `Task ${taskB}`,
                      status: 'pending', // Task B is not completed
                    },
                  },
                ]);
              }
              if (where.taskId === taskB) {
                return Promise.resolve([
                  {
                    id: 2,
                    taskId: taskB,
                    dependsOnTaskId: taskC,
                    type: 'finish-to-start',
                    dependsOnTask: {
                      id: taskC,
                      title: `Task ${taskC}`,
                      status: taskCStatus, // Task C is incomplete
                    },
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Check if Task A can be completed
            const resultA = await DependencyService.canCompleteTask(taskA);

            // Property: Task A should be blocked because Task B is not completed
            expect(resultA.canComplete).toBe(false);
            expect(resultA.blockedBy.length).toBeGreaterThan(0);

            // Check if Task B can be completed
            const resultB = await DependencyService.canCompleteTask(taskB);

            // Property: Task B should be blocked because Task C is not completed
            expect(resultB.canComplete).toBe(false);
            expect(resultB.blockedBy.length).toBeGreaterThan(0);
            expect(resultB.blockedBy[0].status).toBe(taskCStatus);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: When all dependencies transition to completed,
     * the task should no longer be blocked.
     */
    it('should unblock tasks when all dependencies become completed', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.integer({ min: 1, max: 10000 }),
            { minLength: 1, maxLength: 5 }
          ),
          async (taskId, dependencyIds) => {
            // Ensure unique dependency IDs
            const uniqueDepIds = [...new Set(dependencyIds)].filter(id => id !== taskId);

            if (uniqueDepIds.length === 0) {
              return;
            }

            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // First scenario: Dependencies are incomplete
            const incompleteDependencies = uniqueDepIds.map((depId, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: depId,
              type: 'finish-to-start',
              dependsOnTask: {
                id: depId,
                title: `Task ${depId}`,
                status: 'pending',
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(incompleteDependencies);

            // Check initial blocked status
            const initialResult = await DependencyService.canCompleteTask(taskId);

            // Property: Task should be blocked initially
            expect(initialResult.canComplete).toBe(false);
            expect(initialResult.blockedBy.length).toBe(uniqueDepIds.length);

            // Second scenario: All dependencies become completed
            const completedDependencies = uniqueDepIds.map((depId, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: depId,
              type: 'finish-to-start',
              dependsOnTask: {
                id: depId,
                title: `Task ${depId}`,
                status: 'completed',
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(completedDependencies);

            // Check unblocked status
            const finalResult = await DependencyService.canCompleteTask(taskId);

            // Property: Task should be unblocked after all dependencies complete
            expect(finalResult.canComplete).toBe(true);
            expect(finalResult.blockedBy.length).toBe(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.2**
     *
     * Property: Different dependency types should all respect
     * the completion status of their dependencies.
     */
    it('should respect dependency status regardless of dependency type', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          fc.constantFrom('pending', 'in-progress', 'on-hold', 'completed'),
          async (taskId, dependsOnTaskId, dependencyType, dependencyStatus) => {
            // Skip self-dependencies
            if (taskId === dependsOnTaskId) {
              return;
            }

            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // Mock dependency with specific type and status
            const mockDependency = {
              id: 1,
              taskId,
              dependsOnTaskId,
              type: dependencyType,
              dependsOnTask: {
                id: dependsOnTaskId,
                title: `Task ${dependsOnTaskId}`,
                status: dependencyStatus,
              },
            };

            mockTaskDependencyFindMany.mockResolvedValue([mockDependency]);

            // Check if task can be completed
            const result = await DependencyService.canCompleteTask(taskId);

            // Property: Blocking should depend on status, not type
            if (dependencyStatus === 'completed') {
              expect(result.canComplete).toBe(true);
              expect(result.blockedBy.length).toBe(0);
            } else {
              expect(result.canComplete).toBe(false);
              expect(result.blockedBy.length).toBe(1);
              expect(result.blockedBy[0].status).toBe(dependencyStatus);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
