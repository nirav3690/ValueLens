const express = require('express');
const { randomUUID } = require('node:crypto');
const { protect } = require('../middleware/auth');
const { getDbStatus } = require('../config/db');
const { getCreditUsage } = require('../services/benefitCycles');
const { pointsPerDollar } = require('../data/rewardOffers');
const { listOffers } = require('../services/rewardCatalog');
const { loadUserPortfolioData } = require('../controllers/analyticsController');
const currencyService = require('../services/currencyService');
const RewardWallet = require('../models/RewardWallet');
const store = require('../models/inMemoryStore');

const router = express.Router();
router.use(protect);
const blankWallet = { spentPoints: 0, receipts: [] };

async function getDemoPoints(user) {
  const { userCards, transactions, claims } = await loadUserPortfolioData(user._id);
  const now = new Date();
  const sources = userCards.map(card => {
    const items = transactions.filter(tx => String(tx.userCardId) === String(card._id));
    const unused = (card.cardId?.benefits || [])
      .filter(benefit => benefit.category !== 'lounge_visit' && benefit.category !== 'protection_coverage')
      .reduce((sum, benefit) => sum + getCreditUsage(benefit, card, items, claims, now).remaining, 0);
    return { id: card._id, name: card.customNickname || card.cardId?.name || 'Enrolled card',
      points: Math.round(unused * pointsPerDollar) };
  }).filter(source => source.points > 0);
  return { sources, pointsFromCredits: sources.reduce((sum, source) => sum + source.points, 0) };
}

async function getWallet(userId, connected) {
  const existing = connected ? await RewardWallet.findOne({ userId }).lean() : store.rewardWallets.get(String(userId));
  return existing || blankWallet;
}

function publicReceipt({ id, title, points, currency, value, claimedAt, status = 'claimed' }) {
  return { id, title, points, currency, value, claimedAt, status };
}

function summarizeWallet(funding, wallet) {
  return {
    pointsPerDollar,
    pointsFromCredits: funding.pointsFromCredits,
    pointsUsed: wallet.spentPoints,
    pointsBalance: Math.max(0, funding.pointsFromCredits - wallet.spentPoints),
    sources: funding.sources,
    history: wallet.receipts.slice(-20).reverse().map(publicReceipt),
  };
}

async function getDisplayCurrency(user) {
  const currency = user.preferredCurrency || 'USD';
  const rates = currency === 'USD' ? { USD: 1 } : await currencyService.getSupportedRates();
  return rates[currency] > 0 ? { currency, rate: rates[currency] } : { currency: 'USD', rate: 1 };
}

router.get('/', async (req, res, next) => {
  try {
    const [funding, wallet, { currency, rate }, offers] = await Promise.all([
      getDemoPoints(req.user),
      getWallet(req.user._id, getDbStatus().isConnected),
      getDisplayCurrency(req.user),
      listOffers(),
    ]);
    res.json({
      success: true, currency, ...summarizeWallet(funding, wallet),
      offers: offers.map(({ valueUSD, ...offer }) => ({ ...offer, value: Math.round(valueUSD * rate * 100) / 100 })),
    });
  } catch (error) {
    next(error);
  }
});

async function saveMongoClaim(userId, pointsFromCredits, receipt) {
  await RewardWallet.init();
  try {
    await RewardWallet.updateOne({ userId }, { $setOnInsert: { userId, ...blankWallet } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  return RewardWallet.findOneAndUpdate({
    userId, spentPoints: { $lte: pointsFromCredits - receipt.points }, 'receipts.requestId': { $ne: receipt.requestId },
  }, { $inc: { spentPoints: receipt.points }, $push: { receipts: receipt } }, { new: true }).lean();
}

function saveMemoryClaim(userId, pointsFromCredits, receipt) {
  const key = String(userId);
  const wallet = store.rewardWallets.get(key) || blankWallet;
  if (wallet.spentPoints + receipt.points > pointsFromCredits || wallet.receipts.some(row => row.requestId === receipt.requestId)) return null;
  const updated = { spentPoints: wallet.spentPoints + receipt.points, receipts: [...wallet.receipts, receipt] };
  store.rewardWallets.set(key, updated);
  return updated;
}

router.post('/claims', async (req, res, next) => {
  try {
    const { offerId, requestId } = req.body;
    const offers = await listOffers(true);
    const offer = offers.find(row => row.id === offerId);
    if (!offer || typeof requestId !== 'string' || !/^[\w-]{1,100}$/.test(requestId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid demo offer and provide a claim request ID.' });
    }

    const userId = req.user._id;
    const connected = getDbStatus().isConnected;
    const [funding, existing] = await Promise.all([getDemoPoints(req.user), getWallet(userId, connected)]);
    const previous = existing.receipts.find(row => row.requestId === requestId);
    if (previous?.status === 'reversed') return res.status(409).json({ success: false, message: 'This claim was reversed. Choose an available offer to make a new claim.' });
    if (offer.archived && !previous) return res.status(409).json({ success: false, message: 'This offer is no longer available.' });
    let wallet = existing;
    if (!existing.receipts.some(row => row.requestId === requestId) &&
      existing.spentPoints + offer.points <= funding.pointsFromCredits) {
      const { currency, rate } = await getDisplayCurrency(req.user);
      const receipt = {
        id: randomUUID(), requestId, offerId, title: offer.title, points: offer.points, currency,
        value: Math.round(offer.valueUSD * rate * 100) / 100, claimedAt: new Date(),
      };
      const saved = connected ? await saveMongoClaim(userId, funding.pointsFromCredits, receipt) :
        saveMemoryClaim(userId, funding.pointsFromCredits, receipt);
      wallet = saved || await getWallet(userId, connected);
    }
    const receipt = wallet.receipts.find(row => row.requestId === requestId);
    if (!receipt) return res.status(409).json({ success: false, message: 'You do not have enough demo points for this offer.' });
    if (receipt.offerId !== offerId) return res.status(409).json({ success: false, message: 'This claim request was already used for another offer.' });
    res.json({ success: true, receipt: publicReceipt(receipt), ...summarizeWallet(funding, wallet) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
