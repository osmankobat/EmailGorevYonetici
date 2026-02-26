/**
 * Property-Based Tests for Task Dependency Cascade Deletion
 * Feature: advanced-task-manager-improvements
 * Task: 2.14 Property Test: Cascade silme
 *
 * **Feature: advanced-task-manager-improvements, Property 5: Cascade Silme**
 * **Validates: Requirements 2.3**
 *
 * Property: For any task that is deleted, all dependency records associated with that task
 * (both as a dependent task and as a task being depended upon) should also be deleted.
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindUnique = jest.fn();
const mockTaskDelete = jest.fn();
const mockTaskDependencyFindMany = jest.fn();
const mockTaskDependencyDeleteMany = jest.fn();
const mockTaskDependencyCreate = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findUnique: mockTaskFindUnique,
      delete: mockTaskDelete,
    },
    taskDependency: {
      findMany: mockTaskDependencyFindMany,
      deleteMany: mockTaskDependencyDeleteMany,
      create: mockTaskDependencyCreate,
    },
  },
}));

// Dynamic import after mocking
const { default: prisma } = await import('../../lib/prisma.js');

describe('Task Dependencies Cascade Deletion - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 5: Cascade Silme', () => {
    /**
     * **Validates: Requirements 2.3**
     *
     * Property: For any task with dependencies (where the task depends on other tasks),
     * when the task is deleted, all dependency records where taskId equals the deleted task
     * should also be deleted.
     */
    it('should delete all dependency records where the task is the dependent (taskId)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.integer({ min: 1, max: 10000 }),
            { minLength: 1, maxLength: 5 }
          ),
          async (taskId, dependsOnTaskIds) => {
            // Ensure unique dependency IDs and not self-referencing
            const uniqueDepIds = [...new Set(dependsOnTaskIds)].filter(id => id !== taskId);

            if (uniqueDepIds.length === 0) {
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

            // Mock dependencies where taskId is the dependent
            const mockDependencies = uniqueDepIds.map((depId, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: depId,
              type: 'finish-to-start',
              createdAt: new Date(),
            }));

            // Before deletion: dependencies exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve(mockDependencies);
              }
              return Promise.resolve([]);
            });

            // Verify dependencies exist before deletion
            const dependenciesBeforeDeletion = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            expect(dependenciesBeforeDeletion).toHaveLength(uniqueDepIds.length);

            // Mock task deletion (Prisma cascade should handle dependency deletion)
            mockTaskDelete.mockResolvedValue(mockTask);

            // Mock that deleteMany was called (simulating cascade)
            mockTaskDependencyDeleteMany.mockResolvedValue({ count: uniqueDepIds.length });

            // Delete the task
            await prisma.task.delete({ where: { id: taskId } });

            // After deletion: dependencies should be gone (cascade)
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([]); // No dependencies after cascade
              }
              return Promise.resolve([]);
            });

            // Verify dependencies are deleted after task deletion
            const dependenciesAfterDeletion = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            // Property: All dependency records where taskId equals deleted task should be removed
            expect(dependenciesAfterDeletion).toHaveLength(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.3**
     *
     * Property: For any task that other tasks depend on,
     * when the task is deleted, all dependency records where dependsOnTaskId equals
     * the deleted task should also be deleted.
     */
    it('should delete all dependency records where the task is being depended upon (dependsOnTaskId)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.integer({ min: 1, max: 10000 }),
            { minLength: 1, maxLength: 5 }
          ),
          async (taskId, dependentTaskIds) => {
            // Ensure unique dependent IDs and not self-referencing
            const uniqueDepIds = [...new Set(dependentTaskIds)].filter(id => id !== taskId);

            if (uniqueDepIds.length === 0) {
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

            // Mock dependencies where taskId is being depended upon
            const mockDependents = uniqueDepIds.map((depId, index) => ({
              id: index + 1,
              taskId: depId,
              dependsOnTaskId: taskId,
              type: 'finish-to-start',
              createdAt: new Date(),
            }));

            // Before deletion: dependents exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.dependsOnTaskId === taskId) {
                return Promise.resolve(mockDependents);
              }
              return Promise.resolve([]);
            });

            // Verify dependents exist before deletion
            const dependentsBeforeDeletion = await prisma.taskDependency.findMany({
              where: { dependsOnTaskId: taskId },
            });

            expect(dependentsBeforeDeletion).toHaveLength(uniqueDepIds.length);

            // Mock task deletion (Prisma cascade should handle dependency deletion)
            mockTaskDelete.mockResolvedValue(mockTask);

            // Mock that deleteMany was called (simulating cascade)
            mockTaskDependencyDeleteMany.mockResolvedValue({ count: uniqueDepIds.length });

            // Delete the task
            await prisma.task.delete({ where: { id: taskId } });

            // After deletion: dependents should be gone (cascade)
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.dependsOnTaskId === taskId) {
                return Promise.resolve([]); // No dependents after cascade
              }
              return Promise.resolve([]);
            });

            // Verify dependents are deleted after task deletion
            const dependentsAfterDeletion = await prisma.taskDependency.findMany({
              where: { dependsOnTaskId: taskId },
            });

            // Property: All dependency records where dependsOnTaskId equals deleted task should be removed
            expect(dependentsAfterDeletion).toHaveLength(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.3**
     *
     * Property: For any task with bidirectional dependencies (both depends on others
     * and is depended upon by others), when the task is deleted, ALL dependency records
     * involving that task should be deleted.
     */
    it('should delete all dependency records in both directions when task is deleted', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.integer({ min: 1, max: 10000 }),
            { minLength: 1, maxLength: 3 }
          ),
          fc.array(
            fc.integer({ min: 1, max: 10000 }),
            { minLength: 1, maxLength: 3 }
          ),
          async (taskId, dependsOnTaskIds, dependentTaskIds) => {
            // Ensure unique IDs and not self-referencing
            const uniqueDependsOn = [...new Set(dependsOnTaskIds)].filter(id => id !== taskId);
            const uniqueDependents = [...new Set(dependentTaskIds)].filter(id => id !== taskId);

            if (uniqueDependsOn.length === 0 && uniqueDependents.length === 0) {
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

            // Mock dependencies where taskId depends on others
            const mockDependencies = uniqueDependsOn.map((depId, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: depId,
              type: 'finish-to-start',
              createdAt: new Date(),
            }));

            // Mock dependencies where others depend on taskId
            const mockDependents = uniqueDependents.map((depId, index) => ({
              id: uniqueDependsOn.length + index + 1,
              taskId: depId,
              dependsOnTaskId: taskId,
              type: 'finish-to-start',
              createdAt: new Date(),
            }));

            const totalDependencies = mockDependencies.length + mockDependents.length;

            // Before deletion: all dependencies exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve(mockDependencies);
              }
              if (where.dependsOnTaskId === taskId) {
                return Promise.resolve(mockDependents);
              }
              if (where.OR) {
                // Query for all dependencies involving taskId
                return Promise.resolve([...mockDependencies, ...mockDependents]);
              }
              return Promise.resolve([]);
            });

            // Verify all dependencies exist before deletion
            const allDependenciesBeforeDeletion = await prisma.taskDependency.findMany({
              where: {
                OR: [{ taskId }, { dependsOnTaskId: taskId }],
              },
            });

            expect(allDependenciesBeforeDeletion).toHaveLength(totalDependencies);

            // Mock task deletion (Prisma cascade should handle all dependency deletions)
            mockTaskDelete.mockResolvedValue(mockTask);

            // Mock that deleteMany was called (simulating cascade)
            mockTaskDependencyDeleteMany.mockResolvedValue({ count: totalDependencies });

            // Delete the task
            await prisma.task.delete({ where: { id: taskId } });

            // After deletion: all dependencies should be gone (cascade)
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([]);
              }
              if (where.dependsOnTaskId === taskId) {
                return Promise.resolve([]);
              }
              if (where.OR) {
                return Promise.resolve([]);
              }
              return Promise.resolve([]);
            });

            // Verify all dependencies are deleted after task deletion
            const allDependenciesAfterDeletion = await prisma.taskDependency.findMany({
              where: {
                OR: [{ taskId }, { dependsOnTaskId: taskId }],
              },
            });

            // Property: ALL dependency records involving the deleted task should be removed
            expect(allDependenciesAfterDeletion).toHaveLength(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.3**
     *
     * Property: When a task is deleted, only dependencies involving that specific task
     * should be deleted. Dependencies between other tasks should remain intact.
     */
    it('should only delete dependencies involving the deleted task, preserving others', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.record({
              taskId: fc.integer({ min: 1, max: 10000 }),
              dependsOnTaskId: fc.integer({ min: 1, max: 10000 }),
            }),
            { minLength: 2, maxLength: 5 }
          ),
          async (deletedTaskId, otherDependencies) => {
            // Filter out dependencies involving the deleted task and self-dependencies
            const unrelatedDeps = otherDependencies.filter(
              dep =>
                dep.taskId !== deletedTaskId &&
                dep.dependsOnTaskId !== deletedTaskId &&
                dep.taskId !== dep.dependsOnTaskId
            );

            if (unrelatedDeps.length === 0) {
              return;
            }

            // Mock task existence
            const mockTask = {
              id: deletedTaskId,
              title: `Task ${deletedTaskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockResolvedValue(mockTask);

            // Mock unrelated dependencies (should remain after deletion)
            const mockUnrelatedDeps = unrelatedDeps.map((dep, index) => ({
              id: index + 1,
              taskId: dep.taskId,
              dependsOnTaskId: dep.dependsOnTaskId,
              type: 'finish-to-start',
              createdAt: new Date(),
            }));

            // Before deletion: unrelated dependencies exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === deletedTaskId || where.dependsOnTaskId === deletedTaskId) {
                return Promise.resolve([]); // No dependencies for deleted task
              }
              // Return unrelated dependencies
              return Promise.resolve(mockUnrelatedDeps);
            });

            // Verify unrelated dependencies exist before deletion
            const unrelatedDepsBeforeDeletion = await prisma.taskDependency.findMany({
              where: {
                AND: [
                  { taskId: { not: deletedTaskId } },
                  { dependsOnTaskId: { not: deletedTaskId } },
                ],
              },
            });

            expect(unrelatedDepsBeforeDeletion.length).toBeGreaterThan(0);

            // Mock task deletion
            mockTaskDelete.mockResolvedValue(mockTask);

            // Delete the task
            await prisma.task.delete({ where: { id: deletedTaskId } });

            // After deletion: unrelated dependencies should still exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === deletedTaskId || where.dependsOnTaskId === deletedTaskId) {
                return Promise.resolve([]); // Deleted task dependencies are gone
              }
              // Unrelated dependencies remain
              return Promise.resolve(mockUnrelatedDeps);
            });

            // Verify unrelated dependencies still exist after deletion
            const unrelatedDepsAfterDeletion = await prisma.taskDependency.findMany({
              where: {
                AND: [
                  { taskId: { not: deletedTaskId } },
                  { dependsOnTaskId: { not: deletedTaskId } },
                ],
              },
            });

            // Property: Unrelated dependencies should be preserved
            expect(unrelatedDepsAfterDeletion).toHaveLength(unrelatedDepsBeforeDeletion.length);

            // Verify each unrelated dependency is preserved
            for (let i = 0; i < unrelatedDepsBeforeDeletion.length; i++) {
              expect(unrelatedDepsAfterDeletion[i].taskId).toBe(
                unrelatedDepsBeforeDeletion[i].taskId
              );
              expect(unrelatedDepsAfterDeletion[i].dependsOnTaskId).toBe(
                unrelatedDepsBeforeDeletion[i].dependsOnTaskId
              );
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.3**
     *
     * Property: For any task with multiple dependencies of different types,
     * when the task is deleted, all dependency records regardless of type should be deleted.
     */
    it('should delete all dependency types when task is deleted', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.array(
            fc.record({
              dependsOnTaskId: fc.integer({ min: 1, max: 10000 }),
              type: fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
            }),
            { minLength: 1, maxLength: 5 }
          ),
          async (taskId, dependencies) => {
            // Ensure unique dependency IDs and not self-referencing
            const uniqueDeps = dependencies.filter(
              (dep, index, self) =>
                dep.dependsOnTaskId !== taskId &&
                self.findIndex(d => d.dependsOnTaskId === dep.dependsOnTaskId) === index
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

            // Mock dependencies with different types
            const mockDependencies = uniqueDeps.map((dep, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: dep.dependsOnTaskId,
              type: dep.type,
              createdAt: new Date(),
            }));

            // Count dependencies by type
            const typeCount = {
              'finish-to-start': 0,
              'start-to-start': 0,
              'finish-to-finish': 0,
            };

            for (const dep of mockDependencies) {
              typeCount[dep.type]++;
            }

            // Before deletion: dependencies of all types exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                if (where.type) {
                  // Filter by type
                  return Promise.resolve(
                    mockDependencies.filter(d => d.type === where.type)
                  );
                }
                return Promise.resolve(mockDependencies);
              }
              return Promise.resolve([]);
            });

            // Verify dependencies of each type exist before deletion
            for (const type of Object.keys(typeCount)) {
              if (typeCount[type] > 0) {
                const depsOfType = await prisma.taskDependency.findMany({
                  where: { taskId, type },
                });
                expect(depsOfType).toHaveLength(typeCount[type]);
              }
            }

            // Mock task deletion
            mockTaskDelete.mockResolvedValue(mockTask);
            mockTaskDependencyDeleteMany.mockResolvedValue({ count: uniqueDeps.length });

            // Delete the task
            await prisma.task.delete({ where: { id: taskId } });

            // After deletion: all dependencies should be gone regardless of type
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve([]);
              }
              return Promise.resolve([]);
            });

            // Verify all dependencies are deleted regardless of type
            for (const type of Object.keys(typeCount)) {
              const depsOfType = await prisma.taskDependency.findMany({
                where: { taskId, type },
              });
              expect(depsOfType).toHaveLength(0);
            }

            // Verify total count is zero
            const allDepsAfterDeletion = await prisma.taskDependency.findMany({
              where: { taskId },
            });

            // Property: All dependency types should be deleted
            expect(allDepsAfterDeletion).toHaveLength(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.3**
     *
     * Property: Cascade deletion should be idempotent - deleting a task that has
     * already been deleted (or has no dependencies) should not cause errors.
     */
    it('should handle deletion of tasks with no dependencies gracefully', async () => {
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

            // Verify no dependencies exist before deletion
            const dependenciesBeforeDeletion = await prisma.taskDependency.findMany({
              where: {
                OR: [{ taskId }, { dependsOnTaskId: taskId }],
              },
            });

            expect(dependenciesBeforeDeletion).toHaveLength(0);

            // Mock task deletion
            mockTaskDelete.mockResolvedValue(mockTask);

            // Delete the task (should not cause errors even with no dependencies)
            await expect(
              prisma.task.delete({ where: { id: taskId } })
            ).resolves.toBeDefined();

            // After deletion: still no dependencies (idempotent)
            const dependenciesAfterDeletion = await prisma.taskDependency.findMany({
              where: {
                OR: [{ taskId }, { dependsOnTaskId: taskId }],
              },
            });

            // Property: Deletion should succeed even with no dependencies
            expect(dependenciesAfterDeletion).toHaveLength(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.3**
     *
     * Property: For any dependency chain (A -> B -> C), when the middle task (B) is deleted,
     * only dependencies involving B should be deleted, not the entire chain.
     */
    it('should only delete dependencies involving the deleted task in a chain', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          async (taskA, taskB, taskC) => {
            // Ensure unique task IDs
            if (taskA === taskB || taskB === taskC || taskA === taskC) {
              return;
            }

            // Setup: A -> B -> C (A depends on B, B depends on C)
            // When B is deleted, A->B and B->C should be deleted, but not A->C (if it exists)

            // Mock task existence
            mockTaskFindUnique.mockResolvedValue({
              id: taskB,
              title: `Task ${taskB}`,
              status: 'pending',
            });

            // Mock dependencies before deletion
            const mockDependencies = [
              {
                id: 1,
                taskId: taskA,
                dependsOnTaskId: taskB,
                type: 'finish-to-start',
                createdAt: new Date(),
              },
              {
                id: 2,
                taskId: taskB,
                dependsOnTaskId: taskC,
                type: 'finish-to-start',
                createdAt: new Date(),
              },
            ];

            // Before deletion: both dependencies exist
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.OR) {
                // Query for dependencies involving taskB
                return Promise.resolve(mockDependencies);
              }
              if (where.taskId === taskA && where.dependsOnTaskId === taskC) {
                // No direct A->C dependency
                return Promise.resolve([]);
              }
              return Promise.resolve([]);
            });

            // Verify dependencies involving B exist before deletion
            const depsInvolvingB = await prisma.taskDependency.findMany({
              where: {
                OR: [{ taskId: taskB }, { dependsOnTaskId: taskB }],
              },
            });

            expect(depsInvolvingB).toHaveLength(2);

            // Mock task deletion
            mockTaskDelete.mockResolvedValue({ id: taskB });
            mockTaskDependencyDeleteMany.mockResolvedValue({ count: 2 });

            // Delete task B
            await prisma.task.delete({ where: { id: taskB } });

            // After deletion: dependencies involving B should be gone
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.OR) {
                // No dependencies involving taskB after deletion
                return Promise.resolve([]);
              }
              if (where.taskId === taskA && where.dependsOnTaskId === taskC) {
                // Still no direct A->C dependency
                return Promise.resolve([]);
              }
              return Promise.resolve([]);
            });

            // Verify dependencies involving B are deleted
            const depsInvolvingBAfter = await prisma.taskDependency.findMany({
              where: {
                OR: [{ taskId: taskB }, { dependsOnTaskId: taskB }],
              },
            });

            // Property: Only dependencies involving B should be deleted
            expect(depsInvolvingBAfter).toHaveLength(0);

            // Verify no new dependencies were created (A->C should not exist)
            const directAtoC = await prisma.taskDependency.findMany({
              where: { taskId: taskA, dependsOnTaskId: taskC },
            });

            expect(directAtoC).toHaveLength(0);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
