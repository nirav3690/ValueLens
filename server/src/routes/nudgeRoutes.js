const express = require('express');
const router = express.Router();
const { getNudges, updateNudgeStatus } = require('../controllers/nudgeController');
const { protect } = require('../middleware/auth');

router.get('/', protect, getNudges);
router.put('/:id/status', protect, updateNudgeStatus);

module.exports = router;

