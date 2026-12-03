import { useState } from 'react'
import { CreditCard, Plus, Trash2 } from 'lucide-react'
import { EmptyState, Modal, PageHeading, RequestState, useList, useResource } from '../components/ui.jsx'
import { currencyFormatter } from '../dashboard/metrics.js'
import { ApiError, errorMessage, requestJson } from '../services/api.js'
import { mapAnalytics } from '../services/analyticsService.js'

const usd = currencyFormatter('USD')

export function Cards({ api }) {
  const wallet = useList(api, '/cards/my-cards')
  const value = useResource(api, '/analytics/underutilization', mapAnalytics)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [notice, setNotice] = useState('')
  const money = currencyFormatter(value.data?.currency, { omitTrailingZeros: false })
  const valuesByCard = new Map(value.data?.cardValues.map(card => [String(card.userCardId), card]))

  return <div className="space-y-5">
    <PageHeading title="My cards" action={<button type="button" className="button primary" disabled={!wallet.data}
      onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" /> Add card</button>}>
      Manage your cards and compare estimated benefit value with annual fees.
    </PageHeading>
    <RequestState {...wallet} fallback="Your cards couldn’t be loaded." />
    {value.error && <RequestState error={value.error} retry={value.retry} fallback="Card values couldn’t be loaded." />}
    {notice && <p className="text-sm text-brand" role="status">{notice}</p>}
    {wallet.data?.length === 0 && <EmptyState icon={CreditCard} title="Your portfolio is empty">
      Add a card from the catalog to see its credits, lounge access, and other benefits.
    </EmptyState>}
    {!!wallet.data?.length && <ul className="portfolio-grid">
      {wallet.data.map(enrolled => {
        const card = enrolled.cardId
        const name = enrolled.customNickname || card?.name || 'Enrolled card'
        const stats = valuesByCard.get(String(enrolled._id))
        return <li key={enrolled._id} className="surface overflow-hidden">
          <div className="portfolio-card">
            <p className="text-xs font-semibold text-brand">{card?.issuer || 'Credit card'}</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">{name}</h2>
            {enrolled.customNickname && card?.name && <p className="mt-1 text-xs text-muted">{card.name}</p>}
            <div className="mt-5 flex justify-between gap-3 text-sm">
              <span className="font-medium tracking-widest">•••• {enrolled.lastFour}</span>
              <span className="text-muted">{card?.network}</span>
            </div>
          </div>
          {stats && <dl className="mx-4 grid grid-cols-3 gap-2 border-b border-line pb-3 text-xs">
            <div><dt className="text-muted">Annual fee</dt><dd className="mt-1 font-semibold">{money(stats.annualFee)}</dd></div>
            <div><dt className="text-muted">Value used</dt><dd className="mt-1 font-semibold">{money(stats.claimed)}</dd></div>
            <div><dt className="text-muted">Net value</dt><dd className={'mt-1 font-semibold ' + (stats.netValue < 0 ? 'text-danger' : 'text-brand')}>{money(stats.netValue)}</dd></div>
          </dl>}
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="text-xs text-muted">
              {!stats && Number.isFinite(card?.annualFee) && usd(card.annualFee) + ' annual fee'}
              {enrolled.status === 'paused' && ' · Paused'}
            </span>
            <button type="button" className="icon-button" aria-label={'Remove ' + name} onClick={() => setRemoving({ enrolled, name })}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        </li>
      })}
    </ul>}
    {adding && <AddCard api={api} onClose={() => setAdding(false)} onAdded={card => {
      wallet.setData(rows => [...rows, card])
      value.retry()
      setAdding(false)
      setNotice('Card added to your portfolio.')
    }} />}
    {removing && <RemoveCard api={api} {...removing} onClose={() => setRemoving(null)} onRemoved={() => {
      wallet.setData(rows => rows.filter(card => card._id !== removing.enrolled._id))
      value.retry()
      setRemoving(null)
      setNotice('Card removed from your portfolio.')
    }} />}
  </div>
}

function AddCard({ api, onClose, onAdded }) {
  const catalog = useList(requestJson, '/cards')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const body = { cardId: form.get('cardId'), lastFour: form.get('lastFour'), customNickname: form.get('customNickname').trim() }
    setBusy(true)
    setError('')
    try {
      const result = await api('/cards/my-cards', { method: 'POST', body })
      if (result?.success !== true || !result.data?._id) throw new ApiError('invalid-response')
      onAdded(result.data)
    } catch (error) {
      setError(errorMessage(error, 'The card couldn’t be added. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Add a card" busy={busy} onClose={onClose}>
    <RequestState {...catalog} fallback="The card catalog couldn’t be loaded." />
    {catalog.data?.length === 0 && <p className="text-sm text-muted">The card catalog is empty.</p>}
    {!!catalog.data?.length && <form className="grid gap-4" onSubmit={submit}>
      <div className="field">
        <label htmlFor="catalog-card">Card</label>
        <select id="catalog-card" name="cardId" defaultValue="" required>
          <option value="" disabled>Select a card</option>
          {catalog.data.map(card => <option key={card._id} value={card._id}>{card.name}</option>)}
        </select>
      </div>
      <label className="field">Last 4 digits
        <input name="lastFour" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} aria-describedby="last-four-hint" required />
      </label>
      <p id="last-four-hint" className="-mt-2 text-xs text-muted">Enter only the four digits at the end of your card number.</p>
      <label className="field">Nickname (optional)<input name="customNickname" maxLength={50} /></label>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="button primary" disabled={busy}>{busy ? 'Adding…' : 'Add card'}</button>
      </div>
    </form>}
  </Modal>
}

function RemoveCard({ api, enrolled, name, onClose, onRemoved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/cards/my-cards/' + encodeURIComponent(enrolled._id), { method: 'DELETE' })
      if (result?.success !== true) throw new ApiError('invalid-response')
      onRemoved()
    } catch (error) {
      setError(errorMessage(error, 'The card couldn’t be removed. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Remove this card?" busy={busy} onClose={onClose}>
    <p className="text-sm leading-relaxed text-muted">{name} will be removed from your portfolio and benefit totals. Past transactions will stay in your history.</p>
    {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    <div className="modal-actions">
      <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="button" className="button destructive" disabled={busy} onClick={remove}>{busy ? 'Removing…' : 'Remove card'}</button>
    </div>
  </Modal>
}
