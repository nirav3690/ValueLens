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

// 3. Test Behavioral Nudge Generation Engine
console.log('\n--- 3. Testing Behavioral Nudge Engine ---');
const nudges = nudgeEngine.generateNudges(mockUserCards, mockTransactions, analytics);
console.log(`✓ Generated ${nudges.length} Targeted Nudges:`);
nudges.forEach((n, idx) => {
  console.log(`  [${idx + 1}] [${n.urgency.toUpperCase()}] ${n.title} (Value: $${n.potentialValue})`);
});
assert(nudges.length > 0, 'Nudge engine should produce engagement prompts based on travel & spending patterns');

console.log('\n🎉 ALL UNIT TESTS PASSED SUCCESSFULLY! Nirav\'s core algorithms verified.\n');

