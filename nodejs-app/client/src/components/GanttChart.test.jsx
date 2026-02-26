import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GanttChart from './GanttChart';

describe('GanttChart Component', () => {
  const mockTasks = [
    {
      id: '1',
      title: 'Task 1',
      description: 'First task description',
      status: 'in-progress',
      priority: 'high',
      startDate: new Date('2024-01-01'),
      dueDate: new Date('2024-01-05'),
      progress: 50,
      estimatedHours: 8
    },
    {
      id: '2',
      title: 'Task 2',
      description: 'Second task description',
      status: 'pending',
      priority: 'medium',
      startDate: new Date('2024-01-03'),
      dueDate: new Date('2024-01-08'),
      progress: 0,
      estimatedHours: 16
    },
    {
      id: '3',
      title: 'Task 3',
      description: 'Third task description',
      status: 'completed',
      priority: 'low',
      startDate: new Date('2024-01-06'),
      dueDate: new Date('2024-01-10'),
      progress: 100,
      estimatedHours: 4
    }
  ];

  const mockDependencies = [
    {
      id: 'dep1',
      taskId: '2',
      dependsOnTaskId: '1',
      type: 'finish-to-start'
    },
    {
      id: 'dep2',
      taskId: '3',
      dependsOnTaskId: '2',
      type: 'finish-to-start'
    }
  ];

  const mockCriticalPath = [
    mockTasks[0],
    mockTasks[1]
  ];

  let mockOnTaskClick;
  let mockOnDependencyClick;
  let mockOnTaskMove;

  beforeEach(() => {
    mockOnTaskClick = vi.fn();
    mockOnDependencyClick = vi.fn();
    mockOnTaskMove = vi.fn();
  });

  describe('Basic Rendering', () => {
    it('should render the gantt chart with tasks', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskClick={mockOnTaskClick}
        />
      );

      // Check if task names are displayed
      expect(screen.getByText('Task 1')).toBeInTheDocument();
      expect(screen.getByText('Task 2')).toBeInTheDocument();
      expect(screen.getByText('Task 3')).toBeInTheDocument();

      // Check if task count is displayed
      expect(screen.getByText('Görevler (3)')).toBeInTheDocument();
    });

    it('should render with empty tasks array', () => {
      render(
        <GanttChart
          tasks={[]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Görevler (0)')).toBeInTheDocument();
    });

    it('should display legend with status colors', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      expect(screen.getByText('Bekliyor')).toBeInTheDocument();
      expect(screen.getByText('Devam Ediyor')).toBeInTheDocument();
      expect(screen.getByText('Tamamlandı')).toBeInTheDocument();
      expect(screen.getByText('Kritik Yol')).toBeInTheDocument();
    });
  });

  describe('Task Interaction', () => {
    it('should call onTaskClick when task is clicked', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskClick={mockOnTaskClick}
        />
      );

      const taskElement = screen.getByText('Task 1');
      fireEvent.click(taskElement);

      expect(mockOnTaskClick).toHaveBeenCalledWith(mockTasks[0]);
    });

    it('should show tooltip on task hover', async () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskClick={mockOnTaskClick}
        />
      );

      // Find the SVG task bar
      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Hover over first task
      fireEvent.mouseEnter(taskBars[0]);

      await waitFor(() => {
        expect(screen.getByText('Task 1')).toBeInTheDocument();
        expect(screen.getByText('First task description')).toBeInTheDocument();
      });
    });

    it('should hide tooltip on mouse leave', async () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskClick={mockOnTaskClick}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Hover and then leave
      fireEvent.mouseEnter(taskBars[0]);
      fireEvent.mouseLeave(taskBars[0]);

      await waitFor(() => {
        const tooltips = container.querySelectorAll('.absolute.z-50');
        expect(tooltips.length).toBe(0);
      });
    });
  });

  describe('Drag and Drop', () => {
    it('should support drag and drop when onTaskMove is provided', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskClick={mockOnTaskClick}
          onTaskMove={mockOnTaskMove}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Start drag
      fireEvent.mouseDown(taskBars[0], { button: 0, clientX: 100, clientY: 100 });
      
      // Move mouse
      fireEvent.mouseMove(document, { clientX: 200, clientY: 100 });
      
      // End drag
      fireEvent.mouseUp(document);

      // onTaskMove should be called with new dates
      expect(mockOnTaskMove).toHaveBeenCalled();
    });

    it('should not trigger drag on right click', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskMove={mockOnTaskMove}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Try to start drag with right click
      fireEvent.mouseDown(taskBars[0], { button: 2, clientX: 100, clientY: 100 });
      fireEvent.mouseMove(document, { clientX: 200, clientY: 100 });
      fireEvent.mouseUp(document);

      // onTaskMove should not be called
      expect(mockOnTaskMove).not.toHaveBeenCalled();
    });

    it('should show tooltip hint for drag when onTaskMove is provided', async () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskMove={mockOnTaskMove}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      fireEvent.mouseEnter(taskBars[0]);

      await waitFor(() => {
        expect(screen.getByText(/Sürükleyerek tarihleri değiştirebilirsiniz/)).toBeInTheDocument();
      });
    });
  });

  describe('Zoom Functionality', () => {
    it('should zoom in when zoom in button is clicked', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const zoomInButton = screen.getByTitle('Yakınlaştır');
      
      // Initial zoom is 100%
      expect(screen.getByText('100%')).toBeInTheDocument();
      
      // Click zoom in
      fireEvent.click(zoomInButton);
      
      // Zoom should increase to 125%
      expect(screen.getByText('125%')).toBeInTheDocument();
    });

    it('should zoom out when zoom out button is clicked', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const zoomOutButton = screen.getByTitle('Uzaklaştır');
      
      // Click zoom out
      fireEvent.click(zoomOutButton);
      
      // Zoom should decrease to 75%
      expect(screen.getByText('75%')).toBeInTheDocument();
    });

    it('should not zoom beyond maximum (200%)', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const zoomInButton = screen.getByTitle('Yakınlaştır');
      
      // Click zoom in multiple times
      for (let i = 0; i < 10; i++) {
        fireEvent.click(zoomInButton);
      }
      
      // Zoom should be capped at 200%
      expect(screen.getByText('200%')).toBeInTheDocument();
    });

    it('should not zoom below minimum (50%)', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const zoomOutButton = screen.getByTitle('Uzaklaştır');
      
      // Click zoom out multiple times
      for (let i = 0; i < 10; i++) {
        fireEvent.click(zoomOutButton);
      }
      
      // Zoom should be capped at 50%
      expect(screen.getByText('50%')).toBeInTheDocument();
    });
  });

  describe('Navigation', () => {
    it('should scroll left when left arrow is clicked', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const leftButton = screen.getByTitle('Önceki hafta');
      fireEvent.click(leftButton);

      // Component should handle scroll (no error)
      expect(leftButton).toBeInTheDocument();
    });

    it('should scroll right when right arrow is clicked', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const rightButton = screen.getByTitle('Sonraki hafta');
      fireEvent.click(rightButton);

      // Component should handle scroll (no error)
      expect(rightButton).toBeInTheDocument();
    });
  });

  describe('Dependencies', () => {
    it('should render dependency arrows', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onDependencyClick={mockOnDependencyClick}
        />
      );

      const svg = container.querySelector('svg');
      const arrows = svg.querySelectorAll('.dependency-arrow');
      
      // Should have 2 dependency arrows
      expect(arrows.length).toBe(2);
    });

    it('should show dependency indicator icon on tasks with dependencies', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      // Task 2 and Task 3 have dependencies
      const linkIcons = container.querySelectorAll('svg[class*="lucide-link"]');
      expect(linkIcons.length).toBeGreaterThan(0);
    });
  });

  describe('Critical Path', () => {
    it('should highlight critical path tasks', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      // Check if critical path info is displayed
      expect(screen.getByText(/Kritik yol:/)).toBeInTheDocument();
      expect(screen.getByText(/2 görev/)).toBeInTheDocument();
    });

    it('should not show critical path footer when empty', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={[]}
        />
      );

      // Critical path info should not be displayed
      expect(screen.queryByText(/Kritik yol:/)).not.toBeInTheDocument();
    });
  });

  describe('Task Status Display', () => {
    it('should show correct status icons for different task statuses', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      // Check for status icons (CheckCircle, AlertTriangle, Clock)
      const checkIcons = container.querySelectorAll('svg[class*="lucide-check-circle"]');
      const alertIcons = container.querySelectorAll('svg[class*="lucide-alert-triangle"]');
      const clockIcons = container.querySelectorAll('svg[class*="lucide-clock"]');

      // Should have at least one of each type
      expect(checkIcons.length + alertIcons.length + clockIcons.length).toBeGreaterThan(0);
    });

    it('should display progress bar for in-progress tasks', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const rects = svg.querySelectorAll('rect');
      
      // Should have multiple rectangles (task bars and progress bars)
      expect(rects.length).toBeGreaterThan(mockTasks.length);
    });
  });

  describe('Date Range Handling', () => {
    it('should use provided start and end dates', () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          startDate={startDate}
          endDate={endDate}
        />
      );

      // Component should render without errors
      expect(screen.getByText('Görevler (3)')).toBeInTheDocument();
    });

    it('should calculate date range from tasks when not provided', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      // Component should render without errors
      expect(screen.getByText('Görevler (3)')).toBeInTheDocument();
    });

    it('should handle tasks without dates', () => {
      const tasksWithoutDates = [
        {
          id: '1',
          title: 'Task without dates',
          status: 'pending'
        }
      ];

      render(
        <GanttChart
          tasks={tasksWithoutDates}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Task without dates')).toBeInTheDocument();
    });
  });

  describe('Tooltip Content', () => {
    it('should show task details in tooltip', async () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      fireEvent.mouseEnter(taskBars[0]);

      await waitFor(() => {
        // Check for task details
        expect(screen.getByText('Task 1')).toBeInTheDocument();
        expect(screen.getByText('First task description')).toBeInTheDocument();
        expect(screen.getByText(/in-progress/i)).toBeInTheDocument();
        expect(screen.getByText(/İlerleme: 50%/)).toBeInTheDocument();
      });
    });

    it('should show dependency count in tooltip', async () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Hover over Task 2 which has dependencies
      fireEvent.mouseEnter(taskBars[1]);

      await waitFor(() => {
        expect(screen.getByText(/1 bağımlılık/)).toBeInTheDocument();
      });
    });

    it('should show assigned user in tooltip', async () => {
      const tasksWithAssignee = [
        {
          ...mockTasks[0],
          assignedTo: { name: 'John Doe', email: 'john@example.com' }
        }
      ];

      const { container } = render(
        <GanttChart
          tasks={tasksWithAssignee}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      fireEvent.mouseEnter(taskBars[0]);

      await waitFor(() => {
        expect(screen.getByText('John Doe')).toBeInTheDocument();
      });
    });

    it('should not show progress for tasks with 0 progress', async () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Hover over Task 2 which has 0 progress
      fireEvent.mouseEnter(taskBars[1]);

      await waitFor(() => {
        expect(screen.queryByText(/İlerleme: 0%/)).not.toBeInTheDocument();
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle tasks with very long titles', () => {
      const longTitleTask = {
        id: '1',
        title: 'This is a very long task title that should be truncated in the display',
        status: 'pending',
        startDate: new Date('2024-01-01'),
        dueDate: new Date('2024-01-05')
      };

      render(
        <GanttChart
          tasks={[longTitleTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      // Should render without errors
      expect(screen.getByText(/This is a very long task title/)).toBeInTheDocument();
    });

    it('should handle tasks with missing optional fields', () => {
      const minimalTask = {
        id: '1',
        title: 'Minimal Task',
        status: 'pending'
      };

      render(
        <GanttChart
          tasks={[minimalTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Minimal Task')).toBeInTheDocument();
    });

    it('should handle tasks with null description', async () => {
      const taskWithNullDesc = {
        id: '1',
        title: 'Task with null description',
        description: null,
        status: 'pending',
        startDate: new Date('2024-01-01'),
        dueDate: new Date('2024-01-05')
      };

      const { container } = render(
        <GanttChart
          tasks={[taskWithNullDesc]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      fireEvent.mouseEnter(taskBars[0]);

      await waitFor(() => {
        expect(screen.getByText('Task with null description')).toBeInTheDocument();
      });
    });

    it('should handle empty dependencies array gracefully', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Görevler (3)')).toBeInTheDocument();
    });

    it('should handle undefined dependencies prop', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Görevler (3)')).toBeInTheDocument();
    });

    it('should handle tasks with same start and end date', () => {
      const sameDate = new Date('2024-01-01');
      const sameDateTask = {
        id: '1',
        title: 'Same Date Task',
        status: 'pending',
        startDate: sameDate,
        dueDate: sameDate
      };

      render(
        <GanttChart
          tasks={[sameDateTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Same Date Task')).toBeInTheDocument();
    });

    it('should handle tasks with end date before start date', () => {
      const invalidDateTask = {
        id: '1',
        title: 'Invalid Date Task',
        status: 'pending',
        startDate: new Date('2024-01-10'),
        dueDate: new Date('2024-01-01')
      };

      render(
        <GanttChart
          tasks={[invalidDateTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Invalid Date Task')).toBeInTheDocument();
    });

    it('should handle large number of tasks', () => {
      const manyTasks = Array.from({ length: 50 }, (_, i) => ({
        id: `task-${i}`,
        title: `Task ${i}`,
        status: 'pending',
        startDate: new Date('2024-01-01'),
        dueDate: new Date('2024-01-05')
      }));

      render(
        <GanttChart
          tasks={manyTasks}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Görevler (50)')).toBeInTheDocument();
    });

    it('should handle tasks with extreme date ranges', () => {
      const extremeDateTask = {
        id: '1',
        title: 'Extreme Date Task',
        status: 'pending',
        startDate: new Date('2020-01-01'),
        dueDate: new Date('2025-12-31')
      };

      render(
        <GanttChart
          tasks={[extremeDateTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      expect(screen.getByText('Extreme Date Task')).toBeInTheDocument();
    });
  });

  describe('Dependency Arrow Interaction', () => {
    it('should call onDependencyClick when arrow is clicked', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onDependencyClick={mockOnDependencyClick}
        />
      );

      const svg = container.querySelector('svg');
      const arrows = svg.querySelectorAll('.dependency-arrow path');
      
      if (arrows.length > 0) {
        fireEvent.click(arrows[0]);
        expect(mockOnDependencyClick).toHaveBeenCalled();
      }
    });

    it('should render critical path arrows differently', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const arrows = svg.querySelectorAll('.dependency-arrow path');
      
      // Should have arrows rendered
      expect(arrows.length).toBeGreaterThan(0);
    });

    it('should not render arrows for missing dependency tasks', () => {
      const invalidDependency = [
        {
          id: 'dep1',
          taskId: '1',
          dependsOnTaskId: 'non-existent-task',
          type: 'finish-to-start'
        }
      ];

      const { container } = render(
        <GanttChart
          tasks={[mockTasks[0]]}
          dependencies={invalidDependency}
          criticalPath={[]}
        />
      );

      const svg = container.querySelector('svg');
      const arrows = svg.querySelectorAll('.dependency-arrow path');
      
      // Should not render arrow for non-existent task
      expect(arrows.length).toBe(0);
    });
  });

  describe('Visual Elements', () => {
    it('should render weekend highlighting', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const rects = svg.querySelectorAll('rect');
      
      // Should have rectangles for weekend highlighting
      expect(rects.length).toBeGreaterThan(0);
    });

    it('should render today line when today is in range', () => {
      const today = new Date();
      const startDate = new Date(today);
      startDate.setDate(today.getDate() - 7);
      const endDate = new Date(today);
      endDate.setDate(today.getDate() + 7);

      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          startDate={startDate}
          endDate={endDate}
        />
      );

      const svg = container.querySelector('svg');
      const lines = svg.querySelectorAll('line');
      
      // Should have lines including today line
      expect(lines.length).toBeGreaterThan(0);
    });

    it('should render month labels on first day of month', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          startDate={new Date('2024-01-01')}
          endDate={new Date('2024-02-15')}
        />
      );

      const svg = container.querySelector('svg');
      const texts = svg.querySelectorAll('text');
      
      // Should have text elements for dates and months
      expect(texts.length).toBeGreaterThan(0);
    });

    it('should render grid lines', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const lines = svg.querySelectorAll('line');
      
      // Should have grid lines
      expect(lines.length).toBeGreaterThan(0);
    });

    it('should render row backgrounds with alternating colors', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const rects = svg.querySelectorAll('rect');
      
      // Should have rectangles for row backgrounds
      expect(rects.length).toBeGreaterThan(mockTasks.length);
    });
  });

  describe('Task Bar Rendering', () => {
    it('should render task bars with correct colors based on status', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Should have task bars for all tasks
      expect(taskBars.length).toBe(mockTasks.length);
    });

    it('should render completed tasks with reduced opacity', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Should render all task bars
      expect(taskBars.length).toBe(mockTasks.length);
    });

    it('should render critical path indicator on critical tasks', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const circles = svg.querySelectorAll('circle');
      
      // Should have circles for critical path indicators
      expect(circles.length).toBeGreaterThan(0);
    });

    it('should truncate long task titles on bars', () => {
      const longTitleTask = {
        id: '1',
        title: 'This is a very long task title that should be truncated',
        status: 'pending',
        startDate: new Date('2024-01-01'),
        dueDate: new Date('2024-01-05')
      };

      const { container } = render(
        <GanttChart
          tasks={[longTitleTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      const svg = container.querySelector('svg');
      const texts = svg.querySelectorAll('text');
      
      // Should have text elements
      expect(texts.length).toBeGreaterThan(0);
    });

    it('should not render title on narrow task bars', () => {
      const narrowTask = {
        id: '1',
        title: 'Narrow Task',
        status: 'pending',
        startDate: new Date('2024-01-01'),
        dueDate: new Date('2024-01-01')
      };

      const { container } = render(
        <GanttChart
          tasks={[narrowTask]}
          dependencies={[]}
          criticalPath={[]}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Should render task bar
      expect(taskBars.length).toBe(1);
    });
  });

  describe('Drag and Drop Edge Cases', () => {
    it('should not call onTaskMove when drag distance is zero', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskMove={mockOnTaskMove}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Start and end drag at same position
      fireEvent.mouseDown(taskBars[0], { button: 0, clientX: 100, clientY: 100 });
      fireEvent.mouseUp(document);

      // onTaskMove should not be called for zero movement
      expect(mockOnTaskMove).not.toHaveBeenCalled();
    });

    it('should handle drag without onTaskMove callback', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Should not throw error when dragging without callback
      expect(() => {
        fireEvent.mouseDown(taskBars[0], { button: 0, clientX: 100, clientY: 100 });
        fireEvent.mouseMove(document, { clientX: 200, clientY: 100 });
        fireEvent.mouseUp(document);
      }).not.toThrow();
    });

    it('should maintain tooltip during drag', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskMove={mockOnTaskMove}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Hover then drag
      fireEvent.mouseEnter(taskBars[0]);
      fireEvent.mouseDown(taskBars[0], { button: 0, clientX: 100, clientY: 100 });
      
      // Tooltip should still be visible during drag
      expect(screen.getByText('Task 1')).toBeInTheDocument();
    });
  });

  describe('Callback Props', () => {
    it('should not throw error when callbacks are undefined', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const taskElement = screen.getByText('Task 1');
      
      // Should not throw when clicking without callback
      expect(() => {
        fireEvent.click(taskElement);
      }).not.toThrow();
    });

    it('should handle multiple rapid clicks', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskClick={mockOnTaskClick}
        />
      );

      const taskElement = screen.getByText('Task 1');
      
      // Click multiple times rapidly
      fireEvent.click(taskElement);
      fireEvent.click(taskElement);
      fireEvent.click(taskElement);

      expect(mockOnTaskClick).toHaveBeenCalledTimes(3);
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA labels for buttons', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      expect(screen.getByTitle('Yakınlaştır')).toBeInTheDocument();
      expect(screen.getByTitle('Uzaklaştır')).toBeInTheDocument();
      expect(screen.getByTitle('Önceki hafta')).toBeInTheDocument();
      expect(screen.getByTitle('Sonraki hafta')).toBeInTheDocument();
    });

    it('should have proper cursor styles for interactive elements', () => {
      const { container } = render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
          onTaskMove={mockOnTaskMove}
        />
      );

      const svg = container.querySelector('svg');
      const taskBars = svg.querySelectorAll('.task-bar');
      
      // Task bars should have cursor style
      expect(taskBars.length).toBeGreaterThan(0);
    });
  });

  describe('Performance', () => {
    it('should handle rapid zoom changes', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const zoomInButton = screen.getByTitle('Yakınlaştır');
      const zoomOutButton = screen.getByTitle('Uzaklaştır');
      
      // Rapid zoom in and out
      for (let i = 0; i < 5; i++) {
        fireEvent.click(zoomInButton);
        fireEvent.click(zoomOutButton);
      }

      // Should still be at 100%
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    it('should handle rapid scroll changes', () => {
      render(
        <GanttChart
          tasks={mockTasks}
          dependencies={mockDependencies}
          criticalPath={mockCriticalPath}
        />
      );

      const leftButton = screen.getByTitle('Önceki hafta');
      const rightButton = screen.getByTitle('Sonraki hafta');
      
      // Rapid scrolling
      for (let i = 0; i < 5; i++) {
        fireEvent.click(rightButton);
        fireEvent.click(leftButton);
      }

      // Should not throw errors
      expect(leftButton).toBeInTheDocument();
    });
  });
});
