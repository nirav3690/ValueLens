import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getJson, listData, requestJson } from './api.js'

test('keeps public requests anonymous and sends the bearer token on protected writes', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, data: [] }))
  await requestJson('/auth/login', { method: 'POST', body: { email: 'review@example.test', password: 'test-only' } })
  assert.equal(fetch.mock.calls[0].arguments[1].headers.Authorization, undefined)

  const response = await requestJson('/nudges/example/status', {
    token: 'test-token', method: 'PUT', body: { status: 'dismissed' },
  })
  const [url, options] = fetch.mock.calls[1].arguments
  assert.equal(url, '/api/nudges/example/status')
  assert.equal(options.method, 'PUT')
  assert.equal(options.headers.Authorization, 'Bearer test-token')
  assert.equal(options.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(options.body), { status: 'dismissed' })
  assert.deepEqual(listData(response), [])
})

test('distinguishes expired sessions from validation and incomplete responses', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 401 }))
  await assert.rejects(getJson('/auth/me'), { kind: 'unauthorized', status: 401 })
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(getJson('/auth/me', { token: 'expired' }), { kind: 'unauthorized', status: 401 })

  fetch.mock.mockImplementation(async () => Response.json({ message: 'Catalog card not found.' }, { status: 404 }))
  await assert.rejects(requestJson('/cards/my-cards'), { kind: 'http', status: 404, message: 'Catalog card not found.' })
  assert.throws(() => listData({ success: true }), { kind: 'invalid-response' })
})
