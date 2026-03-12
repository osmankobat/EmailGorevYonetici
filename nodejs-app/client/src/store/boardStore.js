import { create } from 'zustand';
import api from '../services/api';

export const useBoardStore = create((set, get) => ({
  // State
  boards: [],
  currentBoard: null,
  currentView: null,
  cards: [],
  groupedCards: null,
  properties: [],
  views: [],
  members: [],
  templates: [],
  archivedCards: [],
  history: [],
  historyTotal: 0,
  loading: false,
  error: null,

  // Undo/Redo stacks
  undoStack: [],
  redoStack: [],

  // --- Board CRUD ---
  fetchBoards: async (projectId) => {
    set({ loading: true, error: null });
    try {
      const params = projectId ? `?projectId=${projectId}` : '';
      const { data } = await api.get(`/boards${params}`);
      set({ boards: data, loading: false });
    } catch (error) {
      set({ loading: false, error: error.response?.data?.error || 'Panolar yüklenemedi' });
    }
  },

  fetchBoard: async (id) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.get(`/boards/${id}`);
      set({
        currentBoard: data,
        properties: data.properties || [],
        views: data.views || [],
        cards: data.cards || [],
        members: data.members || [],
        currentView: data.views?.[0] || null,
        loading: false
      });
      return data;
    } catch (error) {
      set({ loading: false, error: error.response?.data?.error || 'Pano yüklenemedi' });
      return null;
    }
  },

  createBoard: async (boardData) => {
    const { data } = await api.post('/boards', boardData);
    set(s => ({ boards: [data, ...s.boards] }));
    return data;
  },

  updateBoard: async (id, boardData) => {
    const { data } = await api.put(`/boards/${id}`, boardData);
    set(s => ({
      currentBoard: s.currentBoard?.id === id ? { ...s.currentBoard, ...data } : s.currentBoard,
      boards: s.boards.map(b => b.id === id ? { ...b, ...data } : b)
    }));
    return data;
  },

  deleteBoard: async (id) => {
    await api.delete(`/boards/${id}`);
    set(s => ({
      boards: s.boards.filter(b => b.id !== id),
      currentBoard: s.currentBoard?.id === id ? null : s.currentBoard
    }));
  },

  duplicateBoard: async (id) => {
    const { data } = await api.post(`/boards/${id}/duplicate`);
    set(s => ({ boards: [data, ...s.boards] }));
    return data;
  },

  // --- Templates ---
  fetchTemplates: async () => {
    try {
      const { data } = await api.get('/boards/templates');
      set({ templates: data });
    } catch { /* ignore */ }
  },

  createFromTemplate: async (templateId, opts) => {
    const { data } = await api.post(`/boards/from-template/${templateId}`, opts);
    set(s => ({ boards: [data, ...s.boards] }));
    return data;
  },

  // --- Views ---
  setCurrentView: (view) => set({ currentView: view }),

  createView: async (boardId, viewData) => {
    const { data } = await api.post(`/boards/${boardId}/views`, viewData);
    set(s => ({ views: [...s.views, data] }));
    return data;
  },

  updateView: async (boardId, viewId, viewData) => {
    const { data } = await api.put(`/boards/${boardId}/views/${viewId}`, viewData);
    set(s => ({
      views: s.views.map(v => v.id === viewId ? data : v),
      currentView: s.currentView?.id === viewId ? data : s.currentView
    }));
    return data;
  },

  deleteView: async (boardId, viewId) => {
    await api.delete(`/boards/${boardId}/views/${viewId}`);
    set(s => {
      const views = s.views.filter(v => v.id !== viewId);
      return {
        views,
        currentView: s.currentView?.id === viewId ? views[0] || null : s.currentView
      };
    });
  },

  // --- Properties ---
  createProperty: async (boardId, propData) => {
    const { data } = await api.post(`/boards/${boardId}/properties`, propData);
    set(s => ({ properties: [...s.properties, data] }));
    return data;
  },

  updateProperty: async (boardId, propId, propData) => {
    const { data } = await api.put(`/boards/${boardId}/properties/${propId}`, propData);
    set(s => ({ properties: s.properties.map(p => p.id === propId ? data : p) }));
    return data;
  },

  deleteProperty: async (boardId, propId) => {
    await api.delete(`/boards/${boardId}/properties/${propId}`);
    set(s => ({ properties: s.properties.filter(p => p.id !== propId) }));
  },

  // --- Cards ---
  fetchCards: async (boardId, viewId) => {
    try {
      const params = viewId ? `?viewId=${viewId}` : '';
      const { data } = await api.get(`/boards/${boardId}/cards${params}`);
      if (viewId && data.grouped) {
        set({ cards: data.cards, groupedCards: data.grouped });
      } else {
        set({ cards: Array.isArray(data) ? data : data.cards || [], groupedCards: null });
      }
    } catch { /* ignore */ }
  },

  createCard: async (boardId, cardData) => {
    const { data } = await api.post(`/boards/${boardId}/cards`, cardData);
    set(s => ({ cards: [...s.cards, data] }));
    return data;
  },

  updateCard: async (boardId, cardId, cardData) => {
    const oldCard = get().cards.find(c => c.id === cardId);
    const { data } = await api.put(`/boards/${boardId}/cards/${cardId}`, cardData);
    set(s => ({ cards: s.cards.map(c => c.id === cardId ? data : c) }));
    if (oldCard) {
      get().pushUndo({
        desc: `Kart güncelle: ${data.title}`,
        undo: async () => {
          const { title, icon, coverImage } = oldCard;
          const { data: restored } = await api.put(`/boards/${boardId}/cards/${cardId}`, { title, icon, coverImage });
          set(s => ({ cards: s.cards.map(c => c.id === cardId ? restored : c) }));
        },
        redo: async () => {
          const { data: redone } = await api.put(`/boards/${boardId}/cards/${cardId}`, cardData);
          set(s => ({ cards: s.cards.map(c => c.id === cardId ? redone : c) }));
        }
      });
    }
    return data;
  },

  deleteCard: async (boardId, cardId) => {
    const oldCard = get().cards.find(c => c.id === cardId);
    await api.delete(`/boards/${boardId}/cards/${cardId}`);
    set(s => ({ cards: s.cards.filter(c => c.id !== cardId) }));
    if (oldCard) {
      get().pushUndo({
        desc: `Kart sil: ${oldCard.title}`,
        undo: async () => {
          const { data } = await api.post(`/boards/${boardId}/cards`, { title: oldCard.title, icon: oldCard.icon, coverImage: oldCard.coverImage });
          set(s => ({ cards: [...s.cards, data] }));
          return data;
        },
        redo: async () => {
          const current = get().cards.find(c => c.title === oldCard.title);
          if (current) {
            await api.delete(`/boards/${boardId}/cards/${current.id}`);
            set(s => ({ cards: s.cards.filter(c => c.id !== current.id) }));
          }
        }
      });
    }
  },

  archiveCard: async (boardId, cardId, isArchived = true) => {
    const { data } = await api.put(`/boards/${boardId}/cards/${cardId}/archive`, { isArchived });
    if (isArchived) {
      set(s => ({ cards: s.cards.filter(c => c.id !== cardId) }));
    } else {
      set(s => ({ cards: [...s.cards, data], archivedCards: s.archivedCards.filter(c => c.id !== cardId) }));
    }
    return data;
  },

  duplicateCard: async (boardId, cardId) => {
    const { data } = await api.post(`/boards/${boardId}/cards/${cardId}/duplicate`);
    set(s => ({ cards: [...s.cards, data] }));
    return data;
  },

  fetchArchivedCards: async (boardId) => {
    try {
      const { data } = await api.get(`/boards/${boardId}/cards?archived=true`);
      set({ archivedCards: Array.isArray(data) ? data : [] });
    } catch { /* ignore */ }
  },

  reorderCards: async (boardId, cardOrders) => {
    // Optimistic update
    set(s => ({
      cards: s.cards.map(c => {
        const order = cardOrders.find(o => o.id === c.id);
        return order ? { ...c, orderIndex: order.orderIndex } : c;
      })
    }));
    await api.put(`/boards/${boardId}/cards/reorder`, { cardOrders });
  },

  setCardPropertyValue: async (boardId, cardId, propertyId, value) => {
    const card = get().cards.find(c => c.id === cardId);
    const oldPv = card?.propertyValues?.find(pv => pv.propertyId === propertyId);
    const oldValue = oldPv?.value || '';

    const { data } = await api.put(`/boards/${boardId}/cards/${cardId}/properties/${propertyId}`, { value });
    const applyValue = (val) => {
      set(s => ({
        cards: s.cards.map(c => {
          if (c.id !== cardId) return c;
          const pvs = c.propertyValues || [];
          const existing = pvs.findIndex(pv => pv.propertyId === propertyId);
          const newPvs = [...pvs];
          if (existing >= 0) {
            newPvs[existing] = { ...newPvs[existing], value: val };
          } else {
            newPvs.push({ ...data, value: val });
          }
          return { ...c, propertyValues: newPvs };
        })
      }));
    };

    applyValue(data.value);

    get().pushUndo({
      desc: `Özellik değiştir`,
      undo: async () => {
        await api.put(`/boards/${boardId}/cards/${cardId}/properties/${propertyId}`, { value: oldValue });
        applyValue(oldValue);
      },
      redo: async () => {
        await api.put(`/boards/${boardId}/cards/${cardId}/properties/${propertyId}`, { value });
        applyValue(value);
      }
    });

    return data;
  },

  // --- Members ---
  addMember: async (boardId, userId, role) => {
    const { data } = await api.post(`/boards/${boardId}/members`, { userId, memberRole: role });
    set(s => ({ members: [...s.members.filter(m => m.userId !== userId), data] }));
    return data;
  },

  removeMember: async (boardId, userId) => {
    await api.delete(`/boards/${boardId}/members/${userId}`);
    set(s => ({ members: s.members.filter(m => m.user?.id !== userId) }));
  },

  // --- Sharing ---
  shareBoard: async (boardId) => {
    const { data } = await api.post(`/boards/${boardId}/share`);
    set(s => ({
      currentBoard: s.currentBoard?.id === boardId
        ? { ...s.currentBoard, shareToken: data.shareToken, isPublic: true }
        : s.currentBoard
    }));
    return data.shareToken;
  },

  unshareBoard: async (boardId) => {
    await api.delete(`/boards/${boardId}/share`);
    set(s => ({
      currentBoard: s.currentBoard?.id === boardId
        ? { ...s.currentBoard, shareToken: null, isPublic: false }
        : s.currentBoard
    }));
  },

  // --- Activity History ---
  fetchHistory: async (boardId, offset = 0) => {
    try {
      const { data } = await api.get(`/boards/${boardId}/history?limit=50&offset=${offset}`);
      if (offset === 0) {
        set({ history: data.history || [], historyTotal: data.total || 0 });
      } else {
        set(s => ({
          history: [...s.history, ...(data.history || [])],
          historyTotal: data.total || 0
        }));
      }
    } catch { /* ignore */ }
  },

  // --- Content Blocks ---
  createBlock: async (cardId, blockData) => {
    const { data } = await api.post(`/card-blocks/${cardId}/blocks`, blockData);
    return data;
  },

  updateBlock: async (cardId, blockId, blockData) => {
    const { data } = await api.put(`/card-blocks/${cardId}/blocks/${blockId}`, blockData);
    return data;
  },

  deleteBlock: async (cardId, blockId) => {
    await api.delete(`/card-blocks/${cardId}/blocks/${blockId}`);
  },

  // --- Undo/Redo ---
  pushUndo: (action) => {
    set(s => ({
      undoStack: [...s.undoStack.slice(-49), action],
      redoStack: []
    }));
  },

  undo: async () => {
    const { undoStack } = get();
    if (!undoStack.length) return;
    const action = undoStack[undoStack.length - 1];
    set(s => ({
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...s.redoStack, action]
    }));
    if (action.undo) await action.undo();
  },

  redo: async () => {
    const { redoStack } = get();
    if (!redoStack.length) return;
    const action = redoStack[redoStack.length - 1];
    set(s => ({
      redoStack: s.redoStack.slice(0, -1),
      undoStack: [...s.undoStack, action]
    }));
    if (action.redo) await action.redo();
  },

  // --- Reset ---
  resetBoard: () => set({
    currentBoard: null,
    currentView: null,
    cards: [],
    groupedCards: null,
    properties: [],
    views: [],
    members: [],
    archivedCards: [],
    history: [],
    historyTotal: 0,
    undoStack: [],
    redoStack: []
  })
}));
