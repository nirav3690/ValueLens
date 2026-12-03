export const currencies = ['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD']
export const categories = ['general', 'dining', 'travel', 'groceries', 'entertainment', 'electronics', 'utilities', 'shopping']
const today = new Date().toISOString().slice(0, 10)
export const csvTemplate = 'date,merchant,amount,currency,category,transaction_id\n' +
  `${today},DoorDash Delivery,38.50,USD,dining,sample-01\n` +
  `${today},"Example Hotel, Downtown",120.00,USD,travel,sample-02\n`

function readCsv(input) {
  const records = []
  let fields = []
  let value = ''
  let quoted = false
  let closed = false
  const finishField = () => {
    fields.push(value.trim())
    value = ''
    closed = false
  }
  const finishRecord = () => {
    finishField()
    if (fields.some(Boolean)) records.push(fields)
    fields = []
  }
  const text = input.replace(/^\uFEFF/, '')
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        value += '"'
        index++
      } else if (char === '"') {
        quoted = false
        closed = true
      } else {
        value += char
      }
    } else if (char === ',') {
      finishField()
    } else if (char === '\r' || char === '\n') {
      finishRecord()
      if (char === '\r' && text[index + 1] === '\n') index++
    } else if (!closed && char === '"' && !value.trim()) {
      value = ''
      quoted = true
    } else if (char === '"' || (closed && char.trim())) {
      throw new Error('The CSV has a misplaced quote.')
    } else if (!closed) {
      value += char
    }
  }
  if (quoted) throw new Error('The CSV has an unclosed quoted field.')
  finishRecord()
  return records
}

async function makeId(row) {
  const key = [row.date, row.merchant.toLowerCase(), row.amount, row.currency].join('\u0000')
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return 'csv-' + Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function prepareStatement(text, defaultCurrency) {
  const records = readCsv(text)
  const header = records.shift()?.map(value => value.toLowerCase()) || []
  if (!['date', 'merchant', 'amount'].every(field => header.includes(field)) || new Set(header).size !== header.length) {
    throw new Error('Use a single date, merchant, and amount column. The sample CSV has the expected headers.')
  }
  if (!records.length || records.length > 200) throw new Error('Upload a CSV with 1 to 200 transactions.')

  return Promise.all(records.map(async (fields, index) => {
    const get = field => fields[header.indexOf(field)] || ''
    const date = get('date')
    const merchant = get('merchant').replace(/\s+/g, ' ')
    const rawAmount = get('amount')
    const amount = Number(rawAmount)
    const currency = (get('currency') || (currencies.includes(defaultCurrency) ? defaultCurrency : 'USD')).toUpperCase()
    const category = get('category').toLowerCase() || 'general'
    const explicitId = get('transaction_id')
    const timestamp = Date.parse(date)
    const row = { line: index + 2, date, merchant, rawAmount, amount, currency, category }
    let issue
    if (fields.length !== header.length) issue = 'Check column count'
    else if (!merchant || merchant.length > 120) issue = 'Enter a merchant (1–120 characters)'
    else if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(rawAmount) || !Number.isFinite(amount)) issue = 'Enter a numeric amount'
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== date) issue = 'Use a valid YYYY-MM-DD date'
    else if (!currencies.includes(currency)) issue = 'Unsupported currency'
    else if (!categories.includes(category)) issue = 'Unsupported category'
    else if (explicitId.length > 100) issue = 'Transaction ID is too long'
    if (issue) return { ...row, issue }
    return { ...row, transactionId: explicitId || await makeId(row) }
  }))
}

export function reviewStatement(rows, transactions, cardId) {
  const seen = new Set(transactions.filter(tx => String(tx.userCardId?._id ?? tx.userCardId) === cardId)
    .map(tx => tx.transactionId))
  return rows.map(row => {
    if (row.issue) return row
    if (seen.has(row.transactionId)) return { ...row, duplicate: true }
    seen.add(row.transactionId)
    return row
  })
}
