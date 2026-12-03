import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getIssuerInsights, getUnderutilization, mapAnalytics, mapIssuerInsights } from './analyticsService.js'

const response = (analytics = {}) => ({
  success: true,
  analytics: {
    currency: 'USD', exchangeRate: 1,
    summary: { totalEntitledValue: 0, totalClaimedValue: 0, totalUnclaimedValue: 0, overallUtilizationPercentage: 0 },
    cardAnalytics: [],
    ...analytics,
  },
})

test('distinguishes empty portfolios from invalid financial data', () => {
  assert.equal(mapAnalytics(response()).empty, true)
  for (const summary of [null, {}, {
    totalEntitledValue: 100, totalClaimedValue: 20, totalUnclaimedValue: 79, overallUtilizationPercentage: 20,
  }, {
    totalEntitledValue: 100, totalClaimedValue: 20, totalUnclaimedValue: 80, overallUtilizationPercentage: 30,
  }]) assert.throws(() => mapAnalytics(response({ summary })), { kind: 'invalid-response' })
  assert.throws(() => mapAnalytics([]), { kind: 'invalid-response' })
})

test('preserves the authoritative rate and converts the benefit detail to the display currency', () => {
  const data = mapAnalytics(response({
    currency: 'EUR', exchangeRate: 0.8,
    summary: { totalEntitledValue: 80, totalClaimedValue: 26.66, totalUnclaimedValue: 53.34, overallUtilizationPercentage: 33 },
    cardAnalytics: [{ cardName: 'Fixture card', lastFour: '0001', benefits: [
      { category: 'lounge_visit', claimedUSD: 20, unclaimedUSD: 30 },
      { category: 'protection_coverage', claimedUSD: 13.33, unclaimedUSD: 36.67 },
    ] }],
  }))
  assert.equal(data.summary.overallUtilizationPercentage, 33)
  assert.deepEqual(data.categories, [
    { name: 'Lounge', claimed: 16, unclaimed: 24 },
    { name: 'Protection', claimed: 10.66, unclaimed: 29.34 },
  ])
  assert.equal(data.card.name, 'Fixture card')
  assert.deepEqual(data.months, [])
})

test('uses supported category summaries and omits missing amounts', () => {
  const data = mapAnalytics(response({
    cardAnalytics: null,
    categoryBreakdown: { travel: { claimed: 10, unclaimed: 20 }, dining: { claimed: null, unclaimed: 20 } },
  }))
  assert.deepEqual(data.categories, [{ name: 'Travel', claimed: 10, unclaimed: 20 }])
})


test('accepts entirely claimed and entirely unclaimed portfolios', () => {
  for (const [claimed, unclaimed, rate] of [[100, 0, 100], [0, 100, 0]]) {
    const data = mapAnalytics(response({ summary: {
      totalEntitledValue: 100, totalClaimedValue: claimed,
      totalUnclaimedValue: unclaimed, overallUtilizationPercentage: rate,
    } }))
    assert.equal(data.empty, false)
    assert.equal(data.summary.overallUtilizationPercentage, rate)
  }
})

test('rejects non-finite and non-numeric summary fields', () => {
  for (const invalid of [Infinity, NaN, '100', null, -1]) {
    assert.throws(() => mapAnalytics(response({ summary: {
      totalEntitledValue: invalid, totalClaimedValue: 0,
      totalUnclaimedValue: 100, overallUtilizationPercentage: 0,
    } })), { kind: 'invalid-response' })
  }
})

test('maps valid monthlyUtilization history and filters invalid rows', () => {
  const data = mapAnalytics(response({
    summary: { totalEntitledValue: 100, totalClaimedValue: 40, totalUnclaimedValue: 60, overallUtilizationPercentage: 40 },
    monthlyUtilization: [
      { monthKey: '2026-10', month: "Oct '26", entitled: 100, claimed: 25, rate: 25 },
      { monthKey: '2026-11', month: "Nov '26", entitled: 100, claimed: 40, rate: 90 },
      { monthKey: '2026-12', month: "Dec '26", entitled: 100, claimed: 40, rate: 40 },
    ],
  }))
  assert.deepEqual(data.months, [
    { month: "Oct '26", rate: 25 },
    { month: "Dec '26", rate: 40 },
  ])
})

test('keeps positive unclaimed benefits in server order and reporting currency', () => {
  const first = { benefitId: 'travel', title: 'Travel credit', unclaimed: 45, unclaimedUSD: 50 }
  const second = { benefitId: 'retail', title: 'Retail credit', unclaimed: 18, unclaimedUSD: 20 }
  const computedAt = '2026-12-29T01:30:00.000Z'
  const data = mapAnalytics(response({ currency: 'EUR', computedAt, topUnclaimedBenefits: [
    first, { title: 'Invalid amount', unclaimed: '30' }, { title: 'Already used', unclaimed: 0 }, second,
  ] }))
  assert.deepEqual(data.topBenefits, [first, second])
  assert.equal(data.computedAt, computedAt)
})

test('passes optional currency query parameter in getUnderutilization', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(response()))
  await getUnderutilization({ token: 'tok' })
  await getUnderutilization({ token: 'tok', currency: 'INR' })
  assert.equal(fetch.mock.calls[0].arguments[0], '/api/analytics/underutilization')
  assert.equal(fetch.mock.calls[1].arguments[0], '/api/analytics/underutilization?currency=INR')
})

test('preserves the authoritative portfolio return, including negative net value', () => {
  const original = response()
  Object.assign(original.analytics.summary, {
    totalAnnualFees: 95, netPortfolioValue: -95, isNetPositiveROI: false,
  })
  const { summary } = mapAnalytics(original)
  assert.equal(summary.totalAnnualFees, 95)
  assert.equal(summary.netPortfolioValue, -95)
  assert.equal(summary.isNetPositiveROI, false)
  assert.equal(mapAnalytics(response()).summary.netPortfolioValue, undefined)
})

test('loads issuer insights in the reporting currency and sorts category gaps', async t => {
  const payload = {
    success: true,
    insights: {
      currency: 'INR',
      cardRoiBreakdown: [{ userCardId: 'card-1', cardName: 'Example Card', annualFee: 1000,
        claimed: 200, netValue: -800, breakevenProgressPct: 20, status: 'at_risk' }],
      crossCardOptimization: { missedOpportunityCount: 1, missedOptimizationValue: 300 },
      nudgeEngagement: { engagementRatePct: 50, redemptionRatePct: 25, recoveredValue: 200 },
      categoryGaps: [{ category: 'travel', unclaimed: 20 }, { category: 'dining', unclaimed: 50 }],
    },
  }
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(payload))
  const data = await getIssuerInsights({ token: 'tok', currency: 'INR' })
  assert.equal(fetch.mock.calls[0].arguments[0], '/api/analytics/issuer-insights?currency=INR')
  assert.equal(fetch.mock.calls[0].arguments[1].headers.Authorization, 'Bearer tok')
  assert.equal(data.cardRoiBreakdown[0].netValue, -800)
  assert.deepEqual(data.categoryGaps.map(row => row.category), ['dining', 'travel'])
  await assert.rejects(getIssuerInsights({ token: 'tok', currency: 'USD' }), { kind: 'invalid-response' })

  payload.insights.nudgeEngagement.redemptionRatePct = null
  assert.throws(() => mapIssuerInsights(payload), { kind: 'invalid-response' })
})
