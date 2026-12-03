import { ApiError, getJson } from './api.js'

const nonnegative = value => Number.isFinite(value) && value >= 0
const currencyCode = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value)
const chartCategories = [
  ['Travel', 'travel_credit'], ['Dining', 'dining_credit'],
  ['Lounge', 'lounge_visit'], ['Protection', 'protection_coverage'],
  ['Hotels', 'hotel_credit'], ['Entertainment', 'entertainment_credit'], ['Retail', 'retail_credit'],
]
const moneyTolerance = 0.015
const roundMoney = value => Math.round(value * 100) / 100

export function mapAnalytics(payload) {
  const analytics = payload?.analytics
  const summary = analytics?.summary
  const total = summary?.totalEntitledValue
  const claimed = summary?.totalClaimedValue
  const unclaimed = summary?.totalUnclaimedValue
  const rate = summary?.overallUtilizationPercentage
  if (payload?.success !== true || !currencyCode(analytics?.currency) ||
      ![total, claimed, unclaimed, rate].every(nonnegative) ||
      Math.abs(total - (claimed + unclaimed)) > moneyTolerance ||
      (total === 0 ? rate !== 0 : Math.abs(total * rate / 100 - claimed) > total * 0.005 + moneyTolerance)) {
    throw new ApiError('invalid-response')
  }

  const cards = Array.isArray(analytics.cardAnalytics) ? analytics.cardAnalytics.filter(card => typeof card?.cardName === 'string' && card.cardName.trim()) : []
  const exchangeRate = analytics.exchangeRate
  const categories = []
  const completeBenefits = Array.isArray(analytics.cardAnalytics) &&
    cards.length === analytics.cardAnalytics.length && cards.every(card => Array.isArray(card.benefits) &&
      card.benefits.every(benefit => typeof benefit?.category === 'string'))
  for (const [name, key] of chartCategories) {
    if (completeBenefits && Number.isFinite(exchangeRate) && exchangeRate > 0) {
      const benefits = cards.flatMap(card => card.benefits).filter(benefit => benefit.category === key)
      if (benefits.length && benefits.every(benefit => nonnegative(benefit.claimedUSD) && nonnegative(benefit.unclaimedUSD))) {
        const claimedUSD = benefits.reduce((sum, benefit) => sum + benefit.claimedUSD, 0)
        const unclaimedUSD = benefits.reduce((sum, benefit) => sum + benefit.unclaimedUSD, 0)
        categories.push({ name, claimed: roundMoney(claimedUSD * exchangeRate), unclaimed: roundMoney(unclaimedUSD * exchangeRate) })
      }
      continue
    }
    const knownKey = { Travel: 'travel', Dining: 'dining', Hotels: 'hotels', Entertainment: 'entertainment' }[name]
    const row = knownKey && analytics.categoryBreakdown?.[knownKey]
    if (nonnegative(row?.claimed) && nonnegative(row?.unclaimed)) {
      categories.push({ name, claimed: row.claimed, unclaimed: row.unclaimed })
    }
  }

  const months = Array.isArray(analytics.monthlyUtilization)
    ? analytics.monthlyUtilization
      .filter(row => {
        if (typeof row?.month !== 'string' || !row.month.trim() || !nonnegative(row?.rate)) return false
        if (row.entitled !== undefined || row.claimed !== undefined) {
          if (!nonnegative(row.entitled) || !nonnegative(row.claimed)) return false
          return row.entitled === 0
            ? row.rate === 0
            : Math.abs(row.entitled * row.rate / 100 - row.claimed) <= row.entitled * 0.005 + moneyTolerance
        }
        return true
      })
      .map(row => ({ month: row.month.trim(), rate: row.rate }))
    : []

  return {
    currency: analytics.currency,
    setup: analytics.setup,
    cardValues: cards.filter(card => card.userCardId &&
      [card.annualFee, card.claimed, card.netValue].every(Number.isFinite)),
    summary: {
      totalEntitledValue: total, totalClaimedValue: claimed, totalUnclaimedValue: unclaimed,
      overallUtilizationPercentage: rate,
      totalAnnualFees: nonnegative(summary.totalAnnualFees) ? summary.totalAnnualFees : undefined,
      netPortfolioValue: Number.isFinite(summary.netPortfolioValue) ? summary.netPortfolioValue : undefined,
      isNetPositiveROI: typeof summary.isNetPositiveROI === 'boolean' ? summary.isNetPositiveROI : undefined,
    },
    computedAt: analytics.computedAt,
    topBenefits: Array.isArray(analytics.topUnclaimedBenefits)
      ? analytics.topUnclaimedBenefits.filter(benefit => typeof benefit?.title === 'string' && benefit.title.trim() &&
        Number.isFinite(benefit.unclaimed) && benefit.unclaimed > 0)
      : [],
    categories,
    months,
    card: cards.length === 1 ? { name: cards[0].cardName, issuer: cards[0].issuer, lastFour: cards[0].lastFour } :
      cards.length > 1 ? { name: cards.length + ' enrolled cards', issuer: 'Portfolio' } : undefined,
    empty: total === 0 && claimed === 0 && unclaimed === 0,
  }
}

function currencyQuery(currency) {
  return currency ? '?currency=' + encodeURIComponent(currency) : ''
}

export async function getUnderutilization({ token, currency, signal }) {
  return mapAnalytics(await getJson('/analytics/underutilization' + currencyQuery(currency), { token, signal }))
}

const percentage = value => nonnegative(value) && value <= 100
const count = value => Number.isInteger(value) && value >= 0
const text = value => typeof value === 'string' && Boolean(value.trim())

export function mapIssuerInsights(payload) {
  const insights = payload?.insights
  const optimization = insights?.crossCardOptimization
  const engagement = insights?.nudgeEngagement
  if (payload?.success !== true || !currencyCode(insights?.currency) ||
      !Array.isArray(insights.cardRoiBreakdown) || !Array.isArray(insights.categoryGaps) ||
      !count(optimization?.missedOpportunityCount) || !nonnegative(optimization?.missedOptimizationValue) ||
      !percentage(engagement?.engagementRatePct) || !percentage(engagement?.redemptionRatePct) ||
      !nonnegative(engagement?.recoveredValue)) {
    throw new ApiError('invalid-response')
  }

  const validCards = insights.cardRoiBreakdown.every(row => text(row?.cardName) && text(row.userCardId) &&
    nonnegative(row.annualFee) && nonnegative(row.claimed) && Number.isFinite(row.netValue) &&
    percentage(row.breakevenProgressPct) && ['net_positive', 'at_risk'].includes(row.status))
  const validGaps = insights.categoryGaps.every(row => text(row?.category) && nonnegative(row.unclaimed))
  if (!validCards || !validGaps) throw new ApiError('invalid-response')

  return {
    currency: insights.currency,
    cardRoiBreakdown: insights.cardRoiBreakdown,
    crossCardOptimization: optimization,
    nudgeEngagement: engagement,
    categoryGaps: insights.categoryGaps.toSorted((a, b) => b.unclaimed - a.unclaimed),
  }
}

export async function getIssuerInsights({ token, currency, signal }) {
  const data = mapIssuerInsights(await getJson('/analytics/issuer-insights' + currencyQuery(currency), { token, signal }))
  if (currency && data.currency !== currency) throw new ApiError('invalid-response')
  return data
}
