const UserCard = require('../models/UserCard');
const Transaction = require('../models/Transaction');
const BenefitClaim = require('../models/BenefitClaim');
const inMemoryStore = require('../models/inMemoryStore');
const analyticsEngine = require('../services/analyticsEngine');
const currencyService = require('../services/currencyService');
const { getDbStatus } = require('../config/db');

async function loadUserPortfolioData(userId) {
  const { isConnected } = getDbStatus();
  if (isConnected) {
    const [userCards, transactions, claims] = await Promise.all([
      UserCard.find({ userId, status: { $ne: 'cancelled' } }).populate('cardId'),
      Transaction.find({ userId }),
      BenefitClaim.find({ userId }),
    ]);
    return { userCards, transactions, claims };
  }
  return {
    userCards: inMemoryStore.getUserCards(userId),
    transactions: inMemoryStore.getUserTransactions(userId),
    claims: inMemoryStore.getClaimsForUser(userId),
  };
}

function parseMonthsCount(rawMonths) {
  const parsed = Number.parseInt(rawMonths, 10);
  return Number.isFinite(parsed) ? Math.min(12, Math.max(1, parsed)) : 6;
}

// @desc    Get complete underutilization analytics summary
// @route   GET /api/analytics/underutilization
// @access  Private
const getUnderutilization = async (req, res, next) => {
  try {
    const targetCurrency = (req.query.currency || req.user.preferredCurrency || 'USD').toUpperCase();
    const monthsCount = parseMonthsCount(req.query.months);

    // 1. Fetch user's cards, transactions, and claims
    const { userCards, transactions, claims } = await loadUserPortfolioData(req.user._id);

    // 2. Fetch exchange rate for target currency
    const rates = await currencyService.getSupportedRates();
    const rate = rates[targetCurrency] || 1.0;

    // 3. Run Analytics Engine
    const analytics = analyticsEngine.calculateUnderutilization(
      userCards,
      transactions,
      claims,
      targetCurrency,
      rate,
      { monthsCount }
    );

    res.status(200).json({
      success: true,
      analytics,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get monthly benefit utilization history series
// @route   GET /api/analytics/history
// @access  Private
const getMonthlyHistory = async (req, res, next) => {
  try {
    const targetCurrency = (req.query.currency || req.user.preferredCurrency || 'USD').toUpperCase();
    const monthsCount = parseMonthsCount(req.query.months);

    const { userCards, transactions, claims } = await loadUserPortfolioData(req.user._id);
    const rates = await currencyService.getSupportedRates();
    const rate = rates[targetCurrency] || 1.0;

    const monthlyUtilization = analyticsEngine.calculateMonthlyUtilization(
      userCards,
      transactions,
      claims,
      rate,
      { monthsCount }
    );

    res.status(200).json({
      success: true,
      currency: targetCurrency,
      exchangeRate: rate,
      monthsCount,
      monthlyUtilization,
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
  getMonthlyHistory,
  getLoungeStatus,
  getProtectionSummary,
};

