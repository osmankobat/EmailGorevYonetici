import prisma from '../lib/prisma.js';

/**
 * Service for managing task dependencies, cycle detection, and critical path calculation
 */
class DependencyService {
  /**
   * Check if adding a dependency would create a cycle using DFS
   * @param {number} taskId - The task that will depend on another
   * @param {number} dependsOnTaskId - The task being depended upon
   * @returns {Promise<boolean>} - True if cycle would be created
   */
  async wouldCreateCycle(taskId, dependsOnTaskId) {
    // A task cannot depend on itself
    if (taskId === dependsOnTaskId) {
      return true;
    }

    const visited = new Set();
    const recursionStack = new Set();

    const dfs = async (currentTaskId) => {
      if (recursionStack.has(currentTaskId)) {
        return true; // Cycle detected
      }

      if (visited.has(currentTaskId)) {
        return false; // Already fully explored
      }

      visited.add(currentTaskId);
      recursionStack.add(currentTaskId);

      // Get all tasks that currentTaskId depends on
      const dependencies = await prisma.taskDependency.findMany({
        where: { taskId: currentTaskId },
        select: { dependsOnTaskId: true }
      });

      for (const dep of dependencies) {
        if (await dfs(dep.dependsOnTaskId)) {
          return true;
        }
      }

      recursionStack.delete(currentTaskId);
      return false;
    };

    // Check if dependsOnTaskId has a path back to taskId
    // This simulates adding taskId -> dependsOnTaskId and checking for cycles
    const tempDependencies = await prisma.taskDependency.findMany({
      where: { taskId: dependsOnTaskId },
      select: { dependsOnTaskId: true }
    });

    // Direct cycle check
    for (const dep of tempDependencies) {
      if (dep.dependsOnTaskId === taskId) {
        return true;
      }
    }

    // Check if any path from dependsOnTaskId leads to taskId
    visited.add(dependsOnTaskId);
    recursionStack.add(dependsOnTaskId);

    for (const dep of tempDependencies) {
      if (await dfs(dep.dependsOnTaskId)) {
        return true;
      }
    }

    // Also check if taskId already has a path to dependsOnTaskId (would create cycle)
    visited.clear();
    recursionStack.clear();

    const checkPath = async (from, to) => {
      if (from === to) return true;
      if (visited.has(from)) return false;

      visited.add(from);

      const deps = await prisma.taskDependency.findMany({
        where: { taskId: from },
        select: { dependsOnTaskId: true }
      });

      for (const dep of deps) {
        if (await checkPath(dep.dependsOnTaskId, to)) {
          return true;
        }
      }

      return false;
    };

    // If dependsOnTaskId already has a path to taskId, adding taskId->dependsOnTaskId creates cycle
    return await checkPath(dependsOnTaskId, taskId);
  }

  /**
   * Get all dependencies for a task (tasks it depends on)
   * @param {number} taskId
   * @returns {Promise<Array>}
   */
  async getDependencies(taskId) {
    return prisma.taskDependency.findMany({
      where: { taskId },
      include: {
        dependsOnTask: {
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            estimatedHours: true
          }
        }
      }
    });
  }

  /**
   * Get all dependents for a task (tasks that depend on it)
   * @param {number} taskId
   * @returns {Promise<Array>}
   */
  async getDependents(taskId) {
    return prisma.taskDependency.findMany({
      where: { dependsOnTaskId: taskId },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            estimatedHours: true
          }
        }
      }
    });
  }

  /**
   * Calculate the critical path for a set of tasks
   * Uses the longest path algorithm on the dependency DAG
   * @param {number[]} taskIds - Optional subset of task IDs to analyze
   * @returns {Promise<Object>} - Critical path info with tasks and total duration
   */
  async calculateCriticalPath(taskIds = null) {
    // Get all tasks with their dependencies
    const whereClause = taskIds ? { id: { in: taskIds } } : {};

    const tasks = await prisma.task.findMany({
      where: whereClause,
      select: {
        id: true,
        title: true,
        status: true,
        estimatedHours: true,
        dueDate: true,
        dependencies: {
          select: {
            dependsOnTaskId: true,
            type: true
          }
        }
      }
    });

    if (tasks.length === 0) {
      return { criticalPath: [], totalDuration: 0 };
    }

    // Build adjacency list and in-degree count
    const taskMap = new Map();
    const inDegree = new Map();
    const adjacencyList = new Map();

    for (const task of tasks) {
      taskMap.set(task.id, task);
      inDegree.set(task.id, 0);
      adjacencyList.set(task.id, []);
    }

    // Build graph (reversed for critical path - from dependencies to dependents)
    for (const task of tasks) {
      for (const dep of task.dependencies) {
        if (taskMap.has(dep.dependsOnTaskId)) {
          adjacencyList.get(dep.dependsOnTaskId).push(task.id);
          inDegree.set(task.id, (inDegree.get(task.id) || 0) + 1);
        }
      }
    }

    // Find starting nodes (tasks with no dependencies)
    const startNodes = [];
    for (const [taskId, degree] of inDegree) {
      if (degree === 0) {
        startNodes.push(taskId);
      }
    }

    // Calculate longest path using dynamic programming with topological sort
    const longestPath = new Map();
    const predecessor = new Map();

    for (const taskId of taskMap.keys()) {
      longestPath.set(taskId, 0);
      predecessor.set(taskId, null);
    }

    // Topological sort using Kahn's algorithm
    const queue = [...startNodes];
    const sortedOrder = [];

    while (queue.length > 0) {
      const current = queue.shift();
      sortedOrder.push(current);

      for (const neighbor of adjacencyList.get(current) || []) {
        inDegree.set(neighbor, inDegree.get(neighbor) - 1);
        if (inDegree.get(neighbor) === 0) {
          queue.push(neighbor);
        }
      }
    }

    // Calculate longest path
    for (const taskId of sortedOrder) {
      const task = taskMap.get(taskId);
      const taskDuration = task.estimatedHours || 1; // Default 1 hour if not set
      const currentPath = longestPath.get(taskId) + taskDuration;

      for (const neighbor of adjacencyList.get(taskId) || []) {
        if (currentPath > longestPath.get(neighbor)) {
          longestPath.set(neighbor, currentPath);
          predecessor.set(neighbor, taskId);
        }
      }
    }

    // Find the end node with maximum path length
    let maxLength = 0;
    let endNode = null;

    for (const [taskId, length] of longestPath) {
      const task = taskMap.get(taskId);
      const totalLength = length + (task.estimatedHours || 1);
      if (totalLength > maxLength) {
        maxLength = totalLength;
        endNode = taskId;
      }
    }

    // Reconstruct critical path
    const criticalPath = [];
    let current = endNode;

    while (current !== null) {
      const task = taskMap.get(current);
      criticalPath.unshift({
        id: task.id,
        title: task.title,
        status: task.status,
        estimatedHours: task.estimatedHours || 1,
        dueDate: task.dueDate
      });
      current = predecessor.get(current);
    }

    return {
      criticalPath,
      totalDuration: maxLength,
      startNodes: startNodes.map(id => ({
        id,
        title: taskMap.get(id)?.title
      })),
      endNodes: this._findEndNodes(taskMap, adjacencyList)
    };
  }

  /**
   * Find end nodes (tasks with no dependents)
   * @private
   */
  _findEndNodes(taskMap, adjacencyList) {
    const endNodes = [];
    for (const [taskId, neighbors] of adjacencyList) {
      if (neighbors.length === 0) {
        endNodes.push({
          id: taskId,
          title: taskMap.get(taskId)?.title
        });
      }
    }
    return endNodes;
  }

  /**
   * Get tasks that are blocked (have incomplete dependencies)
   * @param {number} taskId - Optional: get blocked status for specific task
   * @returns {Promise<Array>}
   */
  async getBlockedTasks(taskId = null) {
    const whereClause = taskId ? { taskId } : {};

    const dependencies = await prisma.taskDependency.findMany({
      where: whereClause,
      include: {
        task: {
          select: {
            id: true,
            title: true,
            status: true
          }
        },
        dependsOnTask: {
          select: {
            id: true,
            title: true,
            status: true
          }
        }
      }
    });

    // Group by task and check for incomplete dependencies
    const taskDeps = new Map();

    for (const dep of dependencies) {
      if (!taskDeps.has(dep.taskId)) {
        taskDeps.set(dep.taskId, {
          task: dep.task,
          dependencies: [],
          isBlocked: false
        });
      }

      const taskInfo = taskDeps.get(dep.taskId);
      taskInfo.dependencies.push(dep.dependsOnTask);

      if (dep.dependsOnTask.status !== 'completed') {
        taskInfo.isBlocked = true;
      }
    }

    // Return only blocked tasks
    const blockedTasks = [];
    for (const [, info] of taskDeps) {
      if (info.isBlocked && info.task.status !== 'completed') {
        blockedTasks.push({
          ...info.task,
          isBlocked: true,
          blockedBy: info.dependencies
            .filter(d => d.status !== 'completed')
            .map(d => ({ id: d.id, title: d.title, status: d.status }))
        });
      }
    }

    return blockedTasks;
  }

  /**
   * Validate if a task can be marked as complete
   * @param {number} taskId
   * @returns {Promise<{canComplete: boolean, blockedBy: Array}>}
   */
  async canCompleteTask(taskId) {
    const dependencies = await prisma.taskDependency.findMany({
      where: { taskId },
      include: {
        dependsOnTask: {
          select: {
            id: true,
            title: true,
            status: true
          }
        }
      }
    });

    const incompleteDeps = dependencies
      .filter(d => d.dependsOnTask.status !== 'completed')
      .map(d => d.dependsOnTask);

    return {
      canComplete: incompleteDeps.length === 0,
      blockedBy: incompleteDeps
    };
  }

  /**
   * Add a dependency between two tasks with cycle detection
   * @param {number} taskId - The task that will depend on another
   * @param {number} dependsOnTaskId - The task being depended upon
   * @param {string} type - Dependency type (finish-to-start, start-to-start, finish-to-finish)
   * @param {number} userId - User ID for activity logging
   * @returns {Promise<Object>} - Created dependency with task details
   * @throws {Error} - If validation fails or cycle would be created
   */
  async addDependency(taskId, dependsOnTaskId, type = 'finish-to-start', userId = null) {
    // Validate input
    if (!taskId || !dependsOnTaskId) {
      throw new Error('Both taskId and dependsOnTaskId are required');
    }

    // Validate that both tasks exist
    const [task, dependsOnTask] = await Promise.all([
      prisma.task.findUnique({ where: { id: taskId } }),
      prisma.task.findUnique({ where: { id: dependsOnTaskId } })
    ]);

    if (!task) {
      throw new Error('Task not found');
    }

    if (!dependsOnTask) {
      throw new Error('Dependency task not found');
    }

    // Validate dependency type
    const validTypes = ['finish-to-start', 'start-to-start', 'finish-to-finish'];
    const dependencyType = type || 'finish-to-start';
    
    if (!validTypes.includes(dependencyType)) {
      throw new Error(`Invalid dependency type. Must be one of: ${validTypes.join(', ')}`);
    }

    // Check if dependency already exists
    const existingDependency = await prisma.taskDependency.findUnique({
      where: {
        taskId_dependsOnTaskId: {
          taskId,
          dependsOnTaskId
        }
      }
    });

    if (existingDependency) {
      throw new Error('Dependency already exists');
    }

    // Check for circular dependency
    if (await this.wouldCreateCycle(taskId, dependsOnTaskId)) {
      throw new Error('Cannot create dependency: would create a circular dependency');
    }

    // Create the dependency
    const dependency = await prisma.taskDependency.create({
      data: {
        taskId,
        dependsOnTaskId,
        type: dependencyType
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            status: true
          }
        },
        dependsOnTask: {
          select: {
            id: true,
            title: true,
            status: true
          }
        }
      }
    });

    // Log activity if userId provided
    if (userId) {
      await prisma.activity.create({
        data: {
          taskId,
          userId,
          action: 'dependency_added',
          changes: JSON.stringify({
            dependsOnTaskId,
            dependsOnTaskTitle: dependsOnTask.title,
            type: dependencyType
          })
        }
      }).catch(err => {
        // Log error but don't fail the operation
        console.error('Failed to log activity:', err);
      });
    }

    return dependency;
  }

  /**
   * Remove a dependency between two tasks
   * @param {number} taskId - The task that has the dependency
   * @param {number} depId - The dependency ID to remove
   * @param {number} userId - User ID for activity logging
   * @returns {Promise<Object>} - Success message
   * @throws {Error} - If validation fails
   */
  async removeDependency(taskId, depId, userId = null) {
    // Validate input
    if (!taskId || !depId) {
      throw new Error('Both taskId and depId are required');
    }

    // Validate task exists
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) {
      throw new Error('Task not found');
    }

    // Find the dependency
    const dependency = await prisma.taskDependency.findUnique({
      where: { id: depId },
      include: {
        dependsOnTask: {
          select: { id: true, title: true }
        }
      }
    });

    if (!dependency) {
      throw new Error('Dependency not found');
    }

    // Verify the dependency belongs to this task
    if (dependency.taskId !== taskId) {
      throw new Error('Dependency does not belong to this task');
    }

    // Delete the dependency
    await prisma.taskDependency.delete({
      where: { id: depId }
    });

    // Log activity if userId provided
    if (userId) {
      await prisma.activity.create({
        data: {
          taskId,
          userId,
          action: 'dependency_removed',
          changes: JSON.stringify({
            dependsOnTaskId: dependency.dependsOnTaskId,
            dependsOnTaskTitle: dependency.dependsOnTask.title,
            type: dependency.type
          })
        }
      }).catch(err => {
        // Log error but don't fail the operation
        console.error('Failed to log activity:', err);
      });
    }

    return { success: true, message: 'Dependency removed' };
  }

  /**
   * Get all tasks that are blocked by incomplete dependencies
   * Recursively finds all tasks that depend on a given task
   * @param {number} taskId - The task to check for blocked dependents
   * @returns {Promise<Array>} - Array of blocked tasks with blocking info
   */
  async getBlockedTasksByTask(taskId) {
    // Validate task exists
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) {
      throw new Error('Task not found');
    }

    // Get all tasks that depend on this task (directly or indirectly)
    const blockedTasks = [];
    const visited = new Set();

    const findBlockedTasks = async (currentTaskId) => {
      if (visited.has(currentTaskId)) return;
      visited.add(currentTaskId);

      // Find tasks that directly depend on currentTaskId
      const dependents = await prisma.taskDependency.findMany({
        where: { dependsOnTaskId: currentTaskId },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true
            }
          }
        }
      });

      for (const dep of dependents) {
        // Check if all dependencies of this task are complete
        const allDependencies = await prisma.taskDependency.findMany({
          where: { taskId: dep.taskId },
          include: {
            dependsOnTask: {
              select: { id: true, status: true }
            }
          }
        });

        const hasIncompleteDependency = allDependencies.some(
          d => d.dependsOnTask.status !== 'completed'
        );

        if (hasIncompleteDependency && dep.task.status !== 'completed') {
          blockedTasks.push({
            ...dep.task,
            blockedBy: allDependencies
              .filter(d => d.dependsOnTask.status !== 'completed')
              .map(d => d.dependsOnTask.id)
          });
        }

        // Recursively find tasks blocked by this task
        await findBlockedTasks(dep.taskId);
      }
    };

    await findBlockedTasks(taskId);

    // Remove duplicates
    const uniqueBlockedTasks = blockedTasks.filter(
      (task, index, self) => index === self.findIndex(t => t.id === task.id)
    );

    return uniqueBlockedTasks;
  }
}

export default new DependencyService();
