const Board = require('../models/Board');
const Task = require('../models/Task');
const User = require('../models/User');
const Activity = require('../models/Activity');

// Helper to extract a clean string ID whether a field is populated or an ObjectId
const toIdString = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
};

// Helper to check if req.user is a member/owner and return their role
const getMemberRole = (board, userId) => {
  const uid = toIdString(userId);
  if (!uid) return null;

  if (toIdString(board.owner) === uid) {
    return 'admin';
  }

  const member = (board.members || []).find(
    (m) => toIdString(m.user) === uid
  );
  return member ? member.role : null;
};

// @desc    Get all boards for current user (owned or invited member)
// @route   GET /api/boards
const getBoards = async (req, res) => {
  try {
    const boards = await Board.find({
      $or: [{ owner: req.user._id }, { 'members.user': req.user._id }],
    })
      .populate('members.user', 'name email avatar')
      .sort({ updatedAt: -1 });

    res.json({ boards });
  } catch (error) {
    res
      .status(500)
      .json({ message: 'Failed to fetch boards', error: error.message });
  }
};

// @desc    Create a new board
// @route   POST /api/boards
const createBoard = async (req, res) => {
  try {
    const { title, columns } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Board title is required' });
    }

    const boardData = {
      title: title.trim(),
      owner: req.user._id,
      members: [{ user: req.user._id, role: 'admin' }],
    };

    if (Array.isArray(columns) && columns.length > 0) {
      boardData.columns = columns;
    }

    const board = await Board.create(boardData);
    const populatedBoard = await Board.findById(board._id).populate(
      'members.user',
      'name email avatar'
    );

    res.status(201).json({ board: populatedBoard });
  } catch (error) {
    res
      .status(500)
      .json({ message: 'Failed to create board', error: error.message });
  }
};

// @desc    Get single board details + ordered tasks
// @route   GET /api/boards/:boardId
const getBoardById = async (req, res) => {
  try {
    const { boardId } = req.params;

    const board = await Board.findById(boardId).populate(
      'members.user',
      'name email avatar'
    );

    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const role = getMemberRole(board, req.user._id);
    if (!role) {
      return res
        .status(403)
        .json({ message: 'You do not have access to this board' });
    }

    const tasks = await Task.find({ boardId })
      .populate('assignee', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('comments.author', 'name email avatar')
      .sort({ position: 1, createdAt: 1 });

    res.json({
      board,
      tasks,
      currentUserRole: role,
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: 'Failed to load board', error: error.message });
  }
};

// @desc    Invite a user to board by email
// @route   POST /api/boards/:boardId/invite
const inviteMember = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { email, role = 'member' } = req.body;

    if (!['admin', 'member', 'viewer'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role specified' });
    }

    const board = await Board.findById(boardId);
    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const callerRole = getMemberRole(board, req.user._id);
    if (callerRole !== 'admin') {
      return res
        .status(403)
        .json({ message: 'Only admins can invite members' });
    }

    const normalizedEmail = email?.trim().toLowerCase();
    const targetUser = await User.findOne({ email: normalizedEmail });
    if (!targetUser) {
      return res
        .status(404)
        .json({ message: 'No user found with that email' });
    }

    const alreadyMember =
      toIdString(board.owner) === toIdString(targetUser._id) ||
      board.members.some(
        (m) => toIdString(m.user) === toIdString(targetUser._id)
      );

    if (alreadyMember) {
      return res
        .status(400)
        .json({ message: 'User is already a member of this board' });
    }

    board.members.push({ user: targetUser._id, role });
    await board.save();

    const activity = await Activity.create({
      boardId: board._id,
      actor: req.user._id,
      action: 'MEMBER_INVITED',
      message: `${req.user.name} invited ${targetUser.name} as ${role}`,
      meta: { targetUserId: targetUser._id, role },
    });
    await activity.populate('actor', 'name email avatar');

    const updatedBoard = await Board.findById(board._id).populate(
      'members.user',
      'name email avatar'
    );

    const io = req.app.get('io');
    if (io) {
      io.to(boardId.toString()).emit('MEMBER_UPDATED', { board: updatedBoard });
      io.to(boardId.toString()).emit('ACTIVITY_CREATED', { activity });
    }

    res.status(200).json({ board: updatedBoard, activity });
  } catch (error) {
    res
      .status(500)
      .json({ message: 'Failed to invite member', error: error.message });
  }
};

// @desc    Update a member's role
// @route   PATCH /api/boards/:boardId/members/:memberId
const updateMemberRole = async (req, res) => {
  try {
    const { boardId, memberId } = req.params;
    const { role } = req.body;

    if (!['admin', 'member', 'viewer'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role specified' });
    }

    const board = await Board.findById(boardId);
    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    const callerRole = getMemberRole(board, req.user._id);
    if (callerRole !== 'admin') {
      return res
        .status(403)
        .json({ message: 'Only admins can update member roles' });
    }

    if (toIdString(board.owner) === toIdString(memberId)) {
      return res
        .status(400)
        .json({ message: 'Board owner role cannot be changed' });
    }

    const memberEntry = board.members.find(
      (m) => toIdString(m.user) === toIdString(memberId)
    );
    if (!memberEntry) {
      return res
        .status(404)
        .json({ message: 'Member not found on this board' });
    }

    memberEntry.role = role;
    await board.save();

    const targetUser = await User.findById(memberId).select('name');
    const activity = await Activity.create({
      boardId: board._id,
      actor: req.user._id,
      action: 'ROLE_UPDATED',
      message: `${req.user.name} changed ${
        targetUser ? targetUser.name : 'a member'
      }'s role to ${role}`,
      meta: { targetUserId: memberId, role },
    });
    await activity.populate('actor', 'name email avatar');

    const updatedBoard = await Board.findById(board._id).populate(
      'members.user',
      'name email avatar'
    );

    const io = req.app.get('io');
    if (io) {
      io.to(boardId.toString()).emit('MEMBER_UPDATED', { board: updatedBoard });
      io.to(boardId.toString()).emit('ACTIVITY_CREATED', { activity });
    }

    res.json({ board: updatedBoard, activity });
  } catch (error) {
    res
      .status(500)
      .json({ message: 'Failed to update role', error: error.message });
  }
};

module.exports = {
  getBoards,
  createBoard,
  getBoardById,
  inviteMember,
  updateMemberRole,
  getMemberRole,
  toIdString,
};