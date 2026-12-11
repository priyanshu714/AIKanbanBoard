require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const boardRoutes = require('./routes/boardRoutes');
const taskRoutes = require('./routes/taskRoutes');
const activityRoutes = require('./routes/activityRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();
const server = http.createServer(app);

// Connect to MongoDB
connectDB();

// Normalize allowed origins (supports comma-separated CLIENT_URL and strips trailing slashes)
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const corsOrigin = (origin, callback) => {
  if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
    return callback(null, true);
  }
  return callback(new Error(`CORS blocked for origin: ${origin}`));
};

// Middleware
app.set('trust proxy', 1);
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(express.json());

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

// Make io accessible inside Express controllers via req.app.get('io')
app.set('io', io);

// Track active viewers per board: Map<boardId, Map<socketId, userInfo>>
const boardViewers = new Map();

const emitPresence = (boardId) => {
  const roomMap = boardViewers.get(boardId);
  const users = roomMap ? Array.from(roomMap.values()) : [];
  // Deduplicate by userId so opening 2 tabs doesn't show duplicate avatars
  const uniqueUsers = Array.from(
    new Map(users.map((u) => [u._id?.toString(), u])).values()
  );
  io.to(boardId).emit('PRESENCE_UPDATED', { users: uniqueUsers });
};

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on('JOIN_BOARD', ({ boardId, user } = {}) => {
    if (!boardId) return;
    const roomId = boardId.toString();

    // Clean up previous board room if switching boards without an explicit LEAVE_BOARD
    const prevRoomId = socket.data.boardId;
    if (prevRoomId && prevRoomId !== roomId) {
      socket.leave(prevRoomId);
      if (boardViewers.has(prevRoomId)) {
        boardViewers.get(prevRoomId).delete(socket.id);
        if (boardViewers.get(prevRoomId).size === 0) {
          boardViewers.delete(prevRoomId);
        }
        emitPresence(prevRoomId);
      }
    }

    socket.join(roomId);
    socket.data.boardId = roomId;

    if (!boardViewers.has(roomId)) {
      boardViewers.set(roomId, new Map());
    }
    const userId = user?._id || user?.id;
    if (userId) {
      boardViewers.get(roomId).set(socket.id, {
        _id: userId.toString(),
        name: user.name,
        avatar: user.avatar || '',
      });
    }
    emitPresence(roomId);
  });

  socket.on('LEAVE_BOARD', ({ boardId } = {}) => {
    if (!boardId) return;
    const roomId = boardId.toString();
    socket.leave(roomId);
    if (socket.data.boardId === roomId) {
      socket.data.boardId = null;
    }
    if (boardViewers.has(roomId)) {
      boardViewers.get(roomId).delete(socket.id);
      if (boardViewers.get(roomId).size === 0) {
        boardViewers.delete(roomId);
      }
      emitPresence(roomId);
    }
  });

  socket.on('disconnect', () => {
    const roomId = socket.data.boardId;
    if (roomId && boardViewers.has(roomId)) {
      boardViewers.get(roomId).delete(socket.id);
      if (boardViewers.get(roomId).size === 0) {
        boardViewers.delete(roomId);
      }
      emitPresence(roomId);
    }
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/boards', boardRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/ai', aiRoutes);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});