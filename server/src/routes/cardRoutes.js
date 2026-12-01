const express = require('express');
const router = express.Router();
const {
  getCardsCatalog,
  getUserCards,
  addUserCard,
  removeUserCard,
} = require('../controllers/cardController');
const { protect } = require('../middleware/auth');

router.get('/', getCardsCatalog);
router.get('/my-cards', protect, getUserCards);
router.post('/my-cards', protect, addUserCard);
router.delete('/my-cards/:id', protect, removeUserCard);

module.exports = router;

