const { randomUUID } = require('node:crypto');
const BenefitClaim = require('../models/BenefitClaim');
const inMemoryStore = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');
const { getActiveCycleWindow } = require('../utils/cycleUtils');
const { loungeAllowance, getLoungeUsage } = require('./benefitCycles');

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
        benefitMap[benefit.benefitId] = getLoungeUsage(benefit, uc, claims, new Date(referenceDate)).used;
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

async function recordMongoVisit(scope, cycleEnd, total, passValue, visit) {
  await BenefitClaim.init();
  try {
    await BenefitClaim.updateOne(scope, { $setOnInsert: { ...scope, cycleEnd, claimedUnits: 0 } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const updated = await BenefitClaim.findOneAndUpdate({
    ...scope, claimedUnits: { $lte: total - visit.units }, 'visits.requestId': { $ne: visit.requestId },
  }, { $inc: { claimedUnits: visit.units, claimedValue: visit.units * passValue }, $push: { visits: visit }, $set: { lastUpdated: visit.recordedAt } }, { new: true });
  if (updated) return updated;
  return BenefitClaim.findOne({ ...scope, 'visits.requestId': visit.requestId });
}

function recordMemoryVisit(scope, cycleEnd, total, passValue, visit) {
  const existing = inMemoryStore.findClaim(scope.userId, scope.userCardId, scope.benefitId, scope.cycleStart);
  const visits = existing?.visits || [];
  if (visits.some(row => row.requestId === visit.requestId)) return existing;
  const used = existing?.claimedUnits || 0;
  if (used + visit.units > total) return null;
  return inMemoryStore.upsertClaim({ ...scope, cycleEnd, claimedUnits: used + visit.units,
    claimedValue: (existing?.claimedValue || 0) + visit.units * passValue, visits: [...visits, visit] });
}

async function recordLoungeVisit({ userId, userCard, benefit, units, requestId = randomUUID() }) {
  const recordedAt = new Date();
  const { cycleStart, cycleEnd } = getActiveCycleWindow(benefit.resetPeriod, userCard.enrolledDate, recordedAt);
  const { total, passValue } = loungeAllowance(benefit);
  if (!Number.isSafeInteger(units) || units < 1 || units > total) return null;
  const scope = { userId, userCardId: userCard._id, benefitId: benefit.benefitId, cycleStart };
  const visit = { requestId, recordedAt, units };
  return getDbStatus().isConnected
    ? recordMongoVisit(scope, cycleEnd, total, passValue, visit)
    : recordMemoryVisit(scope, cycleEnd, total, passValue, visit);
}

module.exports = {
  recordLoungeVisit,
  buildClaimBalanceLookup,
  upsertBenefitClaim,
};
