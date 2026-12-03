const BenefitClaim = require('../models/BenefitClaim');
const inMemoryStore = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');
const { getActiveCycleWindow } = require('../utils/cycleUtils');

/**
 * Computes rolling claimed dollar balances per card and benefitId for the active cycle.
 * Combines BenefitClaim records and mapped Transaction credits so rolling caps are enforced.
 */
function buildClaimBalanceLookup(userCards = [], transactions = [], claims = [], referenceDate = new Date()) {
  const balancesByCard = new Map();
  const refMs = new Date(referenceDate).getTime();

  for (const uc of userCards) {
    const ucId = String(uc._id);
    const benefitMap = {};
    const benefits = uc.cardId?.benefits || [];

    for (const benefit of benefits) {
      const capPeriod = benefit.resetPeriod === 'monthly' ? 'calendar_year' : benefit.resetPeriod;
      const { cycleStart, cycleEnd } = getActiveCycleWindow(capPeriod, uc.enrolledDate, referenceDate);
      const cStartMs = cycleStart.getTime();
      const cEndMs = cycleEnd.getTime();

      const matchingClaim = claims.find(c => {
        if (String(c.userCardId) !== ucId || c.benefitId !== benefit.benefitId) return false;
        const start = c.cycleStart ? new Date(c.cycleStart).getTime() : -Infinity;
        const end = c.cycleEnd ? new Date(c.cycleEnd).getTime() : Infinity;
        return start <= refMs && end >= cStartMs;
      });

      const txSum = transactions
        .filter(t => {
          if (String(t.userCardId) !== ucId || t.mappedBenefitId !== benefit.benefitId) return false;
          const txTime = t.date ? new Date(t.date).getTime() : refMs;
          return Number.isFinite(txTime) && txTime >= cStartMs && txTime <= cEndMs;
        })
        .reduce((acc, t) => acc + Math.max(0, t.benefitCreditApplied || 0), 0);

      if (benefit.category === 'lounge_visit') {
        benefitMap[benefit.benefitId] = matchingClaim?.claimedUnits || 0;
      } else {
        benefitMap[benefit.benefitId] = Math.max(matchingClaim?.claimedValue || 0, txSum);
      }
    }

    balancesByCard.set(ucId, benefitMap);
  }

  return balancesByCard;
}

/**
 * Persists or updates a BenefitClaim record for a mapped transaction or manual redemption.
 */
async function upsertBenefitClaim({
  userId,
  userCard,
  benefit,
  addedValue = 0,
  addedUnits = 0,
  transactionId = null,
  referenceDate = new Date(),
}) {
  const { isConnected } = getDbStatus();
  const capPeriod = benefit.resetPeriod === 'monthly' ? 'calendar_year' : benefit.resetPeriod;
  const { cycleStart, cycleEnd } = getActiveCycleWindow(capPeriod, userCard.enrolledDate, referenceDate);
  const ucId = userCard._id;

  if (isConnected) {
    let claim = await BenefitClaim.findOne({
      userId,
      userCardId: ucId,
      benefitId: benefit.benefitId,
      cycleStart: { $lte: cycleEnd },
      cycleEnd: { $gte: cycleStart },
    });

    if (!claim) {
      claim = await BenefitClaim.create({
        userId,
        userCardId: ucId,
        benefitId: benefit.benefitId,
        cycleStart,
        cycleEnd,
        claimedValue: Math.min(benefit.dollarValueCap || Infinity, Math.max(0, addedValue)),
        claimedUnits: Math.min(benefit.totalUnits || Infinity, Math.max(0, addedUnits)),
        transactionIds: transactionId ? [transactionId] : [],
      });
      return claim;
    }

    const nextValue = Math.min(benefit.dollarValueCap || Infinity, (claim.claimedValue || 0) + Math.max(0, addedValue));
    const nextUnits = Math.min(benefit.totalUnits || Infinity, (claim.claimedUnits || 0) + Math.max(0, addedUnits));
    claim.claimedValue = Math.round(nextValue * 100) / 100;
    claim.claimedUnits = nextUnits;
    if (transactionId && !claim.transactionIds.some(id => String(id) === String(transactionId))) {
      claim.transactionIds.push(transactionId);
    }
    claim.lastUpdated = new Date();
    await claim.save();
    return claim;
  }

  const existing = inMemoryStore.benefitClaims.find(c => {
    if (String(c.userId) !== String(userId) || String(c.userCardId) !== String(ucId) || c.benefitId !== benefit.benefitId) {
      return false;
    }
    const start = c.cycleStart ? new Date(c.cycleStart).getTime() : -Infinity;
    const end = c.cycleEnd ? new Date(c.cycleEnd).getTime() : Infinity;
    return start <= cycleEnd.getTime() && end >= cycleStart.getTime();
  });

  const nextValue = Math.min(benefit.dollarValueCap || Infinity, (existing?.claimedValue || 0) + Math.max(0, addedValue));
  const nextUnits = Math.min(benefit.totalUnits || Infinity, (existing?.claimedUnits || 0) + Math.max(0, addedUnits));
  const existingTxIds = Array.isArray(existing?.transactionIds) ? [...existing.transactionIds] : [];
  if (transactionId && !existingTxIds.some(id => String(id) === String(transactionId))) {
    existingTxIds.push(transactionId);
  }

  return inMemoryStore.upsertClaim({
    userId,
    userCardId: ucId,
    benefitId: benefit.benefitId,
    cycleStart: existing?.cycleStart || cycleStart,
    cycleEnd: existing?.cycleEnd || cycleEnd,
    claimedValue: Math.round(nextValue * 100) / 100,
    claimedUnits: nextUnits,
    transactionIds: existingTxIds,
  });
}

module.exports = {
  buildClaimBalanceLookup,
  upsertBenefitClaim,
};
