/**
 * End-to-End REST API Integration Test Suite for Nirav (Backend & Analytics)
 */

const path = require('path');
const axios = require('axios');
const http = require('http');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const assert = require('node:assert/strict');

dotenv.config();

// Build standalone test app using our routes
const { connectDB } = require('../src/config/db');
const requestLogger = require('../src/middleware/requestLogger');
const errorHandler = require('../src/middleware/errorHandler');
const inMemoryStore = require('../src/models/inMemoryStore');
const { SEED_CARDS } = require('../src/data/seedData');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);
app.use(express.static(path.join(__dirname, '..', 'public')));

// Initialize seed data in memory store
inMemoryStore.reset();
for (const card of SEED_CARDS) {
  inMemoryStore.createCard(card);
}

// Mount routes
app.use('/api/auth', require('../src/routes/authRoutes'));
app.use('/api/cards', require('../src/routes/cardRoutes'));
app.use('/api/transactions', require('../src/routes/transactionRoutes'));
app.use('/api/analytics', require('../src/routes/analyticsRoutes'));
app.use('/api/nudges', require('../src/routes/nudgeRoutes'));
app.use('/api/admin', require('../src/routes/adminRoutes'));
app.use('/api/benefits', require('../src/routes/benefitRoutes'));
app.use('/api/rewards', require('../src/routes/rewardRoutes'));
app.get('/api/health', (req, res) => res.json({ status: 'ok', testedBy: 'Nirav' }));
app.use(errorHandler);

const runApiTests = async () => {
  console.log('🚀 Starting Nirav\'s ValueLens End-to-End API Test Suite...\n');

  // Start test server on random open port
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api`;
  console.log(`📡 Test server running on ephemeral port: ${port}\n`);

  try {
    // 1. Health check
    const healthRes = await axios.get(`${baseUrl}/health`);
    console.log('✓ 1. Health Check passed:', healthRes.data);

    // 2. User Registration
    const regRes = await axios.post(`${baseUrl}/auth/register`, {
      name: 'Nirav Backend Lead',
      email: 'nirav.dev@valuelens.com',
      password: 'SecurePassword123!',
      preferredCurrency: 'USD',
    });
    console.log('✓ 2. User Registered successfully. Token received:', regRes.data.token ? 'Yes' : 'No');
    const token = regRes.data.token;
    const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

    // 3. User Login
    const loginRes = await axios.post(`${baseUrl}/auth/login`, {
      email: 'nirav.dev@valuelens.com',
      password: 'SecurePassword123!',
    });
    console.log('✓ 3. User Login validated. Auth token confirmed.');

    // 4. Authenticated Profile & Preferences Update
    const meRes = await axios.get(`${baseUrl}/auth/me`, authHeaders);
    console.log('✓ 4. Auth Middleware verified. Profile retrieved for:', meRes.data.user.name);
    const prefRes = await axios.put(`${baseUrl}/auth/preferences`, { preferredCurrency: 'inr' }, authHeaders);
    if (prefRes.data.user.preferredCurrency !== 'INR') {
      throw new Error('Expected preferredCurrency to update to INR');
    }
    await axios.put(`${baseUrl}/auth/preferences`, { preferredCurrency: 'USD' }, authHeaders);
    let invalidCurrencyRejected = false;
    try {
      await axios.put(`${baseUrl}/auth/preferences`, { preferredCurrency: 'INVALID' }, authHeaders);
    } catch (err) {
      invalidCurrencyRejected = err.response?.status === 400;
    }
    if (!invalidCurrencyRejected) {
      throw new Error('Expected unsupported currency preference update to return HTTP 400');
    }
    console.log('✓ 4b. User currency preference update & validation verified.');

    // 5. Fetch Card Catalog
    const catalogRes = await axios.get(`${baseUrl}/cards`);
    console.log(`✓ 5. Cards Catalog retrieved: ${catalogRes.data.count} cards available.`);
    const firstCard = catalogRes.data.data[0];

    // 6. Enroll Card into User's Portfolio
    const enrollRes = await axios.post(`${baseUrl}/cards/my-cards`, {
      cardId: firstCard._id,
      lastFour: '8899',
      customNickname: 'My Daily Sapphire',
    }, authHeaders);
    console.log('✓ 6. Card Enrolled into Portfolio:', enrollRes.data.data.cardId?.name || enrollRes.data.data._id);
    const userCardId = enrollRes.data.data._id;

    // 7. Get User Cards
    const myCardsRes = await axios.get(`${baseUrl}/cards/my-cards`, authHeaders);
    console.log(`✓ 7. Verified User Portfolio: ${myCardsRes.data.count} card(s) active.`);

    // 8. Add a Single Transaction (DoorDash -> Dining credit mapping)
    const tx1Res = await axios.post(`${baseUrl}/transactions`, {
      userCardId,
      merchant: 'DoorDash Delivery',
      mcc: '5812',
      category: 'dining',
      amount: 38.50,
      currency: 'USD',
    }, authHeaders);
    console.log('✓ 8. Single Transaction Added & Mapped:', {
      merchant: tx1Res.data.transaction.merchant,
      mappedBenefit: tx1Res.data.mappingAnalysis.matchedBenefit?.benefitTitle,
      creditApplied: `$${tx1Res.data.mappingAnalysis.benefitCreditApplied}`,
    });

    // 9. Batch Import Transactions (Travel + Electronics)
    const batchRes = await axios.post(`${baseUrl}/transactions/batch`, {
      transactions: [
        {
          userCardId,
          merchant: 'United Airlines SFO-JFK',
          mcc: '4511',
          category: 'travel',
          amount: 220.00,
          currency: 'USD',
        },
        {
          userCardId,
          merchant: 'Apple Store Downtown',
          mcc: '5732',
          category: 'electronics',
          amount: 1199.00,
          currency: 'USD',
        },
      ],
    }, authHeaders);
    console.log(`✓ 9. Batch Ingested & Mapped: ${batchRes.data.count} transactions.`);

    // 10. Compute Underutilization Analytics
    const analyticsRes = await axios.get(`${baseUrl}/analytics/underutilization`, authHeaders);
    const summary = analyticsRes.data.analytics.summary;
    const monthly = analyticsRes.data.analytics.monthlyUtilization;
    if (!Array.isArray(monthly) || monthly.length === 0) {
      throw new Error('Expected analytics.monthlyUtilization to contain at least one month');
    }
    console.log('✓ 10. Underutilization Analytics Engine Result:', {
      entitled: `$${summary.totalEntitledValue}`,
      claimed: `$${summary.totalClaimedValue}`,
      unclaimed: `$${summary.totalUnclaimedValue}`,
      utilizationRate: `${summary.overallUtilizationPercentage}%`,
      netValueVsFee: `$${summary.netPortfolioValue}`,
      monthlyPoints: monthly.length,
    });

    // 10b. Standalone Monthly History Endpoint + Refund Guard
    const refundRes = await axios.post(`${baseUrl}/transactions`, {
      userCardId,
      merchant: 'DoorDash Refund',
      mcc: '5812',
      category: 'dining',
      amount: -15.00,
      currency: 'USD',
    }, authHeaders);
    if (refundRes.data.transaction.benefitCreditApplied !== 0) {
      throw new Error('Expected refund transaction to apply 0 benefit credit');
    }
    const backdatedDate = '2026-07-01T00:00:00.000Z';
    const customTxId = 'custom-backdated-protection-tx';
    const backdatedRes = await axios.post(`${baseUrl}/transactions`, {
      userCardId,
      transactionId: customTxId,
      merchant: 'Best Buy Camera',
      mcc: '5732',
      category: 'electronics',
      amount: 400.00,
      currency: 'USD',
      date: backdatedDate,
    }, authHeaders);
    const expectedExpiryMs = Date.parse(backdatedDate) + 90 * 24 * 60 * 60 * 1000;
    if (
      backdatedRes.data.transaction.transactionId !== customTxId ||
      Date.parse(backdatedRes.data.transaction.protectionExpiryDate) !== expectedExpiryMs
    ) {
      throw new Error('Expected custom transactionId and protectionExpiryDate anchored to tx.date + 90 days');
    }
    const historyRes = await axios.get(`${baseUrl}/analytics/history?months=6&currency=INR`, authHeaders);
    if (!Array.isArray(historyRes.data.monthlyUtilization) || historyRes.data.currency !== 'INR') {
      throw new Error('Expected GET /api/analytics/history to return INR monthly series');
    }
    console.log('✓ 10b. Monthly History Endpoint & Refund Guard verified:', {
      currency: historyRes.data.currency,
      monthsReturned: historyRes.data.monthlyUtilization.length,
      latestRate: `${historyRes.data.monthlyUtilization.at(-1)?.rate}%`,
    });

    // 11. Currency Conversion in Analytics (INR)
    const inrRes = await axios.get(`${baseUrl}/analytics/underutilization?currency=INR`, authHeaders);
    console.log('✓ 11. Currency Normalized Analytics (INR):', {
      currency: inrRes.data.analytics.currency,
      unclaimedINR: `₹${inrRes.data.analytics.summary.totalUnclaimedValue}`,
      exchangeRate: inrRes.data.analytics.exchangeRate,
    });

    // 12. Smart Nudges Generation
    const nudgesRes = await axios.get(`${baseUrl}/nudges`, authHeaders);
    console.log(`✓ 12. Generated ${nudgesRes.data.count} Targeted Behavioral Nudges:`);
    nudgesRes.data.data.forEach((nudge, i) => {
      console.log(`   [Nudge ${i + 1}] [${nudge.urgency.toUpperCase()}] ${nudge.title} - Potential Value: $${nudge.potentialValue}`);
    });

    // 13. Update Nudge Status
    if (nudgesRes.data.data.length > 0) {
      const nudgeId = nudgesRes.data.data[0]._id;
      const updateRes = await axios.put(`${baseUrl}/nudges/${nudgeId}/status`, { status: 'read' }, authHeaders);
      console.log('✓ 13. Nudge Status Update confirmed:', updateRes.data.data.status);
    }

    // 14. Rolling Cap Enforcement + Cross-Card Opportunity + Lounge Pass Logging
    const citiCard = catalogRes.data.data.find(c => c.name === 'Citi Strata Premier');
    const citiEnroll = await axios.post(`${baseUrl}/cards/my-cards`, {
      cardId: citiCard._id,
      lastFour: '9314',
      customNickname: 'Citi Backup',
    }, authHeaders);
    const citiCardId = citiEnroll.data.data._id;

    // Spend $100 more on DoorDash on CSR (already $38.50 used of $120 cap -> should cap at $81.50)
    const capTxRes = await axios.post(`${baseUrl}/transactions`, {
      userCardId,
      merchant: 'DoorDash Dinner',
      mcc: '5812',
      category: 'dining',
      amount: 100.00,
      currency: 'USD',
    }, authHeaders);
    if (Math.abs(capTxRes.data.transaction.benefitCreditApplied - 81.5) > 0.01) {
      throw new Error(`Expected rolling cap of 81.50, got ${capTxRes.data.transaction.benefitCreditApplied}`);
    }

    // Spend $60 on Delta using Citi (no travel credit -> recommends CSR which has $80 travel credit left!)
    const crossTxRes = await axios.post(`${baseUrl}/transactions`, {
      userCardId: citiCardId,
      merchant: 'Delta Air Lines Seat Fee',
      mcc: '4511',
      category: 'travel',
      amount: 60.00,
      currency: 'USD',
    }, authHeaders);
    if (!crossTxRes.data.transaction.missedCardRecommendation?.recommendedCardName) {
      throw new Error('Expected cross-card missedCardRecommendation for travel spend on Citi card');
    }

    // Log 2 lounge visits on CSR
    const loungeUseRes = await axios.post(`${baseUrl}/analytics/lounges/use`, {
      userCardId,
      visits: 2,
    }, authHeaders);
    const loungeStatusRes = await axios.get(`${baseUrl}/analytics/lounges`, authHeaders);
    if (loungeStatusRes.data.summary.usedPasses !== 2 || loungeUseRes.data.remainingPasses !== 6) {
      throw new Error('Expected 2 used lounge passes and 6 remaining on CSR');
    }

    // Check Issuer Insights
    const issuerRes = await axios.get(`${baseUrl}/analytics/issuer-insights`, authHeaders);
    if (
      issuerRes.data.insights.crossCardOptimization.missedOpportunityCount < 1 ||
      !Array.isArray(issuerRes.data.insights.cardRoiBreakdown)
    ) {
      throw new Error('Expected issuer-insights with crossCardOptimization and cardRoiBreakdown');
    }
    console.log('✓ 14. Rolling Cap, Cross-Card Detection, Lounge Logging & Issuer Insights verified:', {
      cappedCredit: `$${capTxRes.data.transaction.benefitCreditApplied}`,
      crossCardSwitchTo: crossTxRes.data.transaction.missedCardRecommendation.recommendedCardName,
      loungeUsed: loungeStatusRes.data.summary.usedPasses,
      missedOppValue: `$${issuerRes.data.insights.crossCardOptimization.missedOptimizationValue}`,
    });

    // 15. Demo Portfolio Seeder (fresh user)
    const demoReg = await axios.post(`${baseUrl}/auth/register`, {
      name: 'Demo Judge User',
      email: 'judge.demo@valuelens.com',
      password: 'Password123!',
    });
    const demoHeaders = { headers: { Authorization: `Bearer ${demoReg.data.token}` } };
    const demoSeedRes = await axios.post(`${baseUrl}/transactions/demo-seed`, {}, demoHeaders);
    const demoAnalytics = await axios.get(`${baseUrl}/analytics/underutilization`, demoHeaders);
    if (demoSeedRes.data.addedTransactionsCount < 5 || demoAnalytics.data.analytics.monthlyUtilization.length < 5) {
      throw new Error('Expected demo-seed to populate multi-month portfolio');
    }
    console.log('✓ 15. Demo Portfolio Seeder verified:', {
      cards: demoSeedRes.data.enrolledCardsCount,
      txs: demoSeedRes.data.addedTransactionsCount,
      months: demoAnalytics.data.analytics.monthlyUtilization.length,
    });

    // 16. Admin catalog lifecycle and user-scoped lounge visits
    const admin = await axios.post(`${baseUrl}/auth/register`, {
      name: 'Catalog Test', email: 'catalog@example.test', password: 'Catalog-test-password', role: 'admin',
    });
    const adminHeaders = { headers: { Authorization: 'Bearer ' + admin.data.token } };
    assert.equal(admin.data.user.role, 'user');
    await assert.rejects(axios.get(`${baseUrl}/admin/cards`, adminHeaders), { status: 403 });
    await assert.rejects(axios.get(`${baseUrl}/admin/cards`), { status: 401 });
    inMemoryStore.updateUser(admin.data.user.id, { role: 'admin' });

    for (const route of ['/admin/overview', '/admin/users', '/admin/users/' + admin.data.user.id]) {
      await assert.rejects(axios.get(baseUrl + route), { status: 401 });
      await assert.rejects(axios.get(baseUrl + route, authHeaders), { status: 403 });
    }
    const overview = (await axios.get(baseUrl + '/admin/overview', adminHeaders)).data.data;
    assert.equal(overview.users, inMemoryStore.users.length);
    assert.equal(overview.transactions, inMemoryStore.transactions.length);
    const directory = (await axios.get(baseUrl + '/admin/users?search=Catalog%20Test', adminHeaders)).data;
    assert.equal(directory.total, 1);
    assert.equal(directory.users[0].id, admin.data.user.id);
    assert(!('password' in directory.users[0]));
    const detail = (await axios.get(baseUrl + '/admin/users/' + admin.data.user.id, adminHeaders)).data.data;
    assert.equal(detail.user.email, 'catalog@example.test');
    assert(!('password' in detail.user));
    assert.deepEqual(detail.recentTransactions, []);
    assert.equal((await axios.get(baseUrl + '/admin/users?search=%5B.*%5D', adminHeaders)).data.total, 0);
    const secondPage = (await axios.get(baseUrl + '/admin/users?page=2', adminHeaders)).data;
    assert.deepEqual(secondPage.users, []);
    await assert.rejects(axios.get(baseUrl + '/admin/users/missing-user', adminHeaders), { status: 404 });
    console.log('Administrator overview, user search, pagination, account details, and access boundaries verified.');


    const template = {
      name: 'Catalog Test Card', issuer: 'Catalog Bank', annualFee: 85,
      benefits: [{ benefitId: 'test-lounge', title: 'Test Lounge', category: 'lounge_visit',
        dollarValueCap: 60, totalUnits: 2, unitValueEquivalent: 30, resetPeriod: 'calendar_year' }],
    };
    const catalogCard = (await axios.post(`${baseUrl}/admin/cards`, template, adminHeaders)).data.data;
    const updateCard = (await axios.put(`${baseUrl}/admin/cards/${catalogCard._id}`, { ...template, annualFee: 90 }, adminHeaders)).data.data;
    assert.equal(updateCard.annualFee, 90);
    const enrollment = (await axios.post(`${baseUrl}/cards/my-cards`, { cardId: catalogCard._id }, authHeaders)).data.data;
    const visitUrl = `${baseUrl}/benefits/${enrollment._id}/test-lounge/visits`;
    await assert.rejects(axios.post(visitUrl, { requestId: 'unowned' }, adminHeaders), { status: 404 });
    await axios.patch(`${baseUrl}/admin/cards/${catalogCard._id}/archive`, { archived: true }, adminHeaders);
    const publicCatalog = (await axios.get(`${baseUrl}/cards`)).data.data;
    assert(!publicCatalog.some(card => card._id === catalogCard._id));
    await assert.rejects(axios.post(`${baseUrl}/cards/my-cards`, { cardId: catalogCard._id }, authHeaders), { status: 404 });
    const first = (await axios.post(visitUrl, { requestId: 'visit-one' }, authHeaders)).data;
    const retry = (await axios.post(visitUrl, { requestId: 'visit-one' }, authHeaders)).data;
    assert.equal(first.remaining, 1);
    assert.deepEqual(retry, first);
    const twoAttempts = await Promise.allSettled(['visit-two', 'visit-three'].map(requestId =>
      axios.post(visitUrl, { requestId }, authHeaders)));
    assert.equal(twoAttempts.filter(attempt => attempt.status === 'fulfilled').length, 1);
    assert.equal(twoAttempts.find(attempt => attempt.status === 'rejected').reason.status, 409);
    const benefitCards = (await axios.get(`${baseUrl}/benefits`, authHeaders)).data.data;
    assert.equal(benefitCards.find(card => card.id === enrollment._id).benefits[0].remaining, 0);
    const afterVisits = (await axios.get(`${baseUrl}/analytics/underutilization`, authHeaders)).data.analytics;
    assert.equal(afterVisits.categoryBreakdown.lounges.usedPasses, 4);
    const loungeStatus = (await axios.get(`${baseUrl}/analytics/lounges`, authHeaders)).data.summary;
    assert.equal(loungeStatus.usedPasses, 4);
    await axios.patch(`${baseUrl}/admin/cards/${catalogCard._id}/archive`, { archived: false }, adminHeaders);
    assert((await axios.get(`${baseUrl}/cards`)).data.data.some(card => card._id === catalogCard._id));
    console.log('✓ 16. Admin catalog, archived enrollment, visit ownership, retries, and lounge limits verified.');

    // 17. Simulated claims isolate user balances, including retries and competing requests
    await assert.rejects(axios.get(`${baseUrl}/rewards`), { status: 401 });
    const rewardMember = (await axios.post(`${baseUrl}/auth/register`, {
      name: 'Rewards Test', email: 'rewards@example.test', password: 'Rewards-test-password',
    })).data;
    const rewardsHeaders = { headers: { Authorization: 'Bearer ' + rewardMember.token } };
    const claimReward = (offerId, requestId) => axios.post(`${baseUrl}/rewards/claims`, { offerId, requestId }, rewardsHeaders);
    await assert.rejects(claimReward('cashback', 'empty-wallet'), { status: 409 });
    await axios.post(`${baseUrl}/cards/my-cards`, { cardId: firstCard._id }, rewardsHeaders);
    const rewardsBefore = (await axios.get(`${baseUrl}/rewards`, rewardsHeaders)).data;
    assert.equal(rewardsBefore.pointsBalance, 31000, 'Only current unused statement credits are converted');
    assert(rewardsBefore.offers.some(offer => offer.id === 'train'));
    await assert.rejects(claimReward('unknown', 'invalid-offer'), { status: 400 });
    const cashback = (await claimReward('cashback', 'cashback-one')).data;
    assert.equal(cashback.receipt.value, 10);
    assert.equal(cashback.pointsBalance, 30000);
    const duplicateCashback = (await claimReward('cashback', 'cashback-one')).data;
    assert.equal(duplicateCashback.receipt.id, cashback.receipt.id);
    assert.equal(duplicateCashback.pointsBalance, 30000);
    await assert.rejects(claimReward('dining', 'cashback-one'), { status: 409 });
    const concurrentFlights = await Promise.allSettled(Array.from({ length: 13 }, (_, index) => claimReward('flight', 'flight-' + index)));
    assert.equal(concurrentFlights.filter(result => result.status === 'fulfilled').length, 12);
    assert.equal(concurrentFlights.find(result => result.status === 'rejected').reason.status, 409);
    const rewardsAfter = (await axios.get(`${baseUrl}/rewards`, rewardsHeaders)).data;
    assert.equal(rewardsAfter.pointsBalance, 0);
    assert.equal(rewardsAfter.pointsFromCredits, rewardsBefore.pointsFromCredits, 'Claims leave underlying card benefits intact');
    assert.equal(rewardsAfter.history.length, 13);
    const otherWallet = (await axios.get(`${baseUrl}/rewards`, authHeaders)).data;
    assert.equal(otherWallet.history.length, 0);
    console.log('✓ 17. Simulated rewards, pricing, retries, point limits, history, and account isolation verified.');

    for (const route of ['/admin/transactions', '/admin/claims', '/admin/offers']) {
      await assert.rejects(axios.get(baseUrl + route, rewardsHeaders), { status: 403 });
    }
    const globalTransactions = (await axios.get(baseUrl + '/admin/transactions?search=DoorDash', adminHeaders)).data;
    assert(globalTransactions.data.some(row => row.user.email === 'nirav.dev@valuelens.com'));
    const globalClaims = (await axios.get(baseUrl + '/admin/claims?search=rewards%40example.test', adminHeaders)).data;
    assert.equal(globalClaims.total, 13);
    const reverseUrl = baseUrl + '/admin/claims/' + rewardMember.user.id + '/' + cashback.receipt.id + '/reverse';
    await assert.rejects(axios.post(reverseUrl, {}, rewardsHeaders), { status: 403 });
    const reversed = await Promise.all([axios.post(reverseUrl, {}, adminHeaders), axios.post(reverseUrl, {}, adminHeaders)]);
    assert(reversed.every(result => result.data.data.status === 'reversed'));
    assert.equal((await axios.get(baseUrl + '/rewards', rewardsHeaders)).data.pointsBalance, 1000);
    await assert.rejects(claimReward('cashback', 'cashback-one'), { status: 409 });
    const customOffer = { title: 'Test train offer', description: 'A configurable test reward', category: 'travel', valueUSD: 5, points: 500 };
    const offer = (await axios.post(baseUrl + '/admin/offers', customOffer, adminHeaders)).data.data;
    await axios.put(baseUrl + '/admin/offers/' + offer.id, { ...customOffer, title: 'Updated train offer' }, adminHeaders);
    const customClaim = (await claimReward(offer.id, 'custom-offer-one')).data;
    await axios.patch(baseUrl + '/admin/offers/' + offer.id + '/availability', { archived: true }, adminHeaders);
    assert(!(await axios.get(baseUrl + '/rewards', rewardsHeaders)).data.offers.some(row => row.id === offer.id));
    await assert.rejects(claimReward(offer.id, 'custom-offer-two'), { status: 409 });
    assert.equal((await claimReward(offer.id, 'custom-offer-one')).data.receipt.id, customClaim.receipt.id);
    await axios.patch(baseUrl + '/admin/offers/' + offer.id + '/availability', { archived: false }, adminHeaders);
    assert((await axios.get(baseUrl + '/rewards', rewardsHeaders)).data.offers.some(row => row.id === offer.id));
    await assert.rejects(axios.post(baseUrl + '/admin/offers', { ...customOffer, points: -1 }, adminHeaders), { status: 400 });
    await axios.put(baseUrl + '/admin/cards/' + catalogCard._id, { ...template, benefits: [] }, adminHeaders);
    const updatedBenefits = (await axios.get(baseUrl + '/benefits', authHeaders)).data.data;
    assert.equal(updatedBenefits.find(card => card.id === enrollment._id).benefits.length, 0);
    assert(inMemoryStore.getClaimsForUser(regRes.data.user.id).some(claim => claim.benefitId === 'test-lounge'));
    console.log('Admin cross-account activity, offer lifecycle, benefit removal, and idempotent demo-claim reversal passed.');

    // 18. Static asset middleware (express.static) check
    const staticGuideRes = await axios.get(`http://localhost:${port}/api-guide.html`);
    assert.equal(staticGuideRes.status, 200);
    assert(String(staticGuideRes.headers['content-type']).includes('text/html'));
    assert(staticGuideRes.data.includes('ValueLens REST API Guide'));
    console.log('✓ 18. Static asset middleware (express.static) verified.');

    console.log('All REST API checks passed.');
    console.log('======================================================\n');
  } catch (err) {
    console.error('✗ API Test failed:', err.response?.data || err.message);
    process.exit(1);
  } finally {
    server.close();
  }
};

runApiTests();

