/**
 * Property-Based Tests for Critical Path Calculation
 * Feature: advanced-task-manager-improvements
 * Task: 2.18 Property Test: Kritik yol doğruluğu
 *
 * **Feature: advanced-task-manager-improvements, Property 9: Kritik Yol Doğruluğu**
 * **Validates: Requirements 2.7**
 *
 * Property: For any task network, the calculated critical path should be
 * the longest path from start to finish in the dependency graph.
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import fc from 'fast-check';

// Create mock functions at module level
const mockTaskFindMany = jest.fn();

// Mock Prisma using unstable_mockModule for ESM compatibility
jest.unstable_mockModule('../../lib/prisma.js', () => ({
  __esModule: true,
  default: {
    task: {
      findMany: mockTaskFindMany,
    },
  },
}));

// Dynamic import after mocking
const { default: DependencyService } = await import('../../services/DependencyService.js');

/**
 * Helper function to calculate all paths in a DAG
 * @param {Map} adjacencyList - Map of taskId to array of dependent task IDs
 * @param {Map} taskMap - Map of taskId to task object
 * @param {number} startNode - Starting node ID
 * @param {Set} endNodes - Set of end node IDs
 * @returns {Array} - Array of paths with their total durations
 */
function findAllPaths(adjacencyList, taskMap, startNode, endNodes) {
  const paths = [];
  const visited = new Set();

  function dfs(currentNode, currentPath, currentDuration) {
    const task = taskMap.get(currentNode);
    const taskDuration = task?.estimatedHours || 1;
    const newPath = [...currentPath, currentNode];
    const newDuration = currentDuration + taskDuration;

    // If this is an end node (no dependents), record the path
    const neighbors = adjacencyList.get(currentNode) || [];
    if (neighbors.length === 0 || endNodes.has(currentNode)) {
      paths.push({
        path: newPath,
        duration: newDuration,
        tasks: newPath.map(id => taskMap.get(id)),
      });
      return;
    }

    // Continue exploring
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        dfs(neighbor, newPath, newDuration);
      }
    }
  }

  dfs(startNode, [], 0);
  return paths;
}

/**
 * Helper function to find the longest path in a DAG
 * @param {Map} adjacencyList - Map of taskId to array of dependent task IDs
 * @param {Map} taskMap - Map of taskId to task object
 * @param {Array} startNodes - Array of start node IDs
 * @returns {Object} - Longest path info
 */
function findLongestPath(adjacencyList, taskMap, startNodes) {
  let longestPath = null;
  let maxDuration = 0;

  // Find all end nodes
  const allNodes = new Set([...adjacencyList.keys()]);
  const endNodes = new Set();
  for (const nodeId of allNodes) {
    const neighbors = adjacencyList.get(nodeId) || [];
    if (neighbors.length === 0) {
      endNodes.add(nodeId);
    }
  }

  // Find all paths from each start node
  for (const startNode of startNodes) {
    const paths = findAllPaths(adjacencyList, taskMap, startNode, endNodes);
    for (const pathInfo of paths) {
      if (pathInfo.duration > maxDuration) {
        maxDuration = pathInfo.duration;
        longestPath = pathInfo;
      }
    }
  }

  return {
    path: longestPath?.path || [],
    duration: maxDuration,
    tasks: longestPath?.tasks || [],
  };
}

/**
 * Arbitrary generator for task dependency graphs (DAGs)
 * Generates valid directed acyclic graphs with tasks and dependencies
 */
function taskDependencyGraphArbitrary() {
  return fc
    .record({
      numTasks: fc.integer({ min: 2, max: 10 }),
      seed: fc.integer({ min: 1, max: 10000 }),
    })
    .chain(({ numTasks, seed }) => {
      // Generate task IDs
      const taskIds = Array.from({ length: numTasks }, (_, i) => seed + i);

      // Generate tasks with estimated hours
      return fc
        .array(
          fc.record({
            estimatedHours: fc.integer({ min: 1, max: 10 }),
          }),
          { minLength: numTasks, maxLength: numTasks }
        )
        .map(taskConfigs => {
          const tasks = taskIds.map((id, index) => ({
            id,
            title: `Task ${id}`,
            status: 'pending',
            estimatedHours: taskConfigs[index].estimatedHours,
            dueDate: new Date(),
            dependencies: [],
          }));

          // Generate dependencies ensuring DAG property
          // Only allow dependencies from higher index to lower index (ensures no cycles)
          for (let i = 0; i < tasks.length; i++) {
            const possibleDependencies = tasks.slice(i + 1);
            if (possibleDependencies.length > 0) {
              // Randomly select 0-2 dependencies
              const numDeps = Math.min(
                Math.floor(Math.random() * 3),
                possibleDependencies.length
              );
              const selectedDeps = possibleDependencies
                .sort(() => Math.random() - 0.5)
                .slice(0, numDeps);

              tasks[i].dependencies = selectedDeps.map(dep => ({
                dependsOnTaskId: dep.id,
                type: 'finish-to-start',
              }));
            }
          }

          return tasks;
        });
    });
}

describe('Critical Path Calculation - Property-Based Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Property 9: Kritik Yol Doğruluğu', () => {
    /**
     * **Validates: Requirements 2.7**
     *
     * Property: For any task dependency graph, the calculated critical path
     * should be the longest path from start to finish.
     */
    it('should calculate the longest path as the critical path', async () => {
      await fc.assert(
        fc.asyncProperty(taskDependencyGraphArbitrary(), async (tasks) => {
          // Mock the database response
          mockTaskFindMany.mockResolvedValue(tasks);

          // Calculate critical path using the service
          const result = await DependencyService.calculateCriticalPath();

          // Build adjacency list for verification
          const taskMap = new Map(tasks.map(t => [t.id, t]));
          const adjacencyList = new Map();

          // Initialize adjacency list
          for (const task of tasks) {
            adjacencyList.set(task.id, []);
          }

          // Build adjacency list (from dependencies to dependents)
          for (const task of tasks) {
            for (const dep of task.dependencies) {
              if (adjacencyList.has(dep.dependsOnTaskId)) {
                adjacencyList.get(dep.dependsOnTaskId).push(task.id);
              }
            }
          }

          // Find start nodes (tasks with no dependencies)
          const startNodes = tasks
            .filter(t => t.dependencies.length === 0)
            .map(t => t.id);

          // Calculate expected longest path
          const expected = findLongestPath(adjacencyList, taskMap, startNodes);

          // Property 1: Critical path duration should match the longest path
          expect(result.totalDuration).toBe(expected.duration);

          // Property 2: Critical path should not be empty if there are tasks
          if (tasks.length > 0) {
            expect(result.criticalPath.length).toBeGreaterThan(0);
          }

          // Property 3: All tasks in critical path should be connected
          for (let i = 0; i < result.criticalPath.length - 1; i++) {
            const currentTask = result.criticalPath[i];
            const nextTask = result.criticalPath[i + 1];

            // Find the next task in the original tasks array
            const originalNextTask = tasks.find(t => t.id === nextTask.id);

            // Check if current task is in next task's dependencies
            const isConnected = originalNextTask.dependencies.some(
              dep => dep.dependsOnTaskId === currentTask.id
            );

            expect(isConnected).toBe(true);
          }

          // Property 4: Total duration should equal sum of task durations in path
          const calculatedDuration = result.criticalPath.reduce(
            (sum, task) => sum + (task.estimatedHours || 1),
            0
          );
          expect(result.totalDuration).toBe(calculatedDuration);

          jest.clearAllMocks();
        }),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: For a linear chain of tasks (A->B->C->D),
     * the critical path should include all tasks in order.
     */
    it('should identify linear chains as the critical path', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 1, max: 10 }), { minLength: 3, maxLength: 6 }),
          fc.integer({ min: 1, max: 10000 }),
          async (durations, startId) => {
            // Create a linear chain of tasks
            const tasks = durations.map((duration, index) => ({
              id: startId + index,
              title: `Task ${startId + index}`,
              status: 'pending',
              estimatedHours: duration,
              dueDate: new Date(),
              dependencies:
                index === 0
                  ? []
                  : [
                      {
                        dependsOnTaskId: startId + index - 1,
                        type: 'finish-to-start',
                      },
                    ],
            }));

            mockTaskFindMany.mockResolvedValue(tasks);

            const result = await DependencyService.calculateCriticalPath();

            // Property: Critical path should include all tasks
            expect(result.criticalPath.length).toBe(tasks.length);

            // Property: Tasks should be in correct order
            for (let i = 0; i < result.criticalPath.length; i++) {
              expect(result.criticalPath[i].id).toBe(tasks[i].id);
            }

            // Property: Total duration should be sum of all durations
            const expectedDuration = durations.reduce((sum, d) => sum + d, 0);
            expect(result.totalDuration).toBe(expectedDuration);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: For parallel paths, the critical path should be the longer one.
     */
    it('should choose the longer path when multiple parallel paths exist', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }),
          fc.integer({ min: 1, max: 10 }),
          fc.integer({ min: 1, max: 10000 }),
          async (pathADuration, pathBDuration, startId) => {
            // Create a diamond pattern: Start -> A -> End, Start -> B -> End
            const tasks = [
              {
                id: startId,
                title: `Start Task`,
                status: 'pending',
                estimatedHours: 1,
                dueDate: new Date(),
                dependencies: [],
              },
              {
                id: startId + 1,
                title: `Path A`,
                status: 'pending',
                estimatedHours: pathADuration,
                dueDate: new Date(),
                dependencies: [
                  {
                    dependsOnTaskId: startId,
                    type: 'finish-to-start',
                  },
                ],
              },
              {
                id: startId + 2,
                title: `Path B`,
                status: 'pending',
                estimatedHours: pathBDuration,
                dueDate: new Date(),
                dependencies: [
                  {
                    dependsOnTaskId: startId,
                    type: 'finish-to-start',
                  },
                ],
              },
              {
                id: startId + 3,
                title: `End Task`,
                status: 'pending',
                estimatedHours: 1,
                dueDate: new Date(),
                dependencies: [
                  {
                    dependsOnTaskId: startId + 1,
                    type: 'finish-to-start',
                  },
                  {
                    dependsOnTaskId: startId + 2,
                    type: 'finish-to-start',
                  },
                ],
              },
            ];

            mockTaskFindMany.mockResolvedValue(tasks);

            const result = await DependencyService.calculateCriticalPath();

            // Property: Critical path should include the longer parallel path
            const expectedDuration = 1 + Math.max(pathADuration, pathBDuration) + 1;
            expect(result.totalDuration).toBe(expectedDuration);

            // Property: Critical path should include start and end tasks
            expect(result.criticalPath[0].id).toBe(startId);
            expect(result.criticalPath[result.criticalPath.length - 1].id).toBe(
              startId + 3
            );

            // Property: Critical path should include the longer middle task
            const longerPathId =
              pathADuration >= pathBDuration ? startId + 1 : startId + 2;
            const criticalPathIds = result.criticalPath.map(t => t.id);
            expect(criticalPathIds).toContain(longerPathId);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: For a single task with no dependencies,
     * the critical path should be that single task.
     */
    it('should handle single task as critical path', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }),
          fc.integer({ min: 1, max: 10000 }),
          async (duration, taskId) => {
            const tasks = [
              {
                id: taskId,
                title: `Single Task`,
                status: 'pending',
                estimatedHours: duration,
                dueDate: new Date(),
                dependencies: [],
              },
            ];

            mockTaskFindMany.mockResolvedValue(tasks);

            const result = await DependencyService.calculateCriticalPath();

            // Property: Critical path should contain only this task
            expect(result.criticalPath.length).toBe(1);
            expect(result.criticalPath[0].id).toBe(taskId);

            // Property: Duration should match task duration
            expect(result.totalDuration).toBe(duration);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: For tasks with no dependencies (all parallel),
     * the critical path should be the longest single task.
     */
    it('should identify longest task when all tasks are independent', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 1, max: 10 }), { minLength: 2, maxLength: 5 }),
          fc.integer({ min: 1, max: 10000 }),
          async (durations, startId) => {
            const tasks = durations.map((duration, index) => ({
              id: startId + index,
              title: `Task ${startId + index}`,
              status: 'pending',
              estimatedHours: duration,
              dueDate: new Date(),
              dependencies: [],
            }));

            mockTaskFindMany.mockResolvedValue(tasks);

            const result = await DependencyService.calculateCriticalPath();

            // Property: Critical path should be the longest task
            const maxDuration = Math.max(...durations);
            expect(result.totalDuration).toBe(maxDuration);

            // Property: Critical path should contain only one task
            expect(result.criticalPath.length).toBe(1);

            // Property: That task should have the maximum duration
            expect(result.criticalPath[0].estimatedHours).toBe(maxDuration);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: Empty task list should return empty critical path.
     */
    it('should handle empty task list gracefully', async () => {
      mockTaskFindMany.mockResolvedValue([]);

      const result = await DependencyService.calculateCriticalPath();

      // Property: Empty input should produce empty output
      expect(result.criticalPath).toEqual([]);
      expect(result.totalDuration).toBe(0);

      jest.clearAllMocks();
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: Tasks with default duration (1 hour) should be handled correctly.
     */
    it('should use default duration when estimatedHours is not set', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 2, max: 5 }),
          fc.integer({ min: 1, max: 10000 }),
          async (numTasks, startId) => {
            // Create linear chain without estimatedHours
            const tasks = Array.from({ length: numTasks }, (_, index) => ({
              id: startId + index,
              title: `Task ${startId + index}`,
              status: 'pending',
              estimatedHours: null, // No duration specified
              dueDate: new Date(),
              dependencies:
                index === 0
                  ? []
                  : [
                      {
                        dependsOnTaskId: startId + index - 1,
                        type: 'finish-to-start',
                      },
                    ],
            }));

            mockTaskFindMany.mockResolvedValue(tasks);

            const result = await DependencyService.calculateCriticalPath();

            // Property: Should use default duration of 1 hour per task
            expect(result.totalDuration).toBe(numTasks);

            // Property: All tasks should be in critical path
            expect(result.criticalPath.length).toBe(numTasks);

            jest.clearAllMocks();
          }
        ),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: Critical path should be deterministic for the same input.
     */
    it('should produce consistent results for the same input', async () => {
      await fc.assert(
        fc.asyncProperty(taskDependencyGraphArbitrary(), async (tasks) => {
          // Calculate critical path twice with same input
          mockTaskFindMany.mockResolvedValue(tasks);
          const result1 = await DependencyService.calculateCriticalPath();

          mockTaskFindMany.mockResolvedValue(tasks);
          const result2 = await DependencyService.calculateCriticalPath();

          // Property: Results should be identical
          expect(result1.totalDuration).toBe(result2.totalDuration);
          expect(result1.criticalPath.length).toBe(result2.criticalPath.length);

          // Property: Task IDs in critical path should match
          const ids1 = result1.criticalPath.map(t => t.id);
          const ids2 = result2.criticalPath.map(t => t.id);
          expect(ids1).toEqual(ids2);

          jest.clearAllMocks();
        }),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: Start nodes should be tasks with no dependencies.
     */
    it('should correctly identify start nodes', async () => {
      await fc.assert(
        fc.asyncProperty(taskDependencyGraphArbitrary(), async (tasks) => {
          mockTaskFindMany.mockResolvedValue(tasks);

          const result = await DependencyService.calculateCriticalPath();

          // Property: All start nodes should have no dependencies
          if (result.startNodes) {
            for (const startNode of result.startNodes) {
              const task = tasks.find(t => t.id === startNode.id);
              expect(task).toBeDefined();
              expect(task.dependencies.length).toBe(0);
            }
          }

          jest.clearAllMocks();
        }),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: End nodes should be tasks with no dependents.
     */
    it('should correctly identify end nodes', async () => {
      await fc.assert(
        fc.asyncProperty(taskDependencyGraphArbitrary(), async (tasks) => {
          mockTaskFindMany.mockResolvedValue(tasks);

          const result = await DependencyService.calculateCriticalPath();

          // Build set of tasks that are dependencies
          const tasksWithDependents = new Set();
          for (const task of tasks) {
            for (const dep of task.dependencies) {
              tasksWithDependents.add(dep.dependsOnTaskId);
            }
          }

          // Property: All end nodes should have no dependents
          if (result.endNodes) {
            for (const endNode of result.endNodes) {
              expect(tasksWithDependents.has(endNode.id)).toBe(false);
            }
          }

          jest.clearAllMocks();
        }),
        { numRuns: 100 }
      );
    });

    /**
     * **Validates: Requirements 2.7**
     *
     * Property: Critical path should start with a start node and end with an end node.
     */
    it('should have critical path from start to end nodes', async () => {
      await fc.assert(
        fc.asyncProperty(taskDependencyGraphArbitrary(), async (tasks) => {
          if (tasks.length === 0) return;

          mockTaskFindMany.mockResolvedValue(tasks);

          const result = await DependencyService.calculateCriticalPath();

          if (result.criticalPath.length === 0) return;

          // Find start nodes (no dependencies)
          const startNodeIds = tasks
            .filter(t => t.dependencies.length === 0)
            .map(t => t.id);

          // Find end nodes (no dependents)
          const tasksWithDependents = new Set();
          for (const task of tasks) {
            for (const dep of task.dependencies) {
              tasksWithDependents.add(dep.dependsOnTaskId);
            }
          }
          const endNodeIds = tasks
            .filter(t => !tasksWithDependents.has(t.id))
            .map(t => t.id);

          // Property: First task in critical path should be a start node
          expect(startNodeIds).toContain(result.criticalPath[0].id);

          // Property: Last task in critical path should be an end node
          expect(endNodeIds).toContain(
            result.criticalPath[result.criticalPath.length - 1].id
          );

          jest.clearAllMocks();
        }),
        { numRuns: 100 }
      );
    });
  });
});
