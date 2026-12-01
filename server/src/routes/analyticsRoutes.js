const express = require('express');
const router = express.Router();
const {
  getUnderutilization,
  getLoungeStatus,
  getProtectionSummary,
} = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');

router.get('/underutilization', protect, getUnderutilization);
router.get('/lounges', protect, getLoungeStatus);
router.get('/protections', protect, getProtectionSummary);

module.exports = router;

