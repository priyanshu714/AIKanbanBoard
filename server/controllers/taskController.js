const Board = require('../models/Board');
const Task = require('../models/Task');
const Activity = require('../models/Activity');
const { getMemberRole } = require('./boardController');

// Helper: verify user can edit on this board (admin or member)
const authorizeBoardEditor = async (boardId, userId) => {
  const board = await Board.findById(boardId);
  if (!board) {
    return { error: { status: 404, message: 'Board not found' } };
  }
  const role = getMemberRole(board, userId);
  if (!role) {
    return { error: { status: 403, message: 'Not a member of this board' } };
  }
  if (role === 'viewer') {
    return { error: { status: 403, message: 'Viewers have read-only access' } };
  }
  return { board, role };
};

// Helper: create & populate an activity log + emit via Socket.IO
const recordActivity = async (req, { boardId, action, taskId = null, message, meta = {} }) => {
  const activity = await Activity.create({
    boardId,
    actor: req.user._id,
    action,
    taskId,
    message,
    meta,
  });
  await activity.populate('actor', 'name email avatar');

  const io = req.app.get('io');
  if (io) {
    io.to(boardId.toString()).emit('ACTIVITY_CREATED', { activity });
  }
  return activity;
};

// @desc    Create a new task in a column
// @route   POST /api/tasks
const createTask = async (req, res) => {
  try {
    const { boardId, columnId, title, description, priority, assignee, dueDate } = req.body;

    if (!boardId || !columnId || !title) {
      return res.status(400).json({ message: 'boardId, columnId, and title are required' });
    }

    const { board, error } = await authorizeBoardEditor(boardId, req.user._id);
    if (error) {
      return res.status(error.status).json({ message: error.message });
    }

    const column = board.columns.find((col) => col.id === columnId);
    if (!column) {
      return res.status(400).json({ message: 'Invalid columnId for this board' });
    }

    // Place new task at the end of the target column
    const lastTask = await Task.findOne({ boardId, columnId }).sort({ position: -1 });
    const nextPosition = lastTask ? lastTask.position + 1000 : 1000;

    const task = await Task.create({
      boardId,
      columnId,
      title,
      description: description || '',
      position: nextPosition,
      priority: priority || 'medium',
      assignee: assignee || null,
      dueDate: dueDate || null,
      createdBy: req.user._id,
    });

    const populatedTask = await Task.findById(task._id)
      .populate('assignee', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar');

    const activity = await recordActivity(req, {
      boardId,
      action: 'TASK_CREATED',
      taskId: task._id,
      message: `${req.user.name} created "${task.title}" in ${column.title}`,
      meta: { toColumn: column.title },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(boardId.toString()).emit('TASK_CREATED', { task: populatedTask });
    }

    res.status(201).json({ task: populatedTask, activity });
  } catch (error) {
    res.status(500).json({ message: 'Failed to create task', error: error.message });
  }
};

// @desc    Update task fields (title, description, priority, assignee, dueDate)
// @route   PATCH /api/tasks/:taskId
const updateTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const existingTask = await Task.findById(taskId);

    if (!existingTask) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { error } = await authorizeBoardEditor(existingTask.boardId, req.user._id);
    if (error) {
      return res.status(error.status).json({ message: error.message });
    }

    const allowedFields = ['title', 'description', 'priority', 'assignee', 'dueDate'];
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        existingTask[field] = req.body[field];
      }
    });

    await existingTask.save();

    const populatedTask = await Task.findById(existingTask._id)
      .populate('assignee', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar');

    const activity = await recordActivity(req, {
      boardId: existingTask.boardId,
      action: 'TASK_UPDATED',
      taskId: existingTask._id,
      message: `${req.user.name} updated "${existingTask.title}"`,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(existingTask.boardId.toString()).emit('TASK_UPDATED', { task: populatedTask });
    }

    res.json({ task: populatedTask, activity });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update task', error: error.message });
  }
};

// @desc    Move task across columns or reorder within column
// @route   PATCH /api/tasks/:taskId/move
const moveTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { columnId, position } = req.body;

    if (!columnId || typeof position !== 'number') {
      return res.status(400).json({ message: 'columnId and numeric position are required' });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { board, error } = await authorizeBoardEditor(task.boardId, req.user._id);
    if (error) {
      return res.status(error.status).json({ message: error.message });
    }

    const targetCol = board.columns.find((c) => c.id === columnId);
    if (!targetCol) {
      return res.status(400).json({ message: 'Target column not found' });
    }

    const prevColumnId = task.columnId;
    const prevColTitle = board.columns.find((c) => c.id === prevColumnId)?.title || prevColumnId;

    task.columnId = columnId;
    task.position = position;
    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignee', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar');

    const message =
      prevColumnId !== columnId
        ? `${req.user.name} moved "${task.title}" from ${prevColTitle} to ${targetCol.title}`
        : `${req.user.name} reordered "${task.title}" in ${targetCol.title}`;

    const activity = await recordActivity(req, {
      boardId: task.boardId,
      action: 'TASK_MOVED',
      taskId: task._id,
      message,
      meta: { fromColumn: prevColTitle, toColumn: targetCol.title },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(task.boardId.toString()).emit('TASK_MOVED', {
        task: populatedTask,
        fromColumnId: prevColumnId,
        toColumnId: columnId,
      });
    }

    res.json({ task: populatedTask, activity });
  } catch (error) {
    res.status(500).json({ message: 'Failed to move task', error: error.message });
  }
};

// @desc    Add a comment to a task
// @route   POST /api/tasks/:taskId/comments
const addComment = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment text is required' });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { error } = await authorizeBoardEditor(task.boardId, req.user._id);
    if (error) {
      return res.status(error.status).json({ message: error.message });
    }

    task.comments.push({
      author: req.user._id,
      text: text.trim(),
    });
    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignee', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar');

    const activity = await recordActivity(req, {
      boardId: task.boardId,
      action: 'COMMENT_ADDED',
      taskId: task._id,
      message: `${req.user.name} commented on "${task.title}"`,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(task.boardId.toString()).emit('TASK_UPDATED', { task: populatedTask });
    }

    res.status(201).json({ task: populatedTask, activity });
  } catch (error) {
    res.status(500).json({ message: 'Failed to add comment', error: error.message });
  }
};

// @desc    Delete a task
// @route   DELETE /api/tasks/:taskId
const deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const { error } = await authorizeBoardEditor(task.boardId, req.user._id);
    if (error) {
      return res.status(error.status).json({ message: error.message });
    }

    const boardId = task.boardId;
    const taskTitle = task.title;
    await task.deleteOne();

    const activity = await recordActivity(req, {
      boardId,
      action: 'TASK_DELETED',
      taskId: null,
      message: `${req.user.name} deleted "${taskTitle}"`,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(boardId.toString()).emit('TASK_DELETED', { taskId, boardId });
    }

    res.json({ message: 'Task deleted', taskId, activity });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete task', error: error.message });
  }
};

module.exports = {
  createTask,
  updateTask,
  moveTask,
  addComment,
  deleteTask,
};