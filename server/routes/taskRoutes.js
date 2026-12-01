const express = require('express');
const {
  createTask,
  updateTask,
  moveTask,
  addComment,
  deleteTask,
} = require('../controllers/taskController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.post('/', createTask);
router.patch('/:taskId', updateTask);
router.patch('/:taskId/move', moveTask);
router.post('/:taskId/comments', addComment);
router.delete('/:taskId', deleteTask);

module.exports = router;