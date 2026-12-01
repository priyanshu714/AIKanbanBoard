const express = require('express');
const {
  breakdownTask,
  summarizeBoardActivity,
} = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);
router.post('/breakdown', breakdownTask);
router.post('/summary', summarizeBoardActivity);

module.exports = router;