const { getActiveCycleWindow } = require('../utils/cycleUtils');

const DAY_MS = 24 * 60 * 60 * 1000;

function getBenefitCycle(period, enrolledDate, now) {
  const { cycleStart, cycleEnd } = getActiveCycleWindow(period, enrolledDate, now);
  return [cycleStart.getTime(), cycleEnd.getTime() + 1];
}

function findActiveClaim(claims, userCardId, benefitId, now) {
  const time = now.getTime();
  return claims.find(claim => String(claim.userCardId) === String(userCardId) &&
    claim.benefitId === benefitId && (!claim.cycleStart || new Date(claim.cycleStart).getTime() <= time) &&
    (!claim.cycleEnd || new Date(claim.cycleEnd).getTime() >= time));
}

function loungeAllowance(benefit) {
  return { total: benefit.totalUnits ?? 4, passValue: benefit.unitValueEquivalent ?? 35 };
}

function getLoungeUsage(benefit, userCard, claims, now) {
  const { total, passValue } = loungeAllowance(benefit);
  const claim = findActiveClaim(claims, userCard._id, benefit.benefitId, now);
  const visits = claim?.visits || [];
  const recordedUnits = visits.reduce((sum, visit) => sum + (visit.units ?? 1), 0);
  const legacyUnits = !claim?.lastUpdated || new Date(claim.lastUpdated) <= now || visits.length > 0
    ? Math.max(0, (claim?.claimedUnits || 0) - recordedUnits) : 0;
  const usedUnits = visits.filter(visit => new Date(visit.recordedAt) <= now)
    .reduce((sum, visit) => sum + (visit.units ?? 1), legacyUnits);
  const used = Math.min(total, usedUnits);
  return { total, used, remaining: total - used, passValue };
}

function getCreditUsage(benefit, card, transactions, claims, now) {
  const [start] = getBenefitCycle(benefit.resetPeriod, card.enrolledDate, now);
  const total = (benefit.dollarValueCap || 0) / (benefit.resetPeriod === 'monthly' ? 12 : 1);
  const claim = findActiveClaim(claims, card._id, benefit.benefitId, now);
  const mappedCredits = transactions
    .filter(tx => tx.mappedBenefitId === benefit.benefitId &&
      new Date(tx.date).getTime() >= start && new Date(tx.date) <= now)
    .reduce((sum, tx) => sum + (tx.benefitCreditApplied || 0), 0);
  const manualOrMapped = claim && new Date(claim.cycleStart).getTime() === start ? claim.claimedValue || 0 : 0;
  const used = Math.min(total, Math.max(manualOrMapped, mappedCredits));
  return { total, used, remaining: total - used };
}

module.exports = { DAY_MS, getBenefitCycle, getCreditUsage, getLoungeUsage, loungeAllowance };
