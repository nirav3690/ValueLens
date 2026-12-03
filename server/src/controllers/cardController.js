const Card = require('../models/Card');
const UserCard = require('../models/UserCard');
const inMemoryStore = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');

// @desc    Get master catalog of credit cards
// @route   GET /api/cards
// @access  Public
const getCardsCatalog = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    let cards;

    if (isConnected) {
      cards = await Card.find({ archived: { $ne: true } });
    } else {
      cards = inMemoryStore.getAllCards().filter(card => !card.archived);
    }

    res.status(200).json({
      success: true,
      count: cards.length,
      data: cards,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get cards enrolled by the authenticated user
// @route   GET /api/cards/my-cards
// @access  Private
const getUserCards = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    let userCards;

    if (isConnected) {
      userCards = await UserCard.find({ userId: req.user._id, status: { $ne: 'cancelled' } }).populate('cardId');
    } else {
      userCards = inMemoryStore.getUserCards(req.user._id);
    }

    res.status(200).json({
      success: true,
      count: userCards.length,
      data: userCards,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Add a card to user's wallet / portfolio
// @route   POST /api/cards/my-cards
// @access  Private
const addUserCard = async (req, res, next) => {
  try {
    const { cardId, lastFour, customNickname } = req.body;
    const { isConnected } = getDbStatus();

    if (!cardId) {
      return res.status(400).json({ success: false, message: 'Please provide a valid cardId' });
    }

    let enrolledCard;
    if (isConnected) {
      if (!(await Card.exists({ _id: cardId, archived: { $ne: true } }))) {
        return res.status(404).json({ success: false, message: 'Catalog card not found.' });
      }
      enrolledCard = await UserCard.create({
        userId: req.user._id,
        cardId,
        lastFour: lastFour || '1234',
        customNickname: customNickname || '',
      });
      enrolledCard = await enrolledCard.populate('cardId');
    } else {
      const card = inMemoryStore.findCardById(cardId);
      if (!card || card.archived) {
        return res.status(404).json({ success: false, message: 'Catalog card not found.' });
      }
      enrolledCard = inMemoryStore.addUserCard({
        userId: req.user._id,
        cardId,
        lastFour: lastFour || '1234',
        customNickname: customNickname || '',
      });
      enrolledCard = { ...enrolledCard, cardId: card };
    }

    res.status(201).json({
      success: true,
      message: 'Card successfully enrolled in ValueLens portfolio',
      data: enrolledCard,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Remove an enrolled card
// @route   DELETE /api/cards/my-cards/:id
// @access  Private
const removeUserCard = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isConnected } = getDbStatus();

    if (isConnected) {
      await UserCard.updateOne({ _id: id, userId: req.user._id }, { status: 'cancelled' });
    } else {
      const idx = inMemoryStore.userCards.findIndex(
        uc => uc._id.toString() === id.toString() && uc.userId.toString() === req.user._id.toString()
      );
      if (idx !== -1) inMemoryStore.userCards[idx].status = 'cancelled';
    }

    res.status(200).json({
      success: true,
      message: 'Card removed from portfolio',
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCardsCatalog,
  getUserCards,
  addUserCard,
  removeUserCard,
};

