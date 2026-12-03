import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Upload } from 'lucide-react'
import { Modal, RequestState, useList } from '../components/ui.jsx'
import { ApiError, errorMessage, listData } from '../services/api.js'
import { csvTemplate, prepareStatement, reviewStatement } from '../services/statementCsv.js'

export function ImportStatement({ api, transactions, defaultCurrency, onClose, onImported, onSync }) {
  const cards = useList(api, '/cards/my-cards')
  const [selectedCard, selectCard] = useState('')
  const [rows, setRows] = useState([])
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const readId = useRef(0)
  const cardId = selectedCard || (cards.data?.length === 1 ? String(cards.data[0]._id) : '')
  const reviewed = reviewStatement(rows, transactions, cardId)
  const valid = reviewed.filter(row => !row.issue && !row.duplicate)
  const duplicates = reviewed.filter(row => row.duplicate).length
  const invalid = reviewed.length - valid.length - duplicates

  async function readFile(file) {
    const id = ++readId.current
    setRows([])
    setError('')
    setReading(true)
    try {
      if (!file) return
      if (file.size > 1024 * 1024) throw new Error('Choose a CSV file under 1 MB.')
      const parsed = await prepareStatement(await file.text(), defaultCurrency)
      if (id === readId.current) setRows(parsed)
    } catch (error) {
      if (id === readId.current) setError(error.message)
    } finally {
      if (id === readId.current) setReading(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || reading || !cardId || !valid.length) return
    const batch = valid.map(({ merchant, amount, date, currency, category, transactionId }) =>
      ({ userCardId: cardId, merchant, amount, date, currency, category, transactionId }))
    const body = { transactions: batch }
    if (new Blob([JSON.stringify(body)]).size > 95000) {
      setError('This statement is too large. Split it into smaller CSV files and try again.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const result = await api('/transactions/batch', { method: 'POST', body })
      onImported(listData(result), duplicates, invalid)
    } catch (error) {
      const updated = await api('/transactions').then(listData).catch(() => null)
      if (updated) onSync(updated)
      setError(errorMessage(error, 'Import couldn’t finish. Review the rows and retry.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Import transactions" wide busy={busy} onClose={onClose}>
    <RequestState {...cards} fallback="Your cards couldn’t be loaded." />
    {cards.data?.length === 0 && <div className="space-y-4">
      <p className="text-sm text-muted">Add a card to your portfolio first.</p>
      <Link className="button primary" to="/cards" onClick={onClose}>Go to my cards</Link>
    </div>}
    {!!cards.data?.length && <form className="space-y-4" onSubmit={submit}>
      <p className="text-sm leading-relaxed text-muted">
        Upload up to 200 transactions. Include a unique transaction ID when two purchases share the same date, merchant, and amount.
      </p>
      <a className="button" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csvTemplate)} download="valuelens-sample.csv">
        <Download size={16} aria-hidden="true" /> Download sample CSV
      </a>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="import-card">Card</label>
          <select id="import-card" value={cardId} disabled={busy} onChange={event => selectCard(event.target.value)} required>
            <option value="">Select a card</option>
            {cards.data.map(card => <option key={card._id} value={card._id}>{card.customNickname || card.cardId?.name || 'Enrolled card'} · {card.lastFour}</option>)}
          </select>
        </div>
        <label className="field">Statement CSV
          <input type="file" accept=".csv,text/csv" disabled={busy} onChange={event => readFile(event.target.files[0])} />
        </label>
      </div>
      {reading && <p className="text-sm text-muted" role="status">Reading statement…</p>}
      {!!reviewed.length && <div className="rounded-xl border border-line">
        <p className="border-b border-line px-3 py-2 text-sm font-semibold" role="status">
          {valid.length} ready · {duplicates} {duplicates === 1 ? 'duplicate' : 'duplicates'} · {invalid} invalid
        </p>
        <div className="max-h-56 overflow-auto" tabIndex={0} aria-label="Statement preview">
          <table className="w-full table-fixed text-left text-xs sm:table-auto">
            <thead className="bg-canvas text-muted"><tr>
              <th scope="col" className="hidden px-3 py-2 sm:table-cell">Row</th>
              <th scope="col" className="px-2 py-2 sm:px-3">Merchant</th>
              <th scope="col" className="w-[4.25rem] px-2 py-2 sm:w-auto sm:px-3">Amount</th>
              <th scope="col" className="w-[4.75rem] px-2 py-2 sm:w-auto sm:px-3">Status</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {reviewed.map(row => <tr key={row.line}>
                <td className="hidden px-3 py-2 tabular-nums sm:table-cell">{row.line}</td>
                <td className="px-2 py-2 [overflow-wrap:anywhere] sm:px-3">{row.merchant || '—'}
                  <span className="block text-muted"><span className="sm:hidden">Row {row.line} · </span>{row.date}</span>
                </td>
                <td className="px-2 py-2 tabular-nums [overflow-wrap:anywhere] sm:px-3">{row.rawAmount || '—'} {row.currency}</td>
                <td className={'px-2 py-2 [overflow-wrap:anywhere] sm:px-3 ' + (row.issue ? 'text-danger' : 'text-muted')}>{row.issue || (row.duplicate ? 'Duplicate' : 'Ready')}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </div>}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="button primary" disabled={busy || reading || !cardId || !valid.length}>
          <Upload size={16} aria-hidden="true" /> {busy ? 'Importing…' : valid.length ? `Import ${valid.length} transaction${valid.length === 1 ? '' : 's'}` : 'Import transactions'}
        </button>
      </div>
    </form>}
  </Modal>
}
