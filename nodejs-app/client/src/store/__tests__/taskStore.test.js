import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTaskStore } from '../taskStore';

// Mock the api module
vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import api from '../../services/api';

describe('taskStore', () => {
  beforeEach(() => {
    useTaskStore.setState({
      tasks: [],
      currentTask: null,
      loading: false,
      filters: { status: '', priority: '', category: '', search: '' },
    });
    vi.clearAllMocks();
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const state = useTaskStore.getState();
      expect(state.tasks).toEqual([]);
      expect(state.currentTask).toBeNull();
      expect(state.loading).toBe(false);
      expect(state.filters).toEqual({ status: '', priority: '', category: '', search: '' });
    });
  });

  describe('fetchTasks', () => {
    it('should fetch tasks and update state', async () => {
      const mockTasks = [
        { id: '1', title: 'Task 1', status: 'open' },
        { id: '2', title: 'Task 2', status: 'done' },
      ];
      api.get.mockResolvedValueOnce({ data: mockTasks });

      await useTaskStore.getState().fetchTasks();

      const state = useTaskStore.getState();
      expect(state.tasks).toEqual(mockTasks);
      expect(state.loading).toBe(false);
    });

    it('should set loading to true while fetching', async () => {
      let resolvePromise;
      api.get.mockReturnValueOnce(
        new Promise((resolve) => {
          resolvePromise = resolve;
        })
      );

      const fetchPromise = useTaskStore.getState().fetchTasks();

      // Loading should be true while request is in flight
      expect(useTaskStore.getState().loading).toBe(true);

      resolvePromise({ data: [] });
      await fetchPromise;

      expect(useTaskStore.getState().loading).toBe(false);
    });

    it('should set loading to false on error and re-throw', async () => {
      const error = new Error('Network error');
      api.get.mockRejectedValueOnce(error);

      await expect(useTaskStore.getState().fetchTasks()).rejects.toThrow('Network error');

      expect(useTaskStore.getState().loading).toBe(false);
    });

    it('should pass filter parameters in query string', async () => {
      useTaskStore.setState({
        filters: { status: 'open', priority: 'high', category: '', search: '' },
      });
      api.get.mockResolvedValueOnce({ data: [] });

      await useTaskStore.getState().fetchTasks();

      const calledUrl = api.get.mock.calls[0][0];
      expect(calledUrl).toContain('status=open');
      expect(calledUrl).toContain('priority=high');
      // Empty filters should not appear in the query string
      expect(calledUrl).not.toContain('category=');
      expect(calledUrl).not.toContain('search=');
    });

    it('should not include empty filter values in query params', async () => {
      useTaskStore.setState({
        filters: { status: '', priority: '', category: '', search: '' },
      });
      api.get.mockResolvedValueOnce({ data: [] });

      await useTaskStore.getState().fetchTasks();

      const calledUrl = api.get.mock.calls[0][0];
      expect(calledUrl).toBe('/tasks?');
    });

    it('should pass search filter in query string', async () => {
      useTaskStore.setState({
        filters: { status: '', priority: '', category: '', search: 'urgent' },
      });
      api.get.mockResolvedValueOnce({ data: [] });

      await useTaskStore.getState().fetchTasks();

      const calledUrl = api.get.mock.calls[0][0];
      expect(calledUrl).toContain('search=urgent');
    });
  });

  describe('fetchTask', () => {
    it('should fetch a single task by id and set as currentTask', async () => {
      const mockTask = { id: '1', title: 'Task 1', status: 'open', notes: [] };
      api.get.mockResolvedValueOnce({ data: mockTask });

      const result = await useTaskStore.getState().fetchTask('1');

      expect(api.get).toHaveBeenCalledWith('/tasks/1');
      expect(useTaskStore.getState().currentTask).toEqual(mockTask);
      expect(result).toEqual(mockTask);
    });
  });

  describe('createTask', () => {
    it('should create task and prepend to list', async () => {
      const existingTasks = [{ id: '1', title: 'Existing Task' }];
      useTaskStore.setState({ tasks: existingTasks });

      const newTask = { id: '2', title: 'New Task', status: 'open' };
      api.post.mockResolvedValueOnce({ data: newTask });

      const result = await useTaskStore.getState().createTask({ title: 'New Task' });

      expect(api.post).toHaveBeenCalledWith('/tasks', { title: 'New Task' });

      const state = useTaskStore.getState();
      expect(state.tasks).toHaveLength(2);
      expect(state.tasks[0]).toEqual(newTask); // New task prepended
      expect(state.tasks[1]).toEqual(existingTasks[0]);
      expect(result).toEqual(newTask);
    });

    it('should throw error on failed task creation', async () => {
      api.post.mockRejectedValueOnce(new Error('Validation error'));

      await expect(
        useTaskStore.getState().createTask({ title: '' })
      ).rejects.toThrow('Validation error');
    });
  });

  describe('updateTask', () => {
    it('should update a task in the list', async () => {
      const tasks = [
        { id: '1', title: 'Task 1', status: 'open' },
        { id: '2', title: 'Task 2', status: 'open' },
      ];
      useTaskStore.setState({ tasks });

      const updatedTask = { id: '1', title: 'Updated Task 1', status: 'done' };
      api.put.mockResolvedValueOnce({ data: updatedTask });

      const result = await useTaskStore.getState().updateTask('1', { title: 'Updated Task 1', status: 'done' });

      expect(api.put).toHaveBeenCalledWith('/tasks/1', { title: 'Updated Task 1', status: 'done' });

      const state = useTaskStore.getState();
      expect(state.tasks[0]).toEqual(updatedTask);
      expect(state.tasks[1]).toEqual(tasks[1]); // Other tasks unchanged
      expect(result).toEqual(updatedTask);
    });

    it('should update currentTask if it matches the updated task id', async () => {
      const currentTask = { id: '1', title: 'Task 1', status: 'open' };
      useTaskStore.setState({
        tasks: [currentTask],
        currentTask: currentTask,
      });

      const updatedTask = { id: '1', title: 'Updated', status: 'done' };
      api.put.mockResolvedValueOnce({ data: updatedTask });

      await useTaskStore.getState().updateTask('1', { title: 'Updated', status: 'done' });

      expect(useTaskStore.getState().currentTask).toEqual(updatedTask);
    });

    it('should not update currentTask if it does not match the updated task id', async () => {
      const currentTask = { id: '2', title: 'Task 2', status: 'open' };
      useTaskStore.setState({
        tasks: [
          { id: '1', title: 'Task 1', status: 'open' },
          currentTask,
        ],
        currentTask: currentTask,
      });

      const updatedTask = { id: '1', title: 'Updated', status: 'done' };
      api.put.mockResolvedValueOnce({ data: updatedTask });

      await useTaskStore.getState().updateTask('1', { title: 'Updated', status: 'done' });

      // currentTask should remain Task 2
      expect(useTaskStore.getState().currentTask).toEqual(currentTask);
    });
  });

  describe('deleteTask', () => {
    it('should remove task from the list', async () => {
      const tasks = [
        { id: '1', title: 'Task 1' },
        { id: '2', title: 'Task 2' },
        { id: '3', title: 'Task 3' },
      ];
      useTaskStore.setState({ tasks });

      api.delete.mockResolvedValueOnce({});

      await useTaskStore.getState().deleteTask('2');

      expect(api.delete).toHaveBeenCalledWith('/tasks/2');

      const state = useTaskStore.getState();
      expect(state.tasks).toHaveLength(2);
      expect(state.tasks.find((t) => t.id === '2')).toBeUndefined();
    });

    it('should throw error on failed deletion', async () => {
      useTaskStore.setState({ tasks: [{ id: '1', title: 'Task 1' }] });
      api.delete.mockRejectedValueOnce(new Error('Not found'));

      await expect(useTaskStore.getState().deleteTask('1')).rejects.toThrow('Not found');
    });
  });

  describe('addNote', () => {
    it('should post a note to the task', async () => {
      const mockNote = { id: 'n1', content: 'Test note', noteType: 'general' };
      api.post.mockResolvedValueOnce({ data: mockNote });

      const result = await useTaskStore.getState().addNote('task-1', 'Test note', 'general');

      expect(api.post).toHaveBeenCalledWith('/tasks/task-1/notes', {
        content: 'Test note',
        noteType: 'general',
      });
      expect(result).toEqual(mockNote);
    });

    it('should default noteType to general', async () => {
      api.post.mockResolvedValueOnce({ data: {} });

      await useTaskStore.getState().addNote('task-1', 'A note');

      expect(api.post).toHaveBeenCalledWith('/tasks/task-1/notes', {
        content: 'A note',
        noteType: 'general',
      });
    });
  });

  describe('addSubtask', () => {
    it('should post a subtask to the task', async () => {
      const mockSubtask = { id: 'st1', title: 'Subtask 1', completed: false };
      api.post.mockResolvedValueOnce({ data: mockSubtask });

      const result = await useTaskStore.getState().addSubtask('task-1', 'Subtask 1');

      expect(api.post).toHaveBeenCalledWith('/tasks/task-1/subtasks', { title: 'Subtask 1' });
      expect(result).toEqual(mockSubtask);
    });
  });

  describe('toggleSubtask', () => {
    it('should toggle subtask completion status', async () => {
      const mockToggled = { id: 'st1', title: 'Subtask', completed: true };
      api.patch.mockResolvedValueOnce({ data: mockToggled });

      const result = await useTaskStore.getState().toggleSubtask('st1');

      expect(api.patch).toHaveBeenCalledWith('/tasks/subtasks/st1/toggle');
      expect(result).toEqual(mockToggled);
    });
  });

  describe('setFilters', () => {
    it('should update filters', () => {
      const newFilters = { status: 'done', priority: 'high', category: 'work', search: 'test' };

      useTaskStore.getState().setFilters(newFilters);

      expect(useTaskStore.getState().filters).toEqual(newFilters);
    });

    it('should overwrite all filters', () => {
      useTaskStore.setState({
        filters: { status: 'open', priority: 'low', category: '', search: '' },
      });

      const newFilters = { status: '', priority: '', category: 'personal', search: '' };
      useTaskStore.getState().setFilters(newFilters);

      expect(useTaskStore.getState().filters).toEqual(newFilters);
    });
  });
});
