const express = require('express');
const router = express.Router();
const {
  getUnderutilization,
  getMonthlyHistory,
  getIssuerInsights,
  getLoungeStatus,
  useLoungePass,
  getProtectionSummary,
  getClaims,
  recordBenefitClaim,
} = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');

router.get('/underutilization', protect, getUnderutilization);
router.get('/history', protect, getMonthlyHistory);
router.get('/issuer-insights', protect, getIssuerInsights);
router.get('/lounges', protect, getLoungeStatus);
router.post('/lounges/use', protect, useLoungePass);
router.get('/protections', protect, getProtectionSummary);
router.get('/claims', protect, getClaims);
router.post('/claims', protect, recordBenefitClaim);

module.exports = router;
