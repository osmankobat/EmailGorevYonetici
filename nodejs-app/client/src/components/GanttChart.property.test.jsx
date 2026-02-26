/**
 * Property-Based Tests for Gantt Chart Integrity
 * Feature: advanced-task-manager-improvements
 * Task: 2.16 Property Test: Gantt chart bütünlüğü
 *
 * **Feature: advanced-task-manager-improvements, Property 7: Gantt Chart Bütünlüğü**
 * **Validates: Requirements 2.5**
 *
 * Property: For any set of tasks, the Gantt chart view should contain all tasks
 * and all dependencies between them.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import fc from 'fast-check';
import GanttChart from './GanttChart';

describe('GanttChart - Property 7: Gantt Chart Bütünlüğü', () => {
  /**
   * **Validates: Requirements 2.5**
   *
   * Property: All tasks should be rendered in the Gantt chart
   */
  it('should render all tasks in the chart', () => {
    fc.assert(
      fc.property(
        // Generate random task sets
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            description: fc.option(fc.string({ maxLength: 200 })),
            status: fc.constantFrom('pending', 'in-progress', 'completed', 'blocked'),
            priority: fc.constantFrom('low', 'medium', 'high', 'urgent'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            progress: fc.integer({ min: 0, max: 100 }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 1, maxLength: 20 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={[]}
              criticalPath={[]}
            />
          );

          // Verify all tasks are rendered in the left panel
          validTasks.forEach(task => {
            const taskElement = container.querySelector(`[title="${task.title}"]`);
            expect(taskElement).toBeTruthy();
          });

          // Verify all tasks have corresponding bars in the SVG
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: All dependencies should be rendered as arrows in the chart
   */
  it('should render all dependencies as arrows', () => {
    fc.assert(
      fc.property(
        // Generate tasks
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 2, maxLength: 10 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          // Generate valid dependencies (no cycles, no duplicates)
          const dependencies = [];
          const taskIds = validTasks.map(t => t.id);
          
          // Create a simple chain of dependencies
          for (let i = 0; i < Math.min(validTasks.length - 1, 5); i++) {
            dependencies.push({
              id: `dep-${i}`,
              taskId: taskIds[i],
              dependsOnTaskId: taskIds[i + 1],
              type: 'finish-to-start'
            });
          }

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={dependencies}
              criticalPath={[]}
            />
          );

          // Verify all dependencies are rendered as arrows
          const svg = container.querySelector('svg');
          const arrows = svg.querySelectorAll('.dependency-arrow');
          expect(arrows.length).toBe(dependencies.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should handle empty task sets gracefully
   */
  it('should handle empty task sets without errors', () => {
    fc.assert(
      fc.property(
        fc.constant([]),
        (tasks) => {
          const { container } = render(
            <GanttChart
              tasks={tasks}
              dependencies={[]}
              criticalPath={[]}
            />
          );

          // Should render without errors
          expect(container.querySelector('.gantt-chart')).toBeTruthy();
          
          // Should show 0 tasks
          const taskCount = container.textContent.match(/Görevler \((\d+)\)/);
          expect(taskCount).toBeTruthy();
          expect(taskCount[1]).toBe('0');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should display all tasks even with complex dependency graphs
   */
  it('should display all tasks with complex dependency patterns', () => {
    fc.assert(
      fc.property(
        // Generate tasks
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 4, maxLength: 15 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          const taskIds = validTasks.map(t => t.id);
          
          // Create a diamond pattern: A->B, A->C, B->D, C->D
          const dependencies = [];
          if (taskIds.length >= 4) {
            dependencies.push(
              { id: 'dep-1', taskId: taskIds[0], dependsOnTaskId: taskIds[1], type: 'finish-to-start' },
              { id: 'dep-2', taskId: taskIds[0], dependsOnTaskId: taskIds[2], type: 'finish-to-start' },
              { id: 'dep-3', taskId: taskIds[1], dependsOnTaskId: taskIds[3], type: 'finish-to-start' },
              { id: 'dep-4', taskId: taskIds[2], dependsOnTaskId: taskIds[3], type: 'finish-to-start' }
            );
          }

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={dependencies}
              criticalPath={[]}
            />
          );

          // All tasks should be rendered
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);

          // All dependencies should be rendered
          const arrows = svg.querySelectorAll('.dependency-arrow');
          expect(arrows.length).toBe(dependencies.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should display critical path tasks when provided
   */
  it('should highlight critical path tasks', () => {
    fc.assert(
      fc.property(
        // Generate tasks
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 3, maxLength: 10 }
        ),
        // Generate critical path subset
        fc.integer({ min: 1, max: 5 }),
        (tasks, criticalPathSize) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          // Select a subset of tasks as critical path
          const criticalPath = validTasks.slice(0, Math.min(criticalPathSize, validTasks.length));

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={[]}
              criticalPath={criticalPath}
            />
          );

          // All tasks should still be rendered
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);

          // Critical path info should be displayed if there are critical tasks
          if (criticalPath.length > 0) {
            expect(container.textContent).toContain('Kritik yol:');
            expect(container.textContent).toContain(`${criticalPath.length} görev`);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should handle tasks with various date ranges
   */
  it('should display tasks with various date ranges correctly', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2023-01-01'), max: new Date('2025-12-31') }),
            dueDate: fc.date({ min: new Date('2023-01-01'), max: new Date('2025-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 160 })
          }),
          { minLength: 1, maxLength: 15 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={[]}
              criticalPath={[]}
            />
          );

          // All tasks should be rendered
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);

          // Chart should have date headers
          const dateHeaders = svg.querySelectorAll('.date-headers');
          expect(dateHeaders.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should maintain task-dependency relationships
   */
  it('should maintain correct task-dependency relationships', () => {
    fc.assert(
      fc.property(
        // Generate tasks
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 3, maxLength: 8 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          const taskIds = validTasks.map(t => t.id);
          
          // Create dependencies
          const dependencies = [];
          for (let i = 0; i < Math.min(taskIds.length - 1, 3); i++) {
            dependencies.push({
              id: `dep-${i}`,
              taskId: taskIds[i],
              dependsOnTaskId: taskIds[i + 1],
              type: 'finish-to-start'
            });
          }

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={dependencies}
              criticalPath={[]}
            />
          );

          // Verify that tasks with dependencies show the dependency indicator
          dependencies.forEach(dep => {
            const task = validTasks.find(t => t.id === dep.taskId);
            if (task) {
              // Task should be rendered
              const taskElement = container.querySelector(`[title="${task.title}"]`);
              expect(taskElement).toBeTruthy();
            }
          });

          // Verify dependency arrows are rendered
          const svg = container.querySelector('svg');
          const arrows = svg.querySelectorAll('.dependency-arrow');
          expect(arrows.length).toBe(dependencies.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should handle tasks with different statuses
   */
  it('should display tasks with all status types', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed', 'blocked'),
            priority: fc.constantFrom('low', 'medium', 'high', 'urgent'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            progress: fc.integer({ min: 0, max: 100 }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 1, maxLength: 20 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={[]}
              criticalPath={[]}
            />
          );

          // All tasks should be rendered regardless of status
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);

          // Legend should show all status types
          expect(container.textContent).toContain('Bekliyor');
          expect(container.textContent).toContain('Devam Ediyor');
          expect(container.textContent).toContain('Tamamlandı');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should render with custom date ranges
   */
  it('should respect custom start and end dates', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 1, maxLength: 10 }
        ),
        fc.date({ min: new Date('2024-01-01'), max: new Date('2024-03-01') }),
        fc.date({ min: new Date('2024-09-01'), max: new Date('2024-12-31') }),
        (tasks, startDate, endDate) => {
          // Ensure dueDate is after startDate for tasks
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          // Ensure endDate is after startDate for chart
          const validEndDate = endDate < startDate 
            ? new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000)
            : endDate;

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={[]}
              criticalPath={[]}
              startDate={startDate}
              endDate={validEndDate}
            />
          );

          // All tasks should still be rendered
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * **Validates: Requirements 2.5**
   *
   * Property: Chart should handle multiple dependencies per task
   */
  it('should display tasks with multiple dependencies', () => {
    fc.assert(
      fc.property(
        // Generate tasks
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            status: fc.constantFrom('pending', 'in-progress', 'completed'),
            priority: fc.constantFrom('low', 'medium', 'high'),
            startDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-06-01') }),
            dueDate: fc.date({ min: new Date('2024-01-01'), max: new Date('2024-12-31') }),
            estimatedHours: fc.integer({ min: 1, max: 40 })
          }),
          { minLength: 5, maxLength: 10 }
        ),
        (tasks) => {
          // Ensure dueDate is after startDate
          const validTasks = tasks.map(task => ({
            ...task,
            dueDate: task.dueDate < task.startDate 
              ? new Date(task.startDate.getTime() + 24 * 60 * 60 * 1000)
              : task.dueDate
          }));

          const taskIds = validTasks.map(t => t.id);
          
          // Create multiple dependencies for the first task
          const dependencies = [];
          if (taskIds.length >= 5) {
            // First task depends on multiple tasks
            dependencies.push(
              { id: 'dep-1', taskId: taskIds[0], dependsOnTaskId: taskIds[1], type: 'finish-to-start' },
              { id: 'dep-2', taskId: taskIds[0], dependsOnTaskId: taskIds[2], type: 'finish-to-start' },
              { id: 'dep-3', taskId: taskIds[0], dependsOnTaskId: taskIds[3], type: 'finish-to-start' }
            );
          }

          const { container } = render(
            <GanttChart
              tasks={validTasks}
              dependencies={dependencies}
              criticalPath={[]}
            />
          );

          // All tasks should be rendered
          const svg = container.querySelector('svg');
          const taskBars = svg.querySelectorAll('.task-bar');
          expect(taskBars.length).toBe(validTasks.length);

          // All dependencies should be rendered as arrows
          const arrows = svg.querySelectorAll('.dependency-arrow');
          expect(arrows.length).toBe(dependencies.length);
        }
      ),
      { numRuns: 100 }
    );
  });
});
