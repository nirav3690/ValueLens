const UserCard = require('../models/UserCard');
const Transaction = require('../models/Transaction');
const BenefitClaim = require('../models/BenefitClaim');
const inMemoryStore = require('../models/inMemoryStore');
const analyticsEngine = require('../services/analyticsEngine');
const currencyService = require('../services/currencyService');
const { getDbStatus } = require('../config/db');

// @desc    Get complete underutilization analytics summary
// @route   GET /api/analytics/underutilization
// @access  Private
const getUnderutilization = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    const targetCurrency = req.query.currency || req.user.preferredCurrency || 'USD';

    // 1. Fetch user's cards
    let userCards;
    let transactions;
    let claims;

    if (isConnected) {
      userCards = await UserCard.find({ userId: req.user._id, status: 'active' }).populate('cardId');
      transactions = await Transaction.find({ userId: req.user._id });
      claims = await BenefitClaim.find({ userId: req.user._id });
    } else {
      userCards = inMemoryStore.getUserCards(req.user._id);
      transactions = inMemoryStore.getUserTransactions(req.user._id);
      claims = inMemoryStore.getClaimsForUser(req.user._id);
    }

    // 2. Fetch exchange rate for target currency
    const rates = await currencyService.getSupportedRates();
    const rate = rates[targetCurrency.toUpperCase()] || 1.0;

    // 3. Run Analytics Engine
    const analytics = analyticsEngine.calculateUnderutilization(
      userCards,
      transactions,
      claims,
      targetCurrency.toUpperCase(),
      rate
    );

    res.status(200).json({
      success: true,
      analytics,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get airport lounge utilization details
// @route   GET /api/analytics/lounges
// @access  Private
const getLoungeStatus = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    let userCards;

    if (isConnected) {
      userCards = await UserCard.find({ userId: req.user._id, status: { $ne: 'cancelled' } }).populate('cardId');
    } else {
      userCards = inMemoryStore.getUserCards(req.user._id);
    }

    const loungeCards = [];
    let totalEntitled = 0;
    let totalUsed = 0;

    for (const uc of userCards) {
      const loungeBenefit = uc.cardId?.benefits?.find(b => b.category === 'lounge_visit');
      if (loungeBenefit) {
        const passes = loungeBenefit.totalUnits || 4;
        totalEntitled += passes;
        loungeCards.push({
          cardName: uc.cardId.name,
          program: 'Priority Pass Select / LoungeKey',
          entitledPasses: passes,
          remainingPasses: passes, // or query claims
          passDollarValue: loungeBenefit.unitValueEquivalent || 35,
        });
      }
    }

    res.status(200).json({
      success: true,
      summary: {
        totalEntitledPasses: totalEntitled,
        usedPasses: totalUsed,
        availablePasses: totalEntitled - totalUsed,
        unclaimedDollarValue: (totalEntitled - totalUsed) * 35,
      },
      cards: loungeCards,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get active purchase protection items
// @route   GET /api/analytics/protections
// @access  Private
const getProtectionSummary = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    let protectedTransactions;
    if (isConnected) {
      protectedTransactions = await Transaction.find({
        userId: req.user._id,
        isProtectionEligible: true,
        date: { $gte: ninetyDaysAgo },
      }).populate('userCardId');
    } else {
      protectedTransactions = inMemoryStore.getUserTransactions(req.user._id).filter(
        t => t.isProtectionEligible && new Date(t.date) >= ninetyDaysAgo
      );
    }

    const totalCoveredValue = protectedTransactions.reduce((acc, t) => acc + (t.amountUSD || t.amount), 0);

    res.status(200).json({
      success: true,
      activeProtectedItemsCount: protectedTransactions.length,
      totalSafeguardedValueUSD: Math.round(totalCoveredValue * 100) / 100,
      coveragePeriodDays: 90,
      items: protectedTransactions,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getUnderutilization,
  getLoungeStatus,
  getProtectionSummary,
};

