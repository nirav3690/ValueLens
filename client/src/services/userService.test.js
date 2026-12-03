import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isSupportedCurrency, updatePreferredCurrency } from './userService.js'

test('validates supported reporting currencies', () => {
  assert.equal(isSupportedCurrency('USD'), true)
  assert.equal(isSupportedCurrency(' inr '), true)
  assert.equal(isSupportedCurrency('JPY'), false)
  assert.equal(isSupportedCurrency(''), false)
})

test('submits normalized preferredCurrency to PUT /auth/preferences', async () => {
  const calls = []
  const mockApi = async (path, options) => {
    calls.push({ path, options })
    return {
      success: true,
      user: { id: 'u1', name: 'Test User', email: 'test@example.com', preferredCurrency: 'INR' },
    }
  }

  const user = await updatePreferredCurrency(mockApi, ' inr ')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].path, '/auth/preferences')
  assert.equal(calls[0].options.method, 'PUT')
  assert.deepEqual(calls[0].options.body, { preferredCurrency: 'INR' })
  assert.equal(user.preferredCurrency, 'INR')
})

test('rejects unsupported currency and malformed responses', async () => {
  await assert.rejects(
    updatePreferredCurrency(async () => ({}), 'ZZZ'),
    { kind: 'http', status: 400 }
  )
  await assert.rejects(
    updatePreferredCurrency(async () => ({ success: true, user: {} }), 'EUR'),
    { kind: 'invalid-response' }
  )
})
