/**
 * Property-Based Tests for Task Dependencies Round-Trip
 * Feature: advanced-task-manager-improvements
 * Task: 2.12 Property Test: Bağımlılık round-trip
 *
 * **Feature: advanced-task-manager-improvements, Property 3: Bağımlılık Round-Trip**
 * **Validates: Requirements 2.1**
 *
 * Property: For any two tasks, when a dependency is created between them and then queried,
 * the same dependency relationship should be returned with all properties intact.
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindUnique = jest.fn();
const mockTaskDependencyCreate = jest.fn();
const mockTaskDependencyFindUnique = jest.fn();
const mockTaskDependencyFindMany = jest.fn();
const mockActivityCreate = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findUnique: mockTaskFindUnique,
    },
    taskDependency: {
      create: mockTaskDependencyCreate,
      findUnique: mockTaskDependencyFindUnique,
      findMany: mockTaskDependencyFindMany,
    },
    activity: {
      create: mockActivityCreate,
    },
  },
}));

// Dynamic import after mocking
const { default: DependencyService } = await import('../../services/DependencyService.js');

describe('Task Dependencies - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 3: Bağımlılık Round-Trip', () => {
    /**
     * **Validates: Requirements 2.1**
     *
     * Property: For any two tasks (taskId, dependsOnTaskId) and dependency type,
     * when a dependency is created and then retrieved:
     * - The retrieved taskId should match the original taskId
     * - The retrieved dependsOnTaskId should match the original dependsOnTaskId
     * - The retrieved type should match the original type
     * - The dependency should be queryable from both getDependencies and getDependents
     */
    it('should preserve all dependency properties through create and retrieve cycle', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          fc.integer({ min: 1, max: 1000 }),
          async (taskId, dependsOnTaskId, type, userId) => {
            // Skip if taskId equals dependsOnTaskId (self-dependency not allowed)
            if (taskId === dependsOnTaskId) {
              return;
            }

            const dependencyId = Math.floor(Math.random() * 10000) + 1;

            // Mock task existence
            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) {
                return Promise.resolve(mockTask);
              }
              if (where.id === dependsOnTaskId) {
                return Promise.resolve(mockDependsOnTask);
              }
              return Promise.resolve(null);
            });

            // Mock no existing dependency
            mockTaskDependencyFindUnique.mockResolvedValue(null);

            // Mock no cycle detection (empty dependencies)
            mockTaskDependencyFindMany.mockResolvedValue([]);

            // Mock created dependency
            const mockCreatedDependency = {
              id: dependencyId,
              taskId,
              dependsOnTaskId,
              type,
              createdAt: new Date(),
              task: mockTask,
              dependsOnTask: mockDependsOnTask,
            };

            mockTaskDependencyCreate.mockResolvedValue(mockCreatedDependency);

            // Mock activity creation (can fail silently)
            mockActivityCreate.mockResolvedValue({
              id: 1,
              taskId,
              userId,
              action: 'dependency_added',
              changes: JSON.stringify({
                dependsOnTaskId,
                dependsOnTaskTitle: mockDependsOnTask.title,
                type,
              }),
              timestamp: new Date(),
            });

            // Create the dependency
            const createdDependency = await DependencyService.addDependency(
              taskId,
              dependsOnTaskId,
              type,
              userId
            );

            // Verify created dependency properties
            expect(createdDependency.taskId).toBe(taskId);
            expect(createdDependency.dependsOnTaskId).toBe(dependsOnTaskId);
            expect(createdDependency.type).toBe(type);
            expect(createdDependency.id).toBe(dependencyId);

            // Mock getDependencies call
            const mockDependenciesForTask = [
              {
                id: dependencyId,
                taskId,
                dependsOnTaskId,
                type,
                createdAt: mockCreatedDependency.createdAt,
                dependsOnTask: mockDependsOnTask,
              },
            ];

            mockTaskDependencyFindMany.mockResolvedValue(mockDependenciesForTask);

            // Retrieve dependencies
            const retrievedDependencies = await DependencyService.getDependencies(taskId);

            // Verify round-trip: retrieved dependency matches created dependency
            expect(retrievedDependencies).toHaveLength(1);
            const retrievedDependency = retrievedDependencies[0];

            expect(retrievedDependency.taskId).toBe(taskId);
            expect(retrievedDependency.taskId).toBe(createdDependency.taskId);

            expect(retrievedDependency.dependsOnTaskId).toBe(dependsOnTaskId);
            expect(retrievedDependency.dependsOnTaskId).toBe(createdDependency.dependsOnTaskId);

            expect(retrievedDependency.type).toBe(type);
            expect(retrievedDependency.type).toBe(createdDependency.type);

            expect(retrievedDependency.id).toBe(dependencyId);
            expect(retrievedDependency.id).toBe(createdDependency.id);

            // Verify task details are included
            expect(retrievedDependency.dependsOnTask).toBeDefined();
            expect(retrievedDependency.dependsOnTask.id).toBe(dependsOnTaskId);
            expect(retrievedDependency.dependsOnTask.title).toBe(mockDependsOnTask.title);

            // Verify the dependency was created with correct parameters
            expect(mockTaskDependencyCreate).toHaveBeenCalledWith({
              data: {
                taskId,
                dependsOnTaskId,
                type,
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

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.1**
     *
     * Property: Dependencies should be queryable from both directions:
     * - getDependencies(taskId) returns tasks that taskId depends on
     * - getDependents(dependsOnTaskId) returns tasks that depend on dependsOnTaskId
     */
    it('should allow querying dependencies from both task and dependent perspectives', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          async (taskId, dependsOnTaskId, type) => {
            // Skip if taskId equals dependsOnTaskId
            if (taskId === dependsOnTaskId) {
              return;
            }

            const dependencyId = Math.floor(Math.random() * 10000) + 1;

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'pending',
              priority: 'medium',
            };

            // Mock getDependencies (tasks that taskId depends on)
            const mockDependenciesResult = [
              {
                id: dependencyId,
                taskId,
                dependsOnTaskId,
                type,
                createdAt: new Date(),
                dependsOnTask: mockDependsOnTask,
              },
            ];

            // Mock getDependents (tasks that depend on dependsOnTaskId)
            const mockDependentsResult = [
              {
                id: dependencyId,
                taskId,
                dependsOnTaskId,
                type,
                createdAt: new Date(),
                task: mockTask,
              },
            ];

            // Setup mock to return different results based on query
            mockTaskDependencyFindMany.mockImplementation(({ where }) => {
              if (where.taskId === taskId) {
                return Promise.resolve(mockDependenciesResult);
              }
              if (where.dependsOnTaskId === dependsOnTaskId) {
                return Promise.resolve(mockDependentsResult);
              }
              return Promise.resolve([]);
            });

            // Query from task perspective (what does taskId depend on?)
            const dependencies = await DependencyService.getDependencies(taskId);

            expect(dependencies).toHaveLength(1);
            expect(dependencies[0].taskId).toBe(taskId);
            expect(dependencies[0].dependsOnTaskId).toBe(dependsOnTaskId);
            expect(dependencies[0].type).toBe(type);
            expect(dependencies[0].dependsOnTask.id).toBe(dependsOnTaskId);

            // Query from dependent perspective (what depends on dependsOnTaskId?)
            const dependents = await DependencyService.getDependents(dependsOnTaskId);

            expect(dependents).toHaveLength(1);
            expect(dependents[0].taskId).toBe(taskId);
            expect(dependents[0].dependsOnTaskId).toBe(dependsOnTaskId);
            expect(dependents[0].type).toBe(type);
            expect(dependents[0].task.id).toBe(taskId);

            // Verify both queries return the same dependency relationship
            expect(dependencies[0].id).toBe(dependents[0].id);
            expect(dependencies[0].type).toBe(dependents[0].type);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.1**
     *
     * Property: All three dependency types should be preserved through round-trip
     */
    it('should preserve all dependency types through round-trip', async () => {
      const dependencyTypes = ['finish-to-start', 'start-to-start', 'finish-to-finish'];

      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 0, max: 2 }),
          async (taskId, dependsOnTaskId, typeIndex) => {
            // Skip if taskId equals dependsOnTaskId
            if (taskId === dependsOnTaskId) {
              return;
            }

            const type = dependencyTypes[typeIndex];
            const dependencyId = Math.floor(Math.random() * 10000) + 1;

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);
            mockTaskDependencyFindMany.mockResolvedValue([]);

            const mockCreatedDependency = {
              id: dependencyId,
              taskId,
              dependsOnTaskId,
              type,
              createdAt: new Date(),
              task: mockTask,
              dependsOnTask: mockDependsOnTask,
            };

            mockTaskDependencyCreate.mockResolvedValue(mockCreatedDependency);
            mockActivityCreate.mockResolvedValue({ id: 1 });

            // Create dependency
            const created = await DependencyService.addDependency(taskId, dependsOnTaskId, type);

            // Verify type is preserved
            expect(created.type).toBe(type);
            expect(dependencyTypes).toContain(created.type);

            // Mock retrieval
            mockTaskDependencyFindMany.mockResolvedValue([mockCreatedDependency]);

            // Retrieve dependency
            const retrieved = await DependencyService.getDependencies(taskId);

            expect(retrieved).toHaveLength(1);
            expect(retrieved[0].type).toBe(type);
            expect(retrieved[0].type).toBe(created.type);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.1**
     *
     * Property: Multiple dependencies for the same task should all be preserved
     */
    it('should preserve multiple dependencies for a single task through round-trip', async () => {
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
          async (taskId, dependenciesData) => {
            // Filter out self-dependencies and duplicates
            const uniqueDependencies = dependenciesData.filter(
              (dep, index, self) =>
                dep.dependsOnTaskId !== taskId &&
                self.findIndex(d => d.dependsOnTaskId === dep.dependsOnTaskId) === index
            );

            if (uniqueDependencies.length === 0) {
              return;
            }

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            // Mock all dependencies
            const mockDependencies = uniqueDependencies.map((dep, index) => ({
              id: index + 1,
              taskId,
              dependsOnTaskId: dep.dependsOnTaskId,
              type: dep.type,
              createdAt: new Date(Date.now() - (uniqueDependencies.length - index) * 1000),
              dependsOnTask: {
                id: dep.dependsOnTaskId,
                title: `Task ${dep.dependsOnTaskId}`,
                status: 'pending',
                priority: 'medium',
              },
            }));

            mockTaskDependencyFindMany.mockResolvedValue(mockDependencies);

            // Retrieve all dependencies
            const retrieved = await DependencyService.getDependencies(taskId);

            // Verify all dependencies are preserved
            expect(retrieved).toHaveLength(uniqueDependencies.length);

            for (let i = 0; i < uniqueDependencies.length; i++) {
              const original = uniqueDependencies[i];
              const found = retrieved.find(r => r.dependsOnTaskId === original.dependsOnTaskId);

              expect(found).toBeDefined();
              expect(found.taskId).toBe(taskId);
              expect(found.dependsOnTaskId).toBe(original.dependsOnTaskId);
              expect(found.type).toBe(original.type);
            }

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.1**
     *
     * Property: Dependency timestamps should be preserved and consistent
     */
    it('should preserve createdAt timestamp through round-trip', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10000 }),
          fc.integer({ min: 1, max: 10000 }),
          fc.constantFrom('finish-to-start', 'start-to-start', 'finish-to-finish'),
          fc.date({ min: new Date('2020-01-01'), max: new Date('2025-12-31') }),
          async (taskId, dependsOnTaskId, type, createdAt) => {
            // Skip if taskId equals dependsOnTaskId
            if (taskId === dependsOnTaskId) {
              return;
            }

            const dependencyId = Math.floor(Math.random() * 10000) + 1;

            const mockTask = {
              id: taskId,
              title: `Task ${taskId}`,
              status: 'pending',
              priority: 'medium',
            };

            const mockDependsOnTask = {
              id: dependsOnTaskId,
              title: `Task ${dependsOnTaskId}`,
              status: 'pending',
              priority: 'medium',
            };

            mockTaskFindUnique.mockImplementation(({ where }) => {
              if (where.id === taskId) return Promise.resolve(mockTask);
              if (where.id === dependsOnTaskId) return Promise.resolve(mockDependsOnTask);
              return Promise.resolve(null);
            });

            mockTaskDependencyFindUnique.mockResolvedValue(null);
            mockTaskDependencyFindMany.mockResolvedValue([]);

            const mockCreatedDependency = {
              id: dependencyId,
              taskId,
              dependsOnTaskId,
              type,
              createdAt,
              task: mockTask,
              dependsOnTask: mockDependsOnTask,
            };

            mockTaskDependencyCreate.mockResolvedValue(mockCreatedDependency);
            mockActivityCreate.mockResolvedValue({ id: 1 });

            // Create dependency
            const created = await DependencyService.addDependency(taskId, dependsOnTaskId, type);

            expect(created.createdAt).toEqual(createdAt);

            // Mock retrieval
            mockTaskDependencyFindMany.mockResolvedValue([mockCreatedDependency]);

            // Retrieve dependency
            const retrieved = await DependencyService.getDependencies(taskId);

            expect(retrieved).toHaveLength(1);
            expect(retrieved[0].createdAt).toEqual(createdAt);
            expect(retrieved[0].createdAt).toEqual(created.createdAt);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
