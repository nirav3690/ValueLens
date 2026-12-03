const express = require('express');
const router = express.Router();
const {
  addTransaction,
  getUserTransactions,
  batchImportTransactions,
  seedDemoPortfolio,
} = require('../controllers/transactionController');
const { protect } = require('../middleware/auth');

router.post('/', protect, addTransaction);
router.get('/', protect, getUserTransactions);
router.post('/batch', protect, batchImportTransactions);
router.post('/demo-seed', protect, seedDemoPortfolio);

module.exports = router;

