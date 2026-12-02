import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currencyFormatter, percent, usableCategories, usableMonths, utilization } from './metrics.js'

test('formats money and calculates utilization, including an empty or absent total', () => {
  assert.equal(currencyFormatter('USD')(1194), '$1,194')
  assert.equal(currencyFormatter('INR')(123.5), '₹123.5')
  assert.equal(currencyFormatter()(Infinity), '—')
  assert.equal(percent(utilization({ totalEntitledValue: 1700, totalClaimedValue: 1194 })), '70.2%')
  assert.equal(utilization({ totalEntitledValue: 0, totalClaimedValue: 0 }), 0)
  assert.equal(utilization(null), null)
  assert.equal(utilization({ totalEntitledValue: 1700 }), null)
})
test('filters partial and invalid chart rows without converting them to zero', () => {
  assert.deepEqual(usableCategories(null), [])
  assert.deepEqual(usableCategories([{ name: 'Dining', claimed: 0, unclaimed: 50 }, { name: 'Travel', claimed: null, unclaimed: 0 }]), [{ name: 'Dining', claimed: 0, unclaimed: 50 }])
  assert.deepEqual(usableMonths([{ month: 'Jan', rate: 0 }, { month: 'Feb', rate: NaN }, null]), [{ month: 'Jan', rate: 0 }])
})
