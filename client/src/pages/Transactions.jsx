import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, ReceiptText, Search, ShieldCheck, Upload } from 'lucide-react'
import { EmptyState, Modal, PageHeading, RequestState, useList } from '../components/ui.jsx'
import { currencyFormatter } from '../dashboard/metrics.js'
import { ApiError, errorMessage, requestJson } from '../services/api.js'
import { categories, currencies } from '../services/statementCsv.js'
import { ImportStatement } from './ImportStatement.jsx'

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const transactionPrecision = { omitTrailingZeros: false }
const usd = currencyFormatter('USD', transactionPrecision)
const ninetyDays = 90 * 24 * 60 * 60 * 1000

function formatDate(value) {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? dateFormat.format(time) : '—'
}

export function Transactions({ api, defaultCurrency = 'USD' }) {
  const transactions = useList(api, '/transactions')
  const catalog = useList(requestJson, '/cards')
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const matching = transactions.data?.filter(tx => [tx.merchant, tx.category].some(
    value => value?.toLowerCase().includes(query.trim().toLowerCase()),
  )).sort((left, right) => Date.parse(right.date) - Date.parse(left.date))
  const benefitUnits = new Map()
  for (const card of catalog.data || []) {
    for (const benefit of card.benefits || []) {
      const id = benefit.benefitId
      if (!benefitUnits.has(id)) benefitUnits.set(id, benefit.unitType)
      else if (benefitUnits.get(id) !== benefit.unitType) benefitUnits.set(id, undefined)
    }
  }

  return <div className="space-y-5">
    <PageHeading title="Transactions" action={<div className="flex flex-wrap gap-2">
      <button type="button" className="button" disabled={!transactions.data} onClick={() => setAdding(true)}>
        <Plus size={18} aria-hidden="true" /> Add transaction
      </button>
      <button type="button" className="button primary" disabled={!transactions.data} onClick={() => setImporting(true)}>
        <Upload size={18} aria-hidden="true" /> Import CSV
      </button>
    </div>}>
      Review purchases, statement credits, and purchase protection.
    </PageHeading>
    <RequestState {...transactions} fallback="Your transaction history couldn’t be loaded." />
    {notice && <p className="text-sm text-brand" role="status">{notice}</p>}
    {transactions.data?.length === 0 && <EmptyState icon={ReceiptText} title="No transactions yet">
      Import a statement or add a purchase to see which benefits it qualifies for.
    </EmptyState>}
    {!!transactions.data?.length && <section className="surface overflow-hidden" aria-label="Transaction history">
      <div className="transaction-toolbar">
        <h2 className="font-semibold">Transaction history</h2>
        <label className="search-field"><Search size={17} aria-hidden="true" />
          <span className="sr-only">Search by merchant or category</span>
          <input type="search" placeholder="Search transactions" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      {matching.length ? <table className="transaction-table">
        <thead><tr><th scope="col">Merchant</th><th scope="col" className="hidden sm:table-cell">Date (UTC)</th>
          <th scope="col">Amount</th><th scope="col">Benefits</th></tr></thead>
        <tbody>{matching.map(tx => <TransactionRow key={tx._id} tx={tx} catalogUnit={benefitUnits.get(tx.mappedBenefitId)} />)}</tbody>
      </table> : <p className="px-5 py-8 text-center text-sm text-muted" role="status">No transactions match your search.</p>}
    </section>}
    {adding && <AddTransaction api={api} defaultCurrency={defaultCurrency} onClose={() => setAdding(false)}
      onAdded={tx => {
        transactions.setData(rows => [tx, ...rows])
        setAdding(false)
        setQuery('')
        setNotice('Transaction added.')
      }} />}
    {importing && <ImportStatement api={api} defaultCurrency={defaultCurrency} transactions={transactions.data}
      onClose={() => setImporting(false)} onSync={transactions.setData} onImported={(rows, duplicates, invalid) => {
        transactions.setData(current => [...rows, ...current])
        setImporting(false)
        setQuery('')
        const skipped = duplicates + invalid
        setNotice(`Imported ${rows.length} transaction${rows.length === 1 ? '' : 's'}.` +
          (skipped ? ` Skipped ${skipped} duplicate or invalid row${skipped === 1 ? '' : 's'}.` : ''))
      }} />}
  </div>
}

function TransactionRow({ tx, catalogUnit }) {
  const date = formatDate(tx.date)
  const category = tx.category?.replace(/_/g, ' ')
  const transactionBenefit = tx.userCardId?.cardId?.benefits?.find(benefit => benefit.benefitId === tx.mappedBenefitId)
  const unit = transactionBenefit?.unitType || tx.mappedBenefitUnit || catalogUnit
  const hasMatch = tx.benefitCreditApplied > 0
  const expiry = Math.min(Date.parse(tx.date) + ninetyDays, Date.parse(tx.protectionExpiryDate) || Infinity)
  const expired = expiry < Date.now()
  return <tr>
    <th scope="row">
      <span className="block font-semibold">{tx.merchant}</span>
      {category && <span className="block text-xs font-normal text-muted capitalize">{category}</span>}
      <span className="block text-xs font-normal text-muted sm:hidden">{date}</span>
    </th>
    <td className="hidden text-muted sm:table-cell">{date}</td>
    <td className="font-semibold tabular-nums">{currencyFormatter(tx.currency, transactionPrecision)(tx.amount)}</td>
    <td><div className="flex flex-wrap gap-1.5">
      {hasMatch && unit === 'currency' && <span className="tag tag-brand">+{usd(tx.benefitCreditApplied)} credit</span>}
      {hasMatch && unit === 'passes' && <span className="tag">Lounge benefit</span>}
      {tx.isProtectionEligible && <span className={'tag ' + (expired ? '' : 'tag-blue')}
        title={Number.isFinite(expiry) ? 'Protection ends ' + dateFormat.format(expiry) : undefined}>
        <ShieldCheck size={13} aria-hidden="true" />{expired ? 'Protection expired' : '90-day protection'}
      </span>}
      {!tx.isProtectionEligible && hasMatch && !unit && <span className="tag">Matched benefit</span>}
      {!tx.isProtectionEligible && (!hasMatch || unit === 'coverage') &&
        <span className="text-muted">—<span className="sr-only"> No benefit applied</span></span>}
    </div></td>
  </tr>
}

function AddTransaction({ api, defaultCurrency, onClose, onAdded }) {
  const cards = useList(api, '/cards/my-cards')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [transactionId] = useState(() => crypto.randomUUID?.())

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const merchant = form.get('merchant').trim()
    if (!merchant) {
      setError('Enter a merchant name.')
      return
    }
    const body = {
      userCardId: form.get('userCardId'),
      merchant,
      amount: Number(form.get('amount')),
      currency: form.get('currency'),
      category: form.get('category'),
      date: form.get('date'),
      transactionId,
    }
    setBusy(true)
    setError('')
    try {
      const result = await api('/transactions', { method: 'POST', body })
      if (result?.success !== true || !result.transaction?._id) throw new ApiError('invalid-response')
      onAdded(result.transaction)
    } catch (error) {
      setError(errorMessage(error, 'The transaction couldn’t be saved. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Add a transaction" busy={busy} onClose={onClose}>
    <RequestState {...cards} fallback="Your cards couldn’t be loaded." />
    {cards.data?.length === 0 && <div className="space-y-4">
      <p className="text-sm text-muted">Add a card to your portfolio first.</p>
      <Link className="button primary" to="/cards" onClick={onClose}>Go to my cards</Link>
    </div>}
    {!!cards.data?.length && <form className="grid gap-4" onSubmit={submit}>
      <div className="field">
        <label htmlFor="transaction-card">Card</label>
        <select id="transaction-card" name="userCardId" defaultValue={cards.data.length === 1 ? cards.data[0]._id : ''} required>
          <option value="" disabled>Select a card</option>
          {cards.data.map(card => <option key={card._id} value={card._id}>
            {card.customNickname || card.cardId?.name || 'Enrolled card'} · {card.lastFour}
          </option>)}
        </select>
      </div>
      <label className="field">Merchant<input name="merchant" maxLength={120} required /></label>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <label className="field min-w-0">Amount<input name="amount" inputMode="decimal" type="number" step="any" required /></label>
        <div className="field">
          <label htmlFor="transaction-currency">Currency</label>
          <select id="transaction-currency" name="currency" defaultValue={currencies.includes(defaultCurrency) ? defaultCurrency : 'USD'}>
            {currencies.map(currency => <option key={currency}>{currency}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field min-w-0">
          <label htmlFor="transaction-category">Category</label>
          <select id="transaction-category" name="category" defaultValue="general">
            {categories.map(category => <option key={category} value={category}>
              {category[0].toUpperCase() + category.slice(1)}
            </option>)}
          </select>
        </div>
        <label className="field min-w-0">Transaction date (UTC)
          <input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        </label>
      </div>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save transaction'}</button>
      </div>
    </form>}
  </Modal>
}
