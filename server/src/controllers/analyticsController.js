const UserCard = require('../models/UserCard');
const Transaction = require('../models/Transaction');
const BenefitClaim = require('../models/BenefitClaim');
const Nudge = require('../models/Nudge');
const inMemoryStore = require('../models/inMemoryStore');
const analyticsEngine = require('../services/analyticsEngine');
const currencyService = require('../services/currencyService');
const claimService = require('../services/claimService');
const { getDbStatus } = require('../config/db');
const { NINETY_DAYS_MS } = require('../utils/cycleUtils');

async function loadUserPortfolioData(userId, includeNudges = false) {
  const { isConnected } = getDbStatus();
  if (isConnected) {
    const queries = [
      UserCard.find({ userId, status: { $ne: 'cancelled' } }).populate('cardId'),
      Transaction.find({ userId }),
      BenefitClaim.find({ userId }),
    ];
    if (includeNudges) queries.push(Nudge.find({ userId }));
    const [userCards, transactions, claims, nudges = []] = await Promise.all(queries);
    return { userCards, transactions, claims, nudges };
  }
  return {
    userCards: inMemoryStore.getUserCards(userId),
    transactions: inMemoryStore.getUserTransactions(userId),
    claims: inMemoryStore.getClaimsForUser(userId),
    nudges: includeNudges ? inMemoryStore.getNudgesForUser(userId) : [],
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

    const { userCards, transactions, claims } = await loadUserPortfolioData(req.user._id);
    const rates = await currencyService.getSupportedRates();
    const rate = rates[targetCurrency] || 1.0;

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

// @desc    Get issuer-focused ROI, cross-card optimization, and nudge uplift insights
// @route   GET /api/analytics/issuer-insights
// @access  Private
const getIssuerInsights = async (req, res, next) => {
  try {
    const targetCurrency = (req.query.currency || req.user.preferredCurrency || 'USD').toUpperCase();
    const monthsCount = parseMonthsCount(req.query.months);

    const { userCards, transactions, claims, nudges } = await loadUserPortfolioData(req.user._id, true);
    const rates = await currencyService.getSupportedRates();
    const rate = rates[targetCurrency] || 1.0;

    const insights = analyticsEngine.calculateIssuerInsights(
      userCards,
      transactions,
      claims,
      nudges,
      targetCurrency,
      rate,
      { monthsCount }
    );

    res.status(200).json({
      success: true,
      insights,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get airport lounge utilization details (backed by BenefitClaim)
// @route   GET /api/analytics/lounges
// @access  Private
const getLoungeStatus = async (req, res, next) => {
  try {
    const { userCards, claims } = await loadUserPortfolioData(req.user._id);

    const loungeCards = [];
    let totalEntitled = 0;
    let totalUsed = 0;
    let unclaimedDollarValue = 0;

    for (const uc of userCards) {
      const loungeBenefit = uc.cardId?.benefits?.find(b => b.category === 'lounge_visit');
      if (!loungeBenefit) continue;

      const passes = loungeBenefit.totalUnits || 4;
      const passValue = loungeBenefit.unitValueEquivalent || 35;
      const claim = claims.find(
        c => String(c.userCardId) === String(uc._id) && c.benefitId === loungeBenefit.benefitId
      );
      const used = Math.min(passes, claim ? (claim.claimedUnits || 0) : 0);
      const remaining = Math.max(0, passes - used);

      totalEntitled += passes;
      totalUsed += used;
      unclaimedDollarValue += remaining * passValue;

      loungeCards.push({
        userCardId: uc._id,
        benefitId: loungeBenefit.benefitId,
        cardName: uc.cardId.name,
        lastFour: uc.lastFour,
        program: loungeBenefit.title,
        entitledPasses: passes,
        usedPasses: used,
        remainingPasses: remaining,
        passDollarValue: passValue,
      });
    }

    res.status(200).json({
      success: true,
      summary: {
        totalEntitledPasses: totalEntitled,
        usedPasses: totalUsed,
        availablePasses: totalEntitled - totalUsed,
        unclaimedDollarValue,
      },
      cards: loungeCards,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Log one or more airport lounge visits against an enrolled card
// @route   POST /api/analytics/lounges/use
// @access  Private
const useLoungePass = async (req, res, next) => {
  try {
    const { userCardId, benefitId, visits = 1 } = req.body;
    const visitCount = Number.parseInt(visits, 10);

    if (!userCardId || !Number.isFinite(visitCount) || visitCount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide userCardId and a positive integer number of visits.',
      });
    }

    const { userCards, claims } = await loadUserPortfolioData(req.user._id);
    const userCard = userCards.find(uc => String(uc._id) === String(userCardId));
    if (!userCard?.cardId?.benefits) {
      return res.status(404).json({ success: false, message: 'Enrolled card not found.' });
    }

    const loungeBenefit = benefitId
      ? userCard.cardId.benefits.find(b => b.benefitId === benefitId && b.category === 'lounge_visit')
      : userCard.cardId.benefits.find(b => b.category === 'lounge_visit');

    if (!loungeBenefit) {
      return res.status(404).json({ success: false, message: 'No lounge benefit found on this card.' });
    }

    const existingClaim = claims.find(
      c => String(c.userCardId) === String(userCard._id) && c.benefitId === loungeBenefit.benefitId
    );
    const totalPasses = loungeBenefit.totalUnits || 4;
    const usedSoFar = existingClaim ? (existingClaim.claimedUnits || 0) : 0;
    const remaining = Math.max(0, totalPasses - usedSoFar);

    if (visitCount > remaining) {
      return res.status(400).json({
        success: false,
        message: `Only ${remaining} lounge pass(es) remaining on ${userCard.cardId.name}.`,
      });
    }

    const passValue = loungeBenefit.unitValueEquivalent || 35;
    const claim = await claimService.upsertBenefitClaim({
      userId: req.user._id,
      userCard,
      benefit: loungeBenefit,
      addedValue: visitCount * passValue,
      addedUnits: visitCount,
    });

    res.status(200).json({
      success: true,
      message: `Logged ${visitCount} lounge visit(s) on ${userCard.cardId.name}.`,
      claim,
      remainingPasses: remaining - visitCount,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get active purchase protection items with countdown days remaining
// @route   GET /api/analytics/protections
// @access  Private
const getProtectionSummary = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    const nowMs = Date.now();
    const ninetyDaysAgo = new Date(nowMs - NINETY_DAYS_MS);
    const dayMs = 24 * 60 * 60 * 1000;

    let protectedTransactions;
    if (isConnected) {
      protectedTransactions = await Transaction.find({
        userId: req.user._id,
        isProtectionEligible: true,
        date: { $gte: ninetyDaysAgo },
      }).populate({ path: 'userCardId', populate: { path: 'cardId' } });
    } else {
      protectedTransactions = inMemoryStore.getUserTransactions(req.user._id).filter(
        t => t.isProtectionEligible && new Date(t.date) >= ninetyDaysAgo
      );
    }

    const items = protectedTransactions.map(raw => {
      const item = typeof raw.toObject === 'function' ? raw.toObject() : { ...raw };
      const txMs = new Date(item.date).getTime();
      const expiryMs = item.protectionExpiryDate
        ? Math.min(txMs + NINETY_DAYS_MS, new Date(item.protectionExpiryDate).getTime())
        : txMs + NINETY_DAYS_MS;
      const daysRemaining = Math.max(0, Math.ceil((expiryMs - nowMs) / dayMs));
      return {
        ...item,
        daysRemaining,
        effectiveExpiryDate: new Date(expiryMs),
      };
    });

    const totalCoveredValue = items.reduce((acc, t) => acc + (t.amountUSD || t.amount), 0);

    res.status(200).json({
      success: true,
      activeProtectedItemsCount: items.length,
      totalSafeguardedValueUSD: Math.round(totalCoveredValue * 100) / 100,
      coveragePeriodDays: 90,
      items,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    List BenefitClaim records for user
// @route   GET /api/analytics/claims
// @access  Private
const getClaims = async (req, res, next) => {
  try {
    const { claims } = await loadUserPortfolioData(req.user._id);
    res.status(200).json({
      success: true,
      count: claims.length,
      data: claims,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Manually log a benefit redemption into BenefitClaim
// @route   POST /api/analytics/claims
// @access  Private
const recordBenefitClaim = async (req, res, next) => {
  try {
    const { userCardId, benefitId, amountUSD = 0, units = 0 } = req.body;
    const numericAmount = Number(amountUSD);
    const numericUnits = Number(units);

    if (!userCardId || !benefitId || !Number.isFinite(numericAmount) || numericAmount < 0 || !Number.isFinite(numericUnits) || numericUnits < 0) {
      return res.status(400).json({
        success: false,
        message: 'Provide userCardId, benefitId, and non-negative amountUSD/units.',
      });
    }

    const { userCards } = await loadUserPortfolioData(req.user._id);
    const userCard = userCards.find(uc => String(uc._id) === String(userCardId));
    const benefit = userCard?.cardId?.benefits?.find(b => b.benefitId === benefitId);

    if (!userCard || !benefit) {
      return res.status(404).json({ success: false, message: 'Card or benefit not found in portfolio.' });
    }

    const claim = await claimService.upsertBenefitClaim({
      userId: req.user._id,
      userCard,
      benefit,
      addedValue: numericAmount,
      addedUnits: numericUnits,
    });

    res.status(200).json({
      success: true,
      message: `Benefit claim updated for ${benefit.title}.`,
      data: claim,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getUnderutilization,
  getMonthlyHistory,
  getIssuerInsights,
  getLoungeStatus,
  useLoungePass,
  getProtectionSummary,
  getClaims,
  recordBenefitClaim,
};
