import { create } from 'zustand';
import api from '../api';
import socket from '../socket';

// Helper to calculate a floating-point position between two neighbors
export const calculateNewPosition = (prevTask, nextTask) => {
  if (!prevTask && !nextTask) return 1000;
  if (!prevTask) return nextTask.position - 1000;
  if (!nextTask) return prevTask.position + 1000;
  return (prevTask.position + nextTask.position) / 2;
};

export const useBoardStore = create((set, get) => ({
  board: null,
  tasks: [],
  activities: [],
  onlineUsers: [],
  currentUserRole: 'viewer',
  loading: false,
  error: null,

  // Filters
  filters: {
    priority: 'all', // 'all' | 'low' | 'medium' | 'high' | 'urgent'
    assignee: 'all', // 'all' | userId
    search: '',
  },

  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    })),

  resetFilters: () =>
    set({
      filters: { priority: 'all', assignee: 'all', search: '' },
    }),

  // Load full board data, tasks, and activity logs
  fetchBoardData: async (boardId) => {
    set({ loading: true, error: null });
    try {
      const [boardRes, activityRes] = await Promise.all([
        api.get(`/boards/${boardId}`),
        api.get(`/activities/${boardId}`),
      ]);

      const sortedTasks = [...(boardRes.data.tasks || [])].sort(
        (a, b) => a.position - b.position
      );

      set({
        board: boardRes.data.board,
        tasks: sortedTasks,
        currentUserRole: boardRes.data.currentUserRole,
        activities: activityRes.data.activities || [],
        loading: false,
      });
    } catch (err) {
      set({
        error: err.response?.data?.message || 'Failed to load board',
        loading: false,
      });
    }
  },

  // Subscribe to Socket.IO events for active board
  bindSocketEvents: (boardId, currentUser) => {
    // Clean up any stale listeners before attaching
    socket.off('connect');
    socket.off('connect_error');
    socket.off('TASK_CREATED');
    socket.off('TASK_UPDATED');
    socket.off('TASK_MOVED');
    socket.off('TASK_DELETED');
    socket.off('ACTIVITY_CREATED');
    socket.off('MEMBER_UPDATED');
    socket.off('PRESENCE_UPDATED');

    const joinBoardRoom = () => {
      socket.emit('JOIN_BOARD', { boardId, user: currentUser });
    };

    // Re-join room on every connect/reconnect so real-time sync & presence survive drops/restarts
    socket.on('connect', joinBoardRoom);
    socket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
    });

    socket.on('TASK_CREATED', ({ task }) => {
      set((state) => {
        const exists = state.tasks.some((t) => t._id === task._id);
        if (exists) return state;
        return {
          tasks: [...state.tasks, task].sort((a, b) => a.position - b.position),
        };
      });
    });

    socket.on('TASK_UPDATED', ({ task }) => {
      set((state) => ({
        tasks: state.tasks
          .map((t) => (t._id === task._id ? task : t))
          .sort((a, b) => a.position - b.position),
      }));
    });

    socket.on('TASK_MOVED', ({ task }) => {
      set((state) => ({
        tasks: state.tasks
          .map((t) => (t._id === task._id ? task : t))
          .sort((a, b) => a.position - b.position),
      }));
    });

    socket.on('TASK_DELETED', ({ taskId }) => {
      set((state) => ({
        tasks: state.tasks.filter((t) => t._id !== taskId),
      }));
    });

    socket.on('ACTIVITY_CREATED', ({ activity }) => {
      set((state) => {
        const exists = state.activities.some((a) => a._id === activity._id);
        if (exists) return state;
        return {
          activities: [activity, ...state.activities],
        };
      });
    });

    socket.on('MEMBER_UPDATED', ({ board }) => {
      set({ board });
    });

    socket.on('PRESENCE_UPDATED', ({ users }) => {
      set({ onlineUsers: users || [] });
    });

    if (socket.connected) {
      joinBoardRoom();
    } else {
      socket.connect();
    }
  },

  unbindSocketEvents: (boardId) => {
    if (boardId && socket.connected) {
      socket.emit('LEAVE_BOARD', { boardId });
    }
    socket.off('connect');
    socket.off('connect_error');
    socket.off('TASK_CREATED');
    socket.off('TASK_UPDATED');
    socket.off('TASK_MOVED');
    socket.off('TASK_DELETED');
    socket.off('ACTIVITY_CREATED');
    socket.off('MEMBER_UPDATED');
    socket.off('PRESENCE_UPDATED');
    set({ onlineUsers: [] });
  },

  // Optimistic move with automatic rollback on API failure
  moveTaskOptimistic: async (taskId, targetColumnId, newPosition) => {
    const previousTasks = get().tasks;

    set((state) => ({
      tasks: state.tasks
        .map((task) =>
          task._id === taskId
            ? { ...task, columnId: targetColumnId, position: newPosition }
            : task
        )
        .sort((a, b) => a.position - b.position),
    }));

    try {
      const res = await api.patch(`/tasks/${taskId}/move`, {
        columnId: targetColumnId,
        position: newPosition,
      });

      set((state) => ({
        tasks: state.tasks
          .map((t) => (t._id === taskId ? res.data.task : t))
          .sort((a, b) => a.position - b.position),
      }));
    } catch (err) {
      // Rollback to snapshot before optimistic move
      set({
        tasks: previousTasks,
        error: err.response?.data?.message || 'Move failed; changes reverted',
      });
    }
  },

  createTask: async (payload) => {
    const res = await api.post('/tasks', payload);
    const created = res.data.task;
    set((state) => {
      const exists = state.tasks.some((t) => t._id === created._id);
      if (exists) return state;
      return {
        tasks: [...state.tasks, created].sort((a, b) => a.position - b.position),
      };
    });
    return created;
  },

  updateTask: async (taskId, payload) => {
    const res = await api.patch(`/tasks/${taskId}`, payload);
    const updated = res.data.task;
    set((state) => ({
      tasks: state.tasks.map((t) => (t._id === taskId ? updated : t)),
    }));
    return updated;
  },

  addComment: async (taskId, text) => {
    const res = await api.post(`/tasks/${taskId}/comments`, { text });
    const updated = res.data.task;
    set((state) => ({
      tasks: state.tasks.map((t) => (t._id === taskId ? updated : t)),
    }));
    return updated;
  },

  deleteTask: async (taskId) => {
    await api.delete(`/tasks/${taskId}`);
    set((state) => ({
      tasks: state.tasks.filter((t) => t._id !== taskId),
    }));
  },

  inviteMember: async (boardId, email, role) => {
    const res = await api.post(`/boards/${boardId}/invite`, { email, role });
    set({ board: res.data.board });
    return res.data;
  },

  updateMemberRole: async (boardId, memberId, role) => {
    const res = await api.patch(`/boards/${boardId}/members/${memberId}`, { role });
    set({ board: res.data.board });
    return res.data;
  },
}));