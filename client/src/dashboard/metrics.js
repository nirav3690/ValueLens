const finite = value => Number.isFinite(value) ? value : null

export function utilization(summary = {}) {
  const total = finite(summary?.totalEntitledValue)
  const claimed = finite(summary?.totalClaimedValue)
  if (total === null || total < 0 || claimed === null || claimed < 0) return null
  return total === 0 ? 0 : claimed / total * 100
}

export function currencyFormatter(currency, { omitTrailingZeros = true } = {}) {
  const code = typeof currency === 'string' && /^[a-z]{3}$/i.test(currency) ? currency : 'USD'
  const precision = omitTrailingZeros ? { maximumFractionDigits: 2, minimumFractionDigits: 0 } : {}
  const formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: code, ...precision })
  return value => finite(value) === null ? '—' : formatter.format(value)
}

export function usableCategories(categories = []) {
  return Array.isArray(categories) ? categories.filter(row => typeof row?.name === 'string' && row.name.trim() &&
    Number.isFinite(row.claimed) && row.claimed >= 0 && Number.isFinite(row.unclaimed) && row.unclaimed >= 0) : []
}

export function usableMonths(months = []) {
  return Array.isArray(months) ? months.filter(row => typeof row?.month === 'string' && row.month.trim() &&
    Number.isFinite(row.rate) && row.rate >= 0) : []
}

export function percent(value) {
  return finite(value) === null ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value) + '%'
}
