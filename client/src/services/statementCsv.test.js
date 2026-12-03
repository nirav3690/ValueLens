import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareStatement, reviewStatement } from './statementCsv.js'

test('previews quoted merchants, refunds, blank currency, and invalid dates', async () => {
  const rows = await prepareStatement('\uFEFFdate,merchant,amount,currency,category\r\n' +
    '2026-07-01,"Market ""Central"", East",-48.30,,groceries\r\n2026-02-31,Airline,20,USD,travel', 'INR')
  assert.equal(rows[0].merchant, 'Market "Central", East')
  assert.equal(rows[0].amount, -48.3)
  assert.equal(rows[0].currency, 'INR')
  assert.equal(rows[1].issue, 'Use a valid YYYY-MM-DD date')
  await assert.rejects(prepareStatement('date,merchant,amount\n2026-07-01,"missing quote,5'), /unclosed quoted field/)
})

test('deduplicates transactions within a file and on the selected card across imports', async () => {
  const csv = 'date,merchant,amount,transaction_id\n2026-07-01,Market,10.00,\n2026-07-01,market,10,\n2026-07-01,Market,10,second'
  const rows = await prepareStatement(csv, 'USD')
  assert.equal(rows[0].transactionId, rows[1].transactionId)
  const imported = [{ userCardId: { _id: 'card-1' }, transactionId: rows[0].transactionId }]
  assert.deepEqual(reviewStatement(rows, imported, 'card-1').map(row => !!row.duplicate), [true, true, false])
  assert.deepEqual(reviewStatement(rows, imported, 'card-2').map(row => !!row.duplicate), [false, true, false])
})
