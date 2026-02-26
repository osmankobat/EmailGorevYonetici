import { create } from 'zustand';
import api from '../services/api';

export const useFilterStore = create((set, get) => ({
  savedFilters: [],
  currentCriteria: [],
  loading: false,

  // Fetch saved filter sets
  fetchSavedFilters: async () => {
    set({ loading: true });
    try {
      const { data } = await api.get('/filters');
      set({ savedFilters: data, loading: false });
    } catch (error) {
      console.error('Failed to fetch filters:', error);
      set({ loading: false });
      throw error;
    }
  },

  // Save new filter set
  saveFilterSet: async (name, criteria) => {
    try {
      const { data } = await api.post('/filters', { name, criteria });
      set(state => ({
        savedFilters: [data, ...state.savedFilters]
      }));
      return data;
    } catch (error) {
      console.error('Failed to save filter:', error);
      throw error;
    }
  },

  // Delete filter set
  deleteFilterSet: async (id) => {
    try {
      await api.delete(`/filters/${id}`);
      set(state => ({
        savedFilters: state.savedFilters.filter(f => f.id !== id)
      }));
    } catch (error) {
      console.error('Failed to delete filter:', error);
      throw error;
    }
  },

  // Apply filters to get tasks
  applyFilters: async (criteria) => {
    set({ currentCriteria: criteria });
    try {
      const { data } = await api.post('/filters/apply', { criteria });
      return data;
    } catch (error) {
      console.error('Failed to apply filters:', error);
      throw error;
    }
  },

  // Set current criteria
  setCurrentCriteria: (criteria) => set({ currentCriteria: criteria }),

  // Clear filters
  clearFilters: () => set({ currentCriteria: [] })
}));
