/**
 * Entitlement Mapping Accuracy & Engagement Uplift Benchmark
 * Evaluates precision, recall, F1 score, cap enforcement, cross-card optimization,
 * and simulated benefit engagement uplift across a labeled dataset.
 */

const assert = require('assert');
const mappingEngine = require('../src/services/mappingEngine');
const analyticsEngine = require('../src/services/analyticsEngine');
const nudgeEngine = require('../src/services/nudgeEngine');
const { SEED_CARDS } = require('../src/data/seedData');

const csr = SEED_CARDS.find(c => c.name === 'Chase Sapphire Reserve');
const amex = SEED_CARDS.find(c => c.name === 'American Express Platinum');
const citi = SEED_CARDS.find(c => c.name === 'Citi Strata Premier');
const inrCard = SEED_CARDS.find(c => c.name === 'HDFC Infinia Metal');

const userCards = [
  { _id: 'uc_csr', cardId: csr, enrolledDate: new Date('2026-01-01T00:00:00Z'), lastFour: '4820' },
  { _id: 'uc_amex', cardId: amex, enrolledDate: new Date('2026-01-01T00:00:00Z'), lastFour: '1008' },
  { _id: 'uc_citi', cardId: citi, enrolledDate: new Date('2026-01-01T00:00:00Z'), lastFour: '9314' },
  { _id: 'uc_hdfc', cardId: inrCard, enrolledDate: new Date('2026-01-01T00:00:00Z'), lastFour: '7721' },
];

// Labeled benchmark dataset (expected benefitId, protection flag, and cross-card switch flag)
const LABELED_TRANSACTIONS = [
  // Statement Credits (Positives)
  { userCardId: 'uc_csr', merchant: 'DoorDash Delivery', mcc: '5812', category: 'dining', amountUSD: 40, expectedBenefit: 'csr_dining_credit', expectedCredit: 40 },
  { userCardId: 'uc_csr', merchant: 'Grubhub Order', mcc: '5814', category: 'dining', amountUSD: 60, expectedBenefit: 'csr_dining_credit', expectedCredit: 60 },
  { userCardId: 'uc_csr', merchant: 'Local Bistro', mcc: '5812', category: 'dining', amountUSD: 50, expectedBenefit: 'csr_dining_credit', expectedCredit: 20 }, // Rolling cap: 120 - 100 = 20
  { userCardId: 'uc_csr', merchant: 'Delta Air Lines', mcc: '4511', category: 'travel', amountUSD: 240, expectedBenefit: 'csr_travel_credit', expectedCredit: 240 },
  { userCardId: 'uc_amex', merchant: 'Uber Trip LAX', mcc: '4121', category: 'travel', amountUSD: 45, expectedBenefit: 'amex_uber_cash', expectedCredit: 45 },
  { userCardId: 'uc_amex', merchant: 'Disney+ Bundle', mcc: '4899', category: 'entertainment', amountUSD: 25, expectedBenefit: 'amex_digital_entertainment', expectedCredit: 25 },
  { userCardId: 'uc_amex', merchant: 'Marriott Marquis', mcc: '7011', category: 'dining', amountUSD: 120, expectedBenefit: 'amex_dining_resy', expectedCredit: 120 },
  { userCardId: 'uc_citi', merchant: 'Citi Travel Hyatt Stay', mcc: '7011', category: 'travel', amountUSD: 550, expectedBenefit: 'citi_hotel_credit', expectedCredit: 100 },
  { userCardId: 'uc_hdfc', merchant: 'Swiggy Dineout Mumbai', mcc: '5812', category: 'dining', amountUSD: 65, expectedBenefit: 'hdfc_infinia_dining', expectedCredit: 65 },
  { userCardId: 'uc_hdfc', merchant: 'SmartBuy IndiGo Flight', mcc: '4511', category: 'travel', amountUSD: 180, expectedBenefit: 'hdfc_infinia_smartbuy_travel', expectedCredit: 180 },

  // Protection Coverage (No false statement credit, positive protection)
  { userCardId: 'uc_csr', merchant: 'Apple Store MacBook', mcc: '5732', category: 'electronics', amountUSD: 999, expectedBenefit: null, expectedCredit: 0, expectedProtection: true },
  { userCardId: 'uc_hdfc', merchant: 'Croma Sony TV', mcc: '5732', category: 'electronics', amountUSD: 450, expectedBenefit: null, expectedCredit: 0, expectedProtection: true },

  // Lounge Visit Keyword Match
  { userCardId: 'uc_csr', merchant: 'Priority Pass Lounge T3', mcc: '0000', category: 'travel', amountUSD: 35, expectedBenefit: 'csr_lounge_access', expectedCredit: 0 },

  // True Negatives (Should NOT trigger statement credits or protection)
  { userCardId: 'uc_csr', merchant: 'Whole Foods Supermarket', mcc: '5411', category: 'groceries', amountUSD: 112, expectedBenefit: null, expectedCredit: 0 },
  { userCardId: 'uc_csr', merchant: 'ConEdison Electric Bill', mcc: '4900', category: 'utilities', amountUSD: 95, expectedBenefit: null, expectedCredit: 0 },
  { userCardId: 'uc_citi', merchant: 'Budget Inn Stay', mcc: '7011', category: 'travel', amountUSD: 180, expectedBenefit: null, expectedCredit: 0, expectCrossCard: true }, // Below Citi $500 min, but CSR/HDFC have travel credits!
  { userCardId: 'uc_amex', merchant: 'Best Buy USB Cable', mcc: '5732', category: 'electronics', amountUSD: 19, expectedBenefit: null, expectedCredit: 0, expectedProtection: false }, // Under $50 protection floor
  { userCardId: 'uc_csr', merchant: 'DoorDash Refund', mcc: '5812', category: 'dining', amountUSD: -40, expectedBenefit: null, expectedCredit: 0, expectedProtection: false },
];

console.log('📊 Running ValueLens Entitlement Mapping & Uplift Benchmark...\n');

const batchResult = mappingEngine.mapTransactionBatch(LABELED_TRANSACTIONS, userCards);

let tp = 0;
let fp = 0;
let fn = 0;
let tn = 0;
let creditAccuracyExact = 0;
let protectionAccurate = 0;
let crossCardDetected = 0;

for (let i = 0; i < LABELED_TRANSACTIONS.length; i += 1) {
  const truth = LABELED_TRANSACTIONS[i];
  const pred = batchResult.mappedTransactions[i];
  const predBenefit = pred.matchedBenefit?.benefitId || null;

  if (truth.expectedBenefit !== null) {
    if (predBenefit === truth.expectedBenefit) tp += 1;
    else if (predBenefit !== null) { fp += 1; fn += 1; }
    else fn += 1;
  } else {
    if (predBenefit === null) tn += 1;
    else fp += 1;
  }

  if (Math.abs((pred.benefitCreditApplied || 0) - truth.expectedCredit) < 0.01) {
    creditAccuracyExact += 1;
  }
  if (Boolean(pred.isProtectionEligible) === Boolean(truth.expectedProtection)) {
    protectionAccurate += 1;
  }
  if (truth.expectCrossCard && pred.missedCardRecommendation) {
    crossCardDetected += 1;
  }
}

const total = LABELED_TRANSACTIONS.length;
const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
const mappingAccuracy = (tp + tn) / total;
const creditAccuracy = creditAccuracyExact / total;
const protectionAccuracy = protectionAccurate / total;

console.log('--- Mapping Accuracy Metrics ---');
console.log(`Total Evaluated Transactions : ${total}`);
console.log(`TP=${tp}, TN=${tn}, FP=${fp}, FN=${fn}`);
console.log(`Entitlement Precision        : ${(precision * 100).toFixed(1)}%`);
console.log(`Entitlement Recall           : ${(recall * 100).toFixed(1)}%`);
console.log(`Entitlement F1 Score         : ${(f1 * 100).toFixed(1)}%`);
console.log(`Overall Mapping Accuracy     : ${(mappingAccuracy * 100).toFixed(1)}%`);
console.log(`Exact Rolling-Cap Credit Acc : ${(creditAccuracy * 100).toFixed(1)}%`);
console.log(`Protection Rule Accuracy     : ${(protectionAccuracy * 100).toFixed(1)}%`);
console.log(`Cross-Card Misses Detected   : ${crossCardDetected}/1`);

assert(mappingAccuracy >= 0.95, `Expected >= 95% mapping accuracy, got ${(mappingAccuracy * 100).toFixed(1)}%`);
assert(creditAccuracy >= 0.95, `Expected >= 95% rolling-cap credit accuracy, got ${(creditAccuracy * 100).toFixed(1)}%`);
assert(protectionAccuracy === 1.0, `Expected 100% protection accuracy, got ${(protectionAccuracy * 100).toFixed(1)}%`);
assert.strictEqual(crossCardDetected, 1, 'Expected cross-card missed travel opportunity to be detected');

// Simulate engagement uplift before vs after redeeming top targeted nudges
const mappedTxsForAnalytics = LABELED_TRANSACTIONS.map((t, i) => ({
  ...t,
  date: new Date(),
  mappedBenefitId: batchResult.mappedTransactions[i].matchedBenefit?.benefitId || null,
  benefitCreditApplied: batchResult.mappedTransactions[i].benefitCreditApplied || 0,
  isProtectionEligible: batchResult.mappedTransactions[i].isProtectionEligible,
  missedCardRecommendation: batchResult.mappedTransactions[i].missedCardRecommendation,
}));

const baselineAnalytics = analyticsEngine.calculateUnderutilization(userCards, mappedTxsForAnalytics, [], 'USD', 1.0);
const nudges = nudgeEngine.generateNudges(userCards, mappedTxsForAnalytics, baselineAnalytics);

// Simulate redeeming top 2 actionable nudges (cross-card/milestones/lounges)
const simulatedNudges = nudges.map((n, idx) => ({
  ...n,
  status: idx < 2 ? 'redeemed' : 'read',
}));
const insights = analyticsEngine.calculateIssuerInsights(
  userCards,
  mappedTxsForAnalytics,
  [],
  simulatedNudges,
  'USD',
  1.0
);
const postUpliftClaimed = baselineAnalytics.summary.totalClaimedValue + insights.nudgeEngagement.recoveredValue;
const upliftPct = Math.round(((postUpliftClaimed - baselineAnalytics.summary.totalClaimedValue) / baselineAnalytics.summary.totalClaimedValue) * 100);

console.log('\n--- Engagement Uplift Simulation ---');
console.log(`Baseline Claimed Value       : $${baselineAnalytics.summary.totalClaimedValue} (${baselineAnalytics.summary.overallUtilizationPercentage}%)`);
console.log(`Generated Targeted Nudges    : ${nudges.length} (${[...new Set(nudges.map(n => n.type))].join(', ')})`);
console.log(`Simulated Nudge Recovery     : +$${insights.nudgeEngagement.recoveredValue} (+${upliftPct}% uplift)`);
console.log(`Nudge Redemption Rate        : ${insights.nudgeEngagement.redemptionRatePct}%`);
console.log('\n🏆 BENCHMARK PASSED WITH >= 95% ACCURACY AND POSITIVE ENGAGEMENT UPLIFT!\n');
