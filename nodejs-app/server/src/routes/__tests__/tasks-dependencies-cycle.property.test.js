/**
 * Property-Based Tests for Circular Dependency Prevention
 * Feature: advanced-task-manager-improvements
 * Task: 2.15 Property Test: Döngüsel bağımlılık engelleme
 *
 * **Feature: advanced-task-manager-improvements, Property 6: Döngüsel Bağımlılık Engelleme**
 * **Validates: Requirements 2.4**
 *
 * Property: For any dependency addition attempt, if the addition would create a cycle,
 * the system should reject it and prevent the circular dependency from being created.
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindUnique = jest.fn();
const mockTaskDependencyFindUnique = jest.fn();
const mockTaskDependencyFindMany = jest.fn();
const mockTaskDependencyCreate = jest.fn();
const mockActivityCreate = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findUnique: mockTaskFindUnique,
    },
    taskDependency: {
      findUnique: mockTaskDependencyFindUnique,
      findMany: mockTaskDependencyFindMany,
      create: mockTaskDependencyCreate,
    },
    activity: {
      create: mockActivityCreate,
    },
  },
}));

// Dynamic import after mocking
const { default: DependencyService } = await import('../../services/DependencyService.js');

describe('Task Dependencies - Circular Dependency Prevention', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 6: Döngüsel Bağımlılık Engelleme', () => {
    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Self-loops (A->A) should always be rejected
     */
    it('should reject self-loop dependencies (A->A)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskId, type) => {
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);
            mockTaskDependencyFindUnique.mockResolvedValue(null);
            mockTaskDependencyFindMany.mockResolvedValue([]);

            // Attempt to create self-loop
            await expect(
              DependencyService.addDependency(taskId, taskId, type)
            ).rejects.toThrow(/circular dependency/i);

            // Verify no dependency was created
            expect(mockTaskDependencyCreate).not.toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Direct cycles (A->B->A) should be rejected
     */
    it('should reject direct two-node cycles (A->B->A)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskA, taskB, type) => {
            // Skip if same task
            if (taskA === taskB) {
              return;
            }

            const mockTaskA = {
              id: taskA,
              title: `Task ${taskA}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskB = {
              id: taskB,
              title: `Task ${taskB}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskA) return Promise.resolve(mockTaskA);
              if (where.id === taskB) return Promise.resolve(mockTaskB);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Simulate existing dependency: A->B
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskB) {
                // B depends on A
                return Promise.resolve([]);
              }
              if (where.taskId === taskA) {
                // A depends on B (existing)
                return Promise.resolve([
                  {
                    id: 1,
                    taskId: taskA,
                    dependsOnTaskId: taskB,
                    type,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Attempt to create B->A (would create cycle)
            await expect(
              DependencyService.addDependency(taskB, taskA, type)
            ).rejects.toThrow(/circular dependency/i);

            // Verify no dependency was created
            expect(mockTaskDependencyCreate).not.toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Indirect cycles (A->B->C->A) should be rejected
     */
    it('should reject indirect three-node cycles (A->B->C->A)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskA, taskB, taskC, type) => {
            // Skip if any tasks are the same
            if (taskA === taskB || taskB === taskC || taskA === taskC) {
              return;
            }

            const mockTaskA = {
              id: taskA,
              title: `Task ${taskA}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskB = {
              id: taskB,
              title: `Task ${taskB}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskC = {
              id: taskC,
              title: `Task ${taskC}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskA) return Promise.resolve(mockTaskA);
              if (where.id === taskB) return Promise.resolve(mockTaskB);
              if (where.id === taskC) return Promise.resolve(mockTaskC);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Simulate existing dependencies: A->B->C
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskA) {
                // A depends on B
                return Promise.resolve([
                  {
                    id: 1,
                    taskId: taskA,
                    dependsOnTaskId: taskB,
                    type,
                  },
                ]);
              }
              if (where.taskId === taskB) {
                // B depends on C
                return Promise.resolve([
                  {
                    id: 2,
                    taskId: taskB,
                    dependsOnTaskId: taskC,
                    type,
                  },
                ]);
              }
              if (where.taskId === taskC) {
                // C has no dependencies
                return Promise.resolve([]);
              }
              return Promise.resolve([]);
            });

            // Attempt to create C->A (would create cycle A->B->C->A)
            await expect(
              DependencyService.addDependency(taskC, taskA, type)
            ).rejects.toThrow(/circular dependency/i);

            // Verify no dependency was created
            expect(mockTaskDependencyCreate).not.toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Longer cycles (A->B->C->D->A) should be rejected
     */
    it('should reject longer cycles with 4+ nodes', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 1, max: 10000 }), { minLength: 4, maxLength: 6 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskIds, type) => {
            // Remove duplicates and ensure we have at least 4 unique tasks
            const uniqueTaskIds = [...new Set(taskIds)];
            if (uniqueTaskIds.length < 4) {
              return;
            }

            // Create mock tasks
            const mockTasks = uniqueTaskIds.map(id => ({
              id,
              title: `Task ${id}`,
              status: 'pending',
              priority: 'medium',
            }));

            mockTaskFindUnique.mockImplementation(({ where }) => {
              const task = mockTasks.find(t => t.id === where.id);
              return Promise.resolve(task || null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Create a chain: task[0]->task[1]->task[2]->...->task[n-1]
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              const taskIndex = uniqueTaskIds.indexOf(where.taskId);
              if (taskIndex === -1 || taskIndex === uniqueTaskIds.length - 1) {
                return Promise.resolve([]);
              }

              // This task depends on the next task in the chain
              return Promise.resolve([
                {
                  id: taskIndex + 1,
                  taskId: uniqueTaskIds[taskIndex],
                  dependsOnTaskId: uniqueTaskIds[taskIndex + 1],
                  type,
                },
              ]);
            });

            // Attempt to create last->first (would create cycle)
            const lastTask = uniqueTaskIds[uniqueTaskIds.length - 1];
            const firstTask = uniqueTaskIds[0];

            await expect(
              DependencyService.addDependency(lastTask, firstTask, type)
            ).rejects.toThrow(/circular dependency/i);

            // Verify no dependency was created
            expect(mockTaskDependencyCreate).not.toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Non-cyclic dependencies should be allowed
     */
    it('should allow non-cyclic dependencies (A->B, C->D)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskA, taskB, taskC, taskD, type) => {
            // Skip if any tasks are the same
            const uniqueTasks = new Set([taskA, taskB, taskC, taskD]);
            if (uniqueTasks.size < 4) {
              return;
            }

            const mockTaskA = {
              id: taskA,
              title: `Task ${taskA}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskB = {
              id: taskB,
              title: `Task ${taskB}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskC = {
              id: taskC,
              title: `Task ${taskC}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskD = {
              id: taskD,
              title: `Task ${taskD}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskA) return Promise.resolve(mockTaskA);
              if (where.id === taskB) return Promise.resolve(mockTaskB);
              if (where.id === taskC) return Promise.resolve(mockTaskC);
              if (where.id === taskD) return Promise.resolve(mockTaskD);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Simulate existing dependency: A->B
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskA) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId: taskA,
                    dependsOnTaskId: taskB,
                    type,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            const mockCreatedDependency = {
              id: 2,
              taskId: taskC,
              dependsOnTaskId: taskD,
              type,
              createdAt: new Date(),
              task: mockTaskC,
              dependsOnTask: mockTaskD,
            };

            mockTaskDependencyCreate.mockResolvedValue(mockCreatedDependency);
            mockActivityCreate.mockResolvedValue({ id: 1 });

            // Create C->D (should succeed - no cycle)
            const result = await DependencyService.addDependency(taskC, taskD, type);

            expect(result).toBeDefined();
            expect(result.taskId).toBe(taskC);
            expect(result.dependsOnTaskId).toBe(taskD);
            expect(mockTaskDependencyCreate).toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Linear chains without cycles should be allowed (A->B->C->D)
     */
    it('should allow linear dependency chains without cycles', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 1, max: 10000 }), { minLength: 3, maxLength: 5 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskIds, type) => {
            // Remove duplicates
            const uniqueTaskIds = [...new Set(taskIds)];
            if (uniqueTaskIds.length < 3) {
              return;
            }

            // Create mock tasks
            const mockTasks = uniqueTaskIds.map(id => ({
              id,
              title: `Task ${id}`,
              status: 'pending',
              priority: 'medium',
            }));

            mockTaskFindUnique.mockImplementation(({ where }) => {
              const task = mockTasks.find(t => t.id === where.id);
              return Promise.resolve(task || null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Simulate existing chain: task[0]->task[1]->...->task[n-2]
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              const taskIndex = uniqueTaskIds.indexOf(where.taskId);
              if (taskIndex === -1 || taskIndex >= uniqueTaskIds.length - 2) {
                return Promise.resolve([]);
              }

              // This task depends on the next task in the chain
              return Promise.resolve([
                {
                  id: taskIndex + 1,
                  taskId: uniqueTaskIds[taskIndex],
                  dependsOnTaskId: uniqueTaskIds[taskIndex + 1],
                  type,
                },
              ]);
            });

            // Add one more link to the chain: task[n-2]->task[n-1]
            const secondLastTask = uniqueTaskIds[uniqueTaskIds.length - 2];
            const lastTask = uniqueTaskIds[uniqueTaskIds.length - 1];

            const mockCreatedDependency = {
              id: uniqueTaskIds.length,
              taskId: secondLastTask,
              dependsOnTaskId: lastTask,
              type,
              createdAt: new Date(),
              task: mockTasks[uniqueTaskIds.length - 2],
              dependsOnTask: mockTasks[uniqueTaskIds.length - 1],
            };

            mockTaskDependencyCreate.mockResolvedValue(mockCreatedDependency);
            mockActivityCreate.mockResolvedValue({ id: 1 });

            // This should succeed - extending the chain, no cycle
            const result = await DependencyService.addDependency(
              secondLastTask,
              lastTask,
              type
            );

            expect(result).toBeDefined();
            expect(result.taskId).toBe(secondLastTask);
            expect(result.dependsOnTaskId).toBe(lastTask);
            expect(mockTaskDependencyCreate).toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Diamond patterns without cycles should be allowed (A->B, A->C, B->D, C->D)
     */
    it('should allow diamond dependency patterns without cycles', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskA, taskB, taskC, taskD, type) => {
            // Skip if any tasks are the same
            const uniqueTasks = new Set([taskA, taskB, taskC, taskD]);
            if (uniqueTasks.size < 4) {
              return;
            }

            const mockTaskA = {
              id: taskA,
              title: `Task ${taskA}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskB = {
              id: taskB,
              title: `Task ${taskB}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskC = {
              id: taskC,
              title: `Task ${taskC}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskD = {
              id: taskD,
              title: `Task ${taskD}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskA) return Promise.resolve(mockTaskA);
              if (where.id === taskB) return Promise.resolve(mockTaskB);
              if (where.id === taskC) return Promise.resolve(mockTaskC);
              if (where.id === taskD) return Promise.resolve(mockTaskD);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Simulate diamond pattern: A->B, A->C, B->D
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskA) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId: taskA,
                    dependsOnTaskId: taskB,
                    type,
                  },
                  {
                    id: 2,
                    taskId: taskA,
                    dependsOnTaskId: taskC,
                    type,
                  },
                ]);
              }
              if (where.taskId === taskB) {
                return Promise.resolve([
                  {
                    id: 3,
                    taskId: taskB,
                    dependsOnTaskId: taskD,
                    type,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            const mockCreatedDependency = {
              id: 4,
              taskId: taskC,
              dependsOnTaskId: taskD,
              type,
              createdAt: new Date(),
              task: mockTaskC,
              dependsOnTask: mockTaskD,
            };

            mockTaskDependencyCreate.mockResolvedValue(mockCreatedDependency);
            mockActivityCreate.mockResolvedValue({ id: 1 });

            // Add C->D (completes diamond, no cycle)
            const result = await DependencyService.addDependency(taskC, taskD, type);

            expect(result).toBeDefined();
            expect(result.taskId).toBe(taskC);
            expect(result.dependsOnTaskId).toBe(taskD);
            expect(mockTaskDependencyCreate).toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.4**
     *
     * Property: Cycle detection should work regardless of dependency type
     */
    it('should detect cycles regardless of dependency type', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskA, taskB, typeAB, typeBA) => {
            // Skip if same task
            if (taskA === taskB) {
              return;
            }

            const mockTaskA = {
              id: taskA,
              title: `Task ${taskA}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockTaskB = {
              id: taskB,
              title: `Task ${taskB}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskA) return Promise.resolve(mockTaskA);
              if (where.id === taskB) return Promise.resolve(mockTaskB);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Simulate existing dependency: A->B with typeAB
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskA) {
                return Promise.resolve([
                  {
                    id: 1,
                    taskId: taskA,
                    dependsOnTaskId: taskB,
                    type: typeAB,
                  },
                ]);
              }
              return Promise.resolve([]);
            });

            // Attempt to create B->A with typeBA (would create cycle)
            await expect(
              DependencyService.addDependency(taskB, taskA, typeBA)
            ).rejects.toThrow(/circular dependency/i);

            // Verify no dependency was created
            expect(mockTaskDependencyCreate).not.toHaveBeenCalled();

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
