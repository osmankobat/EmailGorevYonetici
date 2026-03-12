import { create } from 'zustand';
import api from '../services/api';

export const useTaskStore = create((set, get) => ({
  tasks: [],
  currentTask: null,
  loading: false,
  error: null,
  filters: { status: '', priority: '', category: '', search: '', source: '', assigneeId: '', showHidden: '' },

  fetchTasks: async () => {
    set({ loading: true, error: null });
    try {
      const params = new URLSearchParams();
      const { filters } = get();
      Object.entries(filters).forEach(([k, v]) => v && params.append(k, v));
      
      const { data } = await api.get(`/tasks?${params}`);
      set({ tasks: data, loading: false, error: null });
    } catch (error) {
      const message = error.response?.data?.error || error.message || 'Görevler yüklenemedi';
      set({ loading: false, error: message });
      console.error('fetchTasks error:', message);
    }
  },

  fetchTask: async (id) => {
    const { data } = await api.get(`/tasks/${id}`);
    set({ currentTask: data });
    return data;
  },

  createTask: async (taskData) => {
    const { data } = await api.post('/tasks', taskData);
    set(state => ({ tasks: [data, ...state.tasks] }));
    return data;
  },

  updateTask: async (id, taskData) => {
    const { data } = await api.put(`/tasks/${id}`, taskData);
    set(state => ({
      tasks: state.tasks.map(t => t.id === id ? data : t),
      currentTask: state.currentTask?.id === id ? data : state.currentTask
    }));
    return data;
  },

  deleteTask: async (id) => {
    await api.delete(`/tasks/${id}`);
    set(state => ({ tasks: state.tasks.filter(t => t.id !== id) }));
  },

  addNote: async (taskId, content, noteType = 'general') => {
    const { data } = await api.post(`/tasks/${taskId}/notes`, { content, noteType });
    return data;
  },

  addSubtask: async (taskId, title) => {
    const { data } = await api.post(`/tasks/${taskId}/subtasks`, { title });
    return data;
  },

  toggleSubtask: async (subtaskId) => {
    const { data } = await api.patch(`/tasks/subtasks/${subtaskId}/toggle`);
    return data;
  },

  setFilters: (filters) => set({ filters }),
}));
