const express = require('express');
const { getBoardActivities } = require('../controllers/activityController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/:boardId', getBoardActivities);

module.exports = router;