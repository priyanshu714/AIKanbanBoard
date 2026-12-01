const Board = require('../models/Board');
const Activity = require('../models/Activity');
const { getMemberRole } = require('./boardController');

// @desc    Get activity audit logs for a board
// @route   GET /api/activities/:boardId
const getBoardActivities = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { action, taskId, limit = 50 } = req.query;

    const board = await Board.findById(boardId);
    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const role = getMemberRole(board, req.user._id);
    if (!role) {
      return res.status(403).json({ message: 'You do not have access to this board' });
    }

    const filter = { boardId };
    if (action) filter.action = action;
    if (taskId) filter.taskId = taskId;

    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);

    const activities = await Activity.find(filter)
      .populate('actor', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(parsedLimit);

    res.json({ activities });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch activity logs', error: error.message });
  }
};

module.exports = { getBoardActivities };