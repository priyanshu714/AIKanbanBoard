import React, { useEffect, useState } from 'react';
import api from './api';
import socket from './socket';
import { useBoardStore } from './store/useBoardStore';
import Navbar from './components/Navbar';
import Board from './components/Board';
import TaskModal from './components/TaskModal';
import ActivityLog from './components/ActivityLog';

export default function App() {
  const [user, setUser] = useState(null);
  const [boards, setBoards] = useState([]);
  const [boardId, setBoardId] = useState(
    localStorage.getItem('kanban_board_id') || ''
  );
  const [authChecking, setAuthChecking] = useState(true);

  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [activityOpen, setActivityOpen] = useState(false);

  const {
    board,
    tasks,
    loading,
    error,
    fetchBoardData,
    bindSocketEvents,
    unbindSocketEvents,
  } = useBoardStore();

  const loadUserBoards = async (preferredId = '') => {
    const boardsRes = await api.get('/boards');
    const userBoards = boardsRes.data.boards || [];
    setBoards(userBoards);

    const savedId = preferredId || localStorage.getItem('kanban_board_id') || '';
    const existsInList = userBoards.some((b) => b._id === savedId);
    const nextBoardId = existsInList ? savedId : userBoards[0]?._id || '';

    if (nextBoardId) {
      localStorage.setItem('kanban_board_id', nextBoardId);
      setBoardId(nextBoardId);
    }
  };

  useEffect(() => {
    const initSession = async () => {
      const token = localStorage.getItem('kanban_token');
      if (!token) {
        setAuthChecking(false);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        setUser(res.data.user);
        await loadUserBoards();
      } catch {
        localStorage.removeItem('kanban_token');
        localStorage.removeItem('kanban_board_id');
      } finally {
        setAuthChecking(false);
      }
    };
    initSession();
  }, []);

  useEffect(() => {
    if (!user || !boardId) return;
    fetchBoardData(boardId);
    bindSocketEvents(boardId, user);
    return () => {
      unbindSocketEvents(boardId);
    };
  }, [user, boardId, fetchBoardData, bindSocketEvents, unbindSocketEvents]);

  // Refresh board list when members change so new shared boards appear
  useEffect(() => {
    if (user && board?.members) {
      loadUserBoards(boardId).catch(() => {});
    }
  }, [board?.members?.length]);

  const handleSelectBoard = (newBoardId) => {
    if (!newBoardId || newBoardId === boardId) return;
    setSelectedTaskId(null);
    localStorage.setItem('kanban_board_id', newBoardId);
    setBoardId(newBoardId);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const payload = isRegister
        ? { name, email, password }
        : { email, password };

      const res = await api.post(endpoint, payload);
      localStorage.setItem('kanban_token', res.data.token);
      setUser(res.data.user);
      await loadUserBoards(res.data.defaultBoardId || '');
    } catch (err) {
      setAuthError(err.response?.data?.message || 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    unbindSocketEvents(boardId);
    socket.disconnect();
    localStorage.removeItem('kanban_token');
    localStorage.removeItem('kanban_board_id');
    setUser(null);
    setBoards([]);
    setBoardId('');
  };

  const activeTask = tasks.find((t) => t._id === selectedTaskId) || null;

  if (authChecking) {
    return <div className="center-status">Loading workspace...</div>;
  }

  if (!user) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card">
          <h1>
            {isRegister
              ? 'Create your workspace account'
              : 'Sign in to Kanban Board'}
          </h1>
          <p className="auth-subtitle">
            Real-time collaborative project board with drag-and-drop sync.
          </p>

          <form onSubmit={handleAuthSubmit} className="auth-form">
            {isRegister && (
              <div className="field-group">
                <label>Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                />
              </div>
            )}

            <div className="field-group">
              <label>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
              />
            </div>

            <div className="field-group">
              <label>Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            {authError && <p className="error-text">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="btn-primary"
            >
              {authLoading
                ? 'Please wait...'
                : isRegister
                ? 'Sign Up'
                : 'Sign In'}
            </button>
          </form>

          <div className="auth-switch">
            {isRegister
              ? 'Already have an account?'
              : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => {
                setIsRegister((prev) => !prev);
                setAuthError('');
              }}
            >
              {isRegister ? 'Sign In' : 'Create one'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        currentUser={user}
        boards={boards}
        activeBoardId={boardId}
        onSelectBoard={handleSelectBoard}
        onLogout={handleLogout}
        onToggleActivity={() => setActivityOpen((prev) => !prev)}
      />

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <div className="center-status">Loading board...</div>
      ) : (
        <Board onSelectTask={(task) => setSelectedTaskId(task._id)} />
      )}

      <TaskModal task={activeTask} onClose={() => setSelectedTaskId(null)} />

      <ActivityLog
        isOpen={activityOpen}
        onClose={() => setActivityOpen(false)}
      />
    </div>
  );
}