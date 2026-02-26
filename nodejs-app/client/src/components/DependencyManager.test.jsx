import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DependencyManager from './DependencyManager';
import api from '../services/api';

// Mock the API
vi.mock('../services/api');

describe('DependencyManager', () => {
  const mockTaskId = 1;
  const mockTaskTitle = 'Test Task';
  const mockOnUpdate = vi.fn();

  const mockDependencies = [
    {
      id: 1,
      type: 'finish-to-start',
      task: {
        id: 2,
        title: 'Dependency Task 1',
        status: 'completed',
        dueDate: '2024-01-15'
      }
    },
    {
      id: 2,
      type: 'finish-to-start',
      task: {
        id: 3,
        title: 'Dependency Task 2',
        status: 'in-progress',
        dueDate: '2024-01-20'
      }
    }
  ];

  const mockDependents = [
    {
      id: 3,
      type: 'finish-to-start',
      task: {
        id: 4,
        title: 'Dependent Task 1',
        status: 'pending'
      }
    }
  ];

  const mockAvailableTasks = [
    { id: 5, title: 'Available Task 1', status: 'pending' },
    { id: 6, title: 'Available Task 2', status: 'in-progress' },
    { id: 7, title: 'Available Task 3', status: 'completed' }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock successful API responses
    api.get.mockImplementation((url) => {
      if (url === `/tasks/${mockTaskId}/dependencies`) {
        return Promise.resolve({
          data: {
            dependencies: mockDependencies,
            dependents: mockDependents
          }
        });
      }
      if (url === '/tasks') {
        return Promise.resolve({ data: mockAvailableTasks });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });

    api.post.mockResolvedValue({ data: { success: true } });
    api.delete.mockResolvedValue({ data: { success: true } });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Component Rendering', () => {
    it('should render loading state initially', () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      expect(screen.getByText(/Bağımlılıklar yükleniyor/i)).toBeInTheDocument();
    });

    it('should render dependencies and dependents after loading', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
        expect(screen.getByText('Dependency Task 2')).toBeInTheDocument();
        expect(screen.getByText('Dependent Task 1')).toBeInTheDocument();
      });
    });

    it('should display dependency count', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('(2)')).toBeInTheDocument(); // 2 dependencies
      });
    });

    it('should show blocking indicator when dependencies are incomplete', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(
          screen.getByText(/Bu görev, tamamlanmamış bağımlılıklar nedeniyle engellenmiş durumda/i)
        ).toBeInTheDocument();
      });
    });

    it('should not show blocking indicator when all dependencies are complete', async () => {
      const completedDeps = mockDependencies.map(d => ({
        ...d,
        task: { ...d.task, status: 'completed' }
      }));

      api.get.mockImplementation((url) => {
        if (url === `/tasks/${mockTaskId}/dependencies`) {
          return Promise.resolve({
            data: {
              dependencies: completedDeps,
              dependents: mockDependents
            }
          });
        }
        return Promise.resolve({ data: mockAvailableTasks });
      });

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      expect(
        screen.queryByText(/Bu görev, tamamlanmamış bağımlılıklar nedeniyle engellenmiş durumda/i)
      ).not.toBeInTheDocument();
    });
  });

  describe('Adding Dependencies', () => {
    it('should open add dependency modal when button is clicked', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      const addButton = screen.getByText('Bağımlılık Ekle');
      fireEvent.click(addButton);

      await waitFor(() => {
        expect(screen.getByText('Bağımlılık Ekle')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Görev ara...')).toBeInTheDocument();
      });
    });

    it('should filter available tasks based on search query', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      const addButton = screen.getByText('Bağımlılık Ekle');
      fireEvent.click(addButton);

      await waitFor(() => {
        expect(screen.getByPlaceholderText('Görev ara...')).toBeInTheDocument();
      });

      const searchInput = screen.getByPlaceholderText('Görev ara...');
      fireEvent.change(searchInput, { target: { value: 'Task 1' } });

      await waitFor(() => {
        expect(screen.getByText('Available Task 1')).toBeInTheDocument();
        expect(screen.queryByText('Available Task 2')).not.toBeInTheDocument();
      });
    });

    it('should add dependency when task is selected and confirmed', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      // Open modal
      const addButton = screen.getByText('Bağımlılık Ekle');
      fireEvent.click(addButton);

      await waitFor(() => {
        expect(screen.getByText('Available Task 1')).toBeInTheDocument();
      });

      // Select a task
      const taskOption = screen.getByText('Available Task 1');
      fireEvent.click(taskOption);

      // Confirm
      const confirmButtons = screen.getAllByText('Bağımlılık Ekle');
      const confirmButton = confirmButtons[confirmButtons.length - 1];
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(`/tasks/${mockTaskId}/dependencies`, {
          dependsOnTaskId: 5,
          type: 'finish-to-start'
        });
        expect(mockOnUpdate).toHaveBeenCalled();
      });
    });

    it('should handle API error when adding dependency', async () => {
      api.post.mockRejectedValueOnce({
        response: { data: { error: 'Circular dependency detected' } }
      });

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      // Open modal
      const addButton = screen.getByText('Bağımlılık Ekle');
      fireEvent.click(addButton);

      await waitFor(() => {
        expect(screen.getByText('Available Task 1')).toBeInTheDocument();
      });

      // Select and confirm
      fireEvent.click(screen.getByText('Available Task 1'));
      const confirmButtons = screen.getAllByText('Bağımlılık Ekle');
      fireEvent.click(confirmButtons[confirmButtons.length - 1]);

      await waitFor(() => {
        expect(screen.getByText('Circular dependency detected')).toBeInTheDocument();
      });
    });
  });

  describe('Removing Dependencies', () => {
    it('should remove dependency when delete button is clicked and confirmed', async () => {
      // Mock window.confirm
      global.confirm = vi.fn(() => true);

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByTitle('Bağımlılığı kaldır');
      fireEvent.click(deleteButtons[0]);

      await waitFor(() => {
        expect(api.delete).toHaveBeenCalledWith(`/tasks/${mockTaskId}/dependencies/1`);
        expect(mockOnUpdate).toHaveBeenCalled();
      });
    });

    it('should not remove dependency when delete is cancelled', async () => {
      global.confirm = vi.fn(() => false);

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByTitle('Bağımlılığı kaldır');
      fireEvent.click(deleteButtons[0]);

      expect(api.delete).not.toHaveBeenCalled();
    });
  });

  describe('Dependency Graph Visualization', () => {
    it('should show graph when toggle button is clicked', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      const graphButton = screen.getByText('Göster');
      fireEvent.click(graphButton);

      await waitFor(() => {
        expect(screen.getByText('Gizle')).toBeInTheDocument();
        const canvas = document.querySelector('canvas');
        expect(canvas).toBeInTheDocument();
      });
    });

    it('should hide graph when toggle button is clicked again', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      // Show graph
      const showButton = screen.getByText('Göster');
      fireEvent.click(showButton);

      await waitFor(() => {
        expect(screen.getByText('Gizle')).toBeInTheDocument();
      });

      // Hide graph
      const hideButton = screen.getByText('Gizle');
      fireEvent.click(hideButton);

      await waitFor(() => {
        expect(screen.getByText('Göster')).toBeInTheDocument();
      });
    });

    it('should show message when no dependencies exist for graph', async () => {
      api.get.mockImplementation((url) => {
        if (url === `/tasks/${mockTaskId}/dependencies`) {
          return Promise.resolve({
            data: {
              dependencies: [],
              dependents: []
            }
          });
        }
        return Promise.resolve({ data: mockAvailableTasks });
      });

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Bu görevin başlaması için bekleyen bağımlılık yok/i)).toBeInTheDocument();
      });

      const graphButton = screen.getByText('Göster');
      fireEvent.click(graphButton);

      await waitFor(() => {
        expect(
          screen.getByText(/Bu görev için görselleştirilecek bağımlılık yok/i)
        ).toBeInTheDocument();
      });
    });
  });

  describe('Error Handling', () => {
    it('should display error message when API fails', async () => {
      api.get.mockRejectedValueOnce({
        response: { data: { error: 'Failed to load dependencies' } }
      });

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Failed to load dependencies')).toBeInTheDocument();
      });
    });

    it('should allow dismissing error message', async () => {
      api.get.mockRejectedValueOnce({
        response: { data: { error: 'Test error' } }
      });

      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Test error')).toBeInTheDocument();
      });

      const closeButton = screen.getByRole('button', { name: '' });
      fireEvent.click(closeButton);

      await waitFor(() => {
        expect(screen.queryByText('Test error')).not.toBeInTheDocument();
      });
    });
  });

  describe('Status Display', () => {
    it('should display correct status badges', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Tamamlandı')).toBeInTheDocument();
        expect(screen.getByText('Devam Ediyor')).toBeInTheDocument();
        expect(screen.getByText('Bekliyor')).toBeInTheDocument();
      });
    });

    it('should display due dates when available', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText(/Bitiş:/)).toBeInTheDocument();
      });
    });
  });

  describe('Dependency Types', () => {
    it('should display correct dependency type labels', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        const typeLabels = screen.getAllByText('Bitince Başla');
        expect(typeLabels.length).toBeGreaterThan(0);
      });
    });

    it('should allow selecting different dependency types when adding', async () => {
      render(
        <DependencyManager
          taskId={mockTaskId}
          taskTitle={mockTaskTitle}
          onUpdate={mockOnUpdate}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Dependency Task 1')).toBeInTheDocument();
      });

      // Open modal
      const addButton = screen.getByText('Bağımlılık Ekle');
      fireEvent.click(addButton);

      await waitFor(() => {
        expect(screen.getByText('Bağımlılık Türü')).toBeInTheDocument();
      });

      const typeSelect = screen.getByRole('combobox');
      expect(typeSelect).toBeInTheDocument();
      
      // Check that all types are available
      fireEvent.change(typeSelect, { target: { value: 'start-to-start' } });
      expect(typeSelect.value).toBe('start-to-start');
    });
  });
});
