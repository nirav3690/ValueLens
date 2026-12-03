/**
 * Unit Test Suite for Nirav's Analytics & Mapping Engines
 */

const assert = require('assert');
const mappingEngine = require('../src/services/mappingEngine');
const analyticsEngine = require('../src/services/analyticsEngine');
const nudgeEngine = require('../src/services/nudgeEngine');
const { SEED_CARDS } = require('../src/data/seedData');

console.log('🧪 Starting Analytics & Mapping Unit Tests...\n');

// 1. Test Entitlement Mapping Engine
console.log('--- 1. Testing Transaction Mapping Algorithm ---');
const csrCard = SEED_CARDS.find(c => c.name === 'Chase Sapphire Reserve');
assert(csrCard, 'Chase Sapphire Reserve card should exist in seed data');

// A. Test Dining Transaction Mapping
const diningTx = {
  merchant: 'DoorDash Food Delivery',
  mcc: '5812',
  category: 'dining',
  amount: 45.0,
  amountUSD: 45.0,
};
const diningResult = mappingEngine.evaluateTransaction(diningTx, csrCard.benefits, {});
console.log('✓ Dining Evaluation:', {
  matched: diningResult.matchedBenefit?.benefitTitle,
  creditApplied: diningResult.benefitCreditApplied,
  confidence: diningResult.matchedBenefit?.confidenceScore,
});
assert.strictEqual(diningResult.matchedBenefit?.benefitId, 'csr_dining_credit');
assert.strictEqual(diningResult.benefitCreditApplied, 45.0);

// B. Test Flight / Travel Mapping
const travelTx = {
  merchant: 'Delta Air Lines DL420',
  mcc: '4511',
  category: 'travel',
  amount: 250.0,
  amountUSD: 250.0,
};
const travelResult = mappingEngine.evaluateTransaction(travelTx, csrCard.benefits, {});
console.log('✓ Travel Evaluation:', {
  matched: travelResult.matchedBenefit?.benefitTitle,
  creditApplied: travelResult.benefitCreditApplied,
});
assert.strictEqual(travelResult.matchedBenefit?.benefitId, 'csr_travel_credit');
assert.strictEqual(travelResult.benefitCreditApplied, 250.0);

// C. Test Purchase Protection Qualification
const electronicsTx = {
  merchant: 'Apple Store Fifth Ave',
  mcc: '5732',
  category: 'electronics',
  amount: 899.0,
  amountUSD: 899.0,
};
const protectionResult = mappingEngine.evaluateTransaction(electronicsTx, csrCard.benefits, {});
console.log('✓ Purchase Protection Evaluation:', {
  isProtectionEligible: protectionResult.isProtectionEligible,
  coveredAmount: protectionResult.protectionDetails?.coveredAmount,
});
assert.strictEqual(protectionResult.isProtectionEligible, true);
assert.strictEqual(protectionResult.protectionDetails?.coveredAmount, 899.0);

// D. Test Refund / Negative Amount Guard
const refundTx = {
  merchant: 'DoorDash Refund',
  mcc: '5812',
  category: 'dining',
  amount: -45.0,
  amountUSD: -45.0,
};
const refundResult = mappingEngine.evaluateTransaction(refundTx, csrCard.benefits, {});
assert.strictEqual(refundResult.matchedBenefit, null);
assert.strictEqual(refundResult.benefitCreditApplied, 0);
assert.strictEqual(refundResult.isProtectionEligible, false);
console.log('✓ Refund Guard Evaluation: negative transaction produced 0 benefit credit and no protection.');

// 2. Test Underutilization Dollar Calculation Engine
console.log('\n--- 2. Testing Underutilization Dollar Calculation Engine ---');
const mockUserCards = [{
  _id: 'mock_uc_1',
  cardId: csrCard,
  lastFour: '4242',
}];
const mockTransactions = [
  { ...diningTx, userCardId: 'mock_uc_1', mappedBenefitId: 'csr_dining_credit', benefitCreditApplied: 45.0 },
  { ...travelTx, userCardId: 'mock_uc_1', mappedBenefitId: 'csr_travel_credit', benefitCreditApplied: 250.0 },
  { ...electronicsTx, userCardId: 'mock_uc_1', isProtectionEligible: true, date: new Date() },
];

const analytics = analyticsEngine.calculateUnderutilization(mockUserCards, mockTransactions, [], 'USD', 1.0);
console.log('✓ Analytics Summary:', {
  totalEntitled: analytics.summary.totalEntitledValue,
  totalClaimed: analytics.summary.totalClaimedValue,
  totalUnclaimed: analytics.summary.totalUnclaimedValue,
  overallUtilization: `${analytics.summary.overallUtilizationPercentage}%`,
  topUnclaimedBenefit: analytics.topUnclaimedBenefits[0]?.title,
});

assert(analytics.summary.totalEntitledValue > 0, 'Total entitled should be greater than zero');
assert(analytics.summary.totalClaimedValue > 0, 'Total claimed should reflect mapped credits');
assert(analytics.summary.totalUnclaimedValue > 0, 'Total unclaimed should reflect unused benefits');
assert(Array.isArray(analytics.monthlyUtilization) && analytics.monthlyUtilization.length >= 1, 'Monthly utilization history should be populated');

// 2b. Test Historical Monthly Utilization Trajectory (including 90-day protection roll-off)
const refDate = new Date('2026-12-15T12:00:00.000Z');
const historicalCards = [{
  _id: 'mock_uc_hist',
  cardId: csrCard,
  enrolledDate: new Date('2026-07-01T00:00:00.000Z'),
  lastFour: '4242',
}];
const historicalTxs = [
  { ...diningTx, userCardId: 'mock_uc_hist', mappedBenefitId: 'csr_dining_credit', benefitCreditApplied: 40, date: new Date('2026-07-10T12:00:00.000Z') },
  { ...electronicsTx, userCardId: 'mock_uc_hist', isProtectionEligible: true, amountUSD: 800, date: new Date('2026-08-05T12:00:00.000Z') },
  { ...travelTx, userCardId: 'mock_uc_hist', mappedBenefitId: 'csr_travel_credit', benefitCreditApplied: 250, date: new Date('2026-11-20T12:00:00.000Z') },
];
const histAnalytics = analyticsEngine.calculateUnderutilization(historicalCards, historicalTxs, [], 'USD', 1.0, {
  monthsCount: 6,
  referenceDate: refDate,
});
assert.strictEqual(histAnalytics.monthlyUtilization.length, 6, 'Should return 6 monthly buckets from Jul to Dec');
assert.strictEqual(histAnalytics.monthlyUtilization[0].monthKey, '2026-07');
assert.strictEqual(histAnalytics.monthlyUtilization[5].monthKey, '2026-12');
// Aug includes $800 active protection + $40 dining = $840 / $1700 (49%); Dec protection expired (>90d) so $290 / $1700 (17%)
assert(histAnalytics.monthlyUtilization[1].rate > histAnalytics.monthlyUtilization[5].rate, 'Protection expiration should reduce utilization when 90-day window ends');
assert.strictEqual(
  histAnalytics.monthlyUtilization[5].rate,
  histAnalytics.summary.overallUtilizationPercentage,
  'Latest month rate should align with snapshot summary rate'
);
console.log('✓ Historical Monthly Utilization:', histAnalytics.monthlyUtilization.map(m => `${m.month}:${m.rate}%`).join(', '));

// 3. Test Behavioral Nudge Generation Engine
console.log('\n--- 3. Testing Behavioral Nudge Engine ---');
const nudges = nudgeEngine.generateNudges(mockUserCards, mockTransactions, analytics);
console.log(`✓ Generated ${nudges.length} Targeted Nudges:`);
nudges.forEach((n, idx) => {
  console.log(`  [${idx + 1}] [${n.urgency.toUpperCase()}] ${n.title} (Value: $${n.potentialValue})`);
});
assert(nudges.length > 0, 'Nudge engine should produce engagement prompts based on travel & spending patterns');

// 4. Test Issuer ROI & Engagement Uplift Engine
console.log('\n--- 4. Testing Issuer Insights & Engagement Uplift ---');
const simulatedNudges = nudges.map((n, i) => ({ ...n, status: i === 0 ? 'redeemed' : 'active' }));
const issuerInsights = analyticsEngine.calculateIssuerInsights(
  mockUserCards,
  mockTransactions,
  [],
  simulatedNudges,
  'USD',
  1.0
);
console.log('✓ Issuer Insights:', {
  netPositiveCards: issuerInsights.portfolioRoi.netPositiveCardsCount,
  redemptionRate: `${issuerInsights.nudgeEngagement.redemptionRatePct}%`,
  recoveredValue: `$${issuerInsights.nudgeEngagement.recoveredValue}`,
});
assert.strictEqual(issuerInsights.portfolioRoi.totalActiveCards, 1);
assert.strictEqual(issuerInsights.nudgeEngagement.redeemedCount, 1);

console.log('\n🎉 ALL UNIT TESTS PASSED SUCCESSFULLY! Nirav\'s core algorithms verified.\n');

