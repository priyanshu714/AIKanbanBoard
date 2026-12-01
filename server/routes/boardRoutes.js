const express = require('express');
const {
  getBoards,
  createBoard,
  getBoardById,
  inviteMember,
  updateMemberRole,
} = require('../controllers/boardController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.route('/').get(getBoards).post(createBoard);
router.route('/:boardId').get(getBoardById);
router.post('/:boardId/invite', inviteMember);
router.patch('/:boardId/members/:memberId', updateMemberRole);

module.exports = router;