const express = require('express');
const { recordLoungeVisit } = require('../services/claimService');
const UserCard = require('../models/UserCard');
const store = require('../models/inMemoryStore');
const { protect } = require('../middleware/auth');
const currencyService = require('../services/currencyService');
const { getDbStatus } = require('../config/db');
const { loadUserPortfolioData } = require('../controllers/analyticsController');
const { DAY_MS, getBenefitCycle, getCreditUsage, getLoungeUsage, loungeAllowance } = require('../services/benefitCycles');

const router = express.Router();
router.use(protect);

router.get('/', async (req, res, next) => {
  try {
    const { userCards, transactions, claims } = await loadUserPortfolioData(req.user._id);
    const currency = req.user.preferredCurrency || 'USD';
    const rates = await currencyService.getSupportedRates();
    const convert = value => Math.round(value * (rates[currency] || 1) * 100) / 100;
    const now = new Date();
    const data = userCards.map(card => {
      const items = transactions.filter(tx => String(tx.userCardId) === String(card._id));
      const benefits = (card.cardId?.benefits || []).map(benefit => {
        const [, end] = getBenefitCycle(benefit.resetPeriod, card.enrolledDate, now);
        const details = {
          id: benefit.benefitId, title: benefit.title, category: benefit.category, description: benefit.description,
          instructions: benefit.instructions, resetPeriod: benefit.resetPeriod, resetsAt: new Date(end),
        };
        if (benefit.category === 'lounge_visit') {
          const { total, used, remaining } = getLoungeUsage(benefit, card, claims, now);
          return { ...details, units: 'passes', total, used, remaining };
        }
        if (benefit.category === 'protection_coverage') {
          const protectedItems = items.filter(tx => tx.isProtectionEligible && new Date(tx.date) <= now &&
            now.getTime() - new Date(tx.date).getTime() < 90 * DAY_MS);
          const limit = benefit.dollarValueCap || 0;
          const covered = protectedItems.reduce((sum, item) => sum + (item.amountUSD || 0), 0);
          return { ...details, units: 'coverage', resetsAt: null, total: convert(limit),
            used: convert(Math.min(limit, covered)), items: protectedItems.length };
        }
        const { total, used, remaining } = getCreditUsage(benefit, card, items, claims, now);
        return { ...details, units: 'currency', total: convert(total), used: convert(used), remaining: convert(remaining) };
      });
      return { id: card._id, name: card.customNickname || card.cardId?.name || 'Enrolled card', lastFour: card.lastFour, benefits };
    });
    res.json({ success: true, currency, data });
  } catch (error) {
    next(error);
  }
});

router.post('/:cardId/:benefitId/visits', async (req, res, next) => {
  try {
    const { cardId, benefitId } = req.params;
    const { requestId } = req.body;
    if (typeof requestId !== 'string' || !/^[\w-]{1,100}$/.test(requestId)) {
      return res.status(400).json({ success: false, message: 'A visit request ID is required.' });
    }
    const userId = req.user._id;
    const connected = getDbStatus().isConnected;
    const card = connected
      ? await UserCard.findOne({ _id: cardId, userId, status: { $ne: 'cancelled' } }).populate('cardId')
      : store.getUserCards(userId).find(row => row._id === cardId);
    const benefit = card?.cardId?.benefits?.find(row => row.benefitId === benefitId && row.category === 'lounge_visit');
    if (!benefit) return res.status(404).json({ success: false, message: 'Lounge benefit not found.' });
    const { total } = loungeAllowance(benefit);
    const claim = await recordLoungeVisit({ userId, userCard: card, benefit, units: 1, requestId });
    if (!claim) return res.status(409).json({ success: false, message: 'No lounge visits remain this cycle.' });
    res.json({ success: true, used: claim.claimedUnits, remaining: Math.max(0, total - claim.claimedUnits) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
