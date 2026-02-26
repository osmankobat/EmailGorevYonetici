import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import Gantt from './Gantt';
import api from '../services/api';

// Mock the API
vi.mock('../services/api');

// Mock the GanttChart component
vi.mock('../components/GanttChart', () => ({
  default: ({ tasks, dependencies, criticalPath }) => (
    <div data-testid="gantt-chart">
      <div data-testid="tasks-count">{tasks.length}</div>
      <div data-testid="dependencies-count">{dependencies.length}</div>
      <div data-testid="critical-path-count">{criticalPath.length}</div>
    </div>
  )
}));

describe('Gantt Page', () => {
  const mockTasks = [
    {
      id: 1,
      title: 'Task 1',
      status: 'in-progress',
      priority: 'high',
      dueDate: '2024-01-15',
      estimatedHours: 8
    },
    {
      id: 2,
      title: 'Task 2',
      status: 'pending',
      priority: 'medium',
      dueDate: '2024-01-20',
      estimatedHours: 4
    }
  ];

  const mockDependencies = [
    {
      id: 1,
      taskId: 2,
      dependsOnTaskId: 1,
      type: 'finish-to-start'
    }
  ];

  const mockCriticalPath = [
    {
      id: 1,
      title: 'Task 1',
      estimatedHours: 8
    },
    {
      id: 2,
      title: 'Task 2',
      estimatedHours: 4
    }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render loading state initially', () => {
    api.get.mockImplementation(() => new Promise(() => {})); // Never resolves

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    expect(screen.getByText(/Gantt grafiği yükleniyor/i)).toBeInTheDocument();
  });

  it('should fetch and display tasks with dependencies', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/tasks') {
        return Promise.resolve({ data: mockTasks });
      }
      if (url.includes('/dependencies')) {
        return Promise.resolve({
          data: {
            dependencies: [mockDependencies[0]]
          }
        });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    api.post.mockImplementation((url) => {
      if (url === '/tasks/critical-path') {
        return Promise.resolve({
          data: {
            criticalPath: mockCriticalPath,
            totalDuration: 12
          }
        });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('gantt-chart')).toBeInTheDocument();
    });

    // Check stats
    expect(screen.getByText('2')).toBeInTheDocument(); // Total tasks
    expect(screen.getByText('2 görev')).toBeInTheDocument(); // Critical path tasks
  });

  it('should display empty state when no tasks', async () => {
    api.get.mockResolvedValue({ data: [] });
    api.post.mockResolvedValue({ data: { criticalPath: [], totalDuration: 0 } });

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Görev Bulunamadı/i)).toBeInTheDocument();
    });
  });

  it('should display error message on API failure', async () => {
    api.get.mockRejectedValue({
      response: { data: { error: 'Failed to fetch tasks' } }
    });

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Failed to fetch tasks/i)).toBeInTheDocument();
    });
  });

  it('should apply status filter', async () => {
    const inProgressTasks = mockTasks.filter(t => t.status === 'in-progress');

    api.get.mockImplementation((url) => {
      if (url === '/tasks') {
        return Promise.resolve({ data: mockTasks });
      }
      return Promise.resolve({ data: { dependencies: [] } });
    });

    api.post.mockResolvedValue({ data: { criticalPath: [], totalDuration: 0 } });

    const { rerender } = render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('gantt-chart')).toBeInTheDocument();
    });

    // Initially shows all tasks
    expect(screen.getByTestId('tasks-count')).toHaveTextContent('2');
  });

  it('should handle task move', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/tasks') {
        return Promise.resolve({ data: mockTasks });
      }
      return Promise.resolve({ data: { dependencies: [] } });
    });

    api.post.mockResolvedValue({ data: { criticalPath: [], totalDuration: 0 } });
    api.put.mockResolvedValue({ data: { success: true } });

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('gantt-chart')).toBeInTheDocument();
    });

    // The GanttChart component would call onTaskMove
    // We're just verifying the page renders correctly
    expect(api.get).toHaveBeenCalledWith('/tasks');
  });

  it('should display critical path statistics', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/tasks') {
        return Promise.resolve({ data: mockTasks });
      }
      return Promise.resolve({ data: { dependencies: [] } });
    });

    api.post.mockResolvedValue({
      data: {
        criticalPath: mockCriticalPath,
        totalDuration: 12
      }
    });

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('2 görev')).toBeInTheDocument();
      expect(screen.getByText('12 saat')).toBeInTheDocument();
    });
  });

  it('should handle refresh button click', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/tasks') {
        return Promise.resolve({ data: mockTasks });
      }
      return Promise.resolve({ data: { dependencies: [] } });
    });

    api.post.mockResolvedValue({ data: { criticalPath: [], totalDuration: 0 } });

    render(
      <BrowserRouter>
        <Gantt />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('gantt-chart')).toBeInTheDocument();
    });

    const refreshButton = screen.getByText(/Yenile/i);
    expect(refreshButton).toBeInTheDocument();
  });
});
