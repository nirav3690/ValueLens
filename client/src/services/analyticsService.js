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

  return {
    currency: analytics.currency,
    summary: {
      totalEntitledValue: total, totalClaimedValue: claimed, totalUnclaimedValue: unclaimed,
      overallUtilizationPercentage: rate,
    },
    categories,
    // The current endpoint has no monthly history contract.
    months: [],
    card: cards.length === 1 ? { name: cards[0].cardName, issuer: cards[0].issuer, lastFour: cards[0].lastFour } :
      cards.length > 1 ? { name: cards.length + ' enrolled cards', issuer: 'Portfolio' } : undefined,
    empty: total === 0 && claimed === 0 && unclaimed === 0,
  }
}

export async function getUnderutilization({ token, signal }) {
  return mapAnalytics(await getJson('/analytics/underutilization', { token, signal }))
}
