import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Modal, PageHeading, RequestState, useList } from '../components/ui.jsx'
import { ApiError, errorMessage } from '../services/api.js'
import { currencyFormatter } from '../dashboard/metrics.js'

const categories = { travel: 'Travel', subscriptions: 'Subscriptions', 'gift-cards': 'Gift cards', dining: 'Dining', cashback: 'Cashback' }

export function AdminOffers({ api }) {
  const offers = useList(api, '/admin/offers')
  const [editing, setEditing] = useState(null)
  const [changing, setChanging] = useState(null)
  const [notice, setNotice] = useState('')
  function saved(offer) {
    offers.setData(current => current.some(row => row.id === offer.id) ? current.map(row => row.id === offer.id ? offer : row) : [...current, offer])
    setEditing(null)
    setChanging(null)
    setNotice('Claim offer updated.')
  }
  return <div className="space-y-5">
    <PageHeading title="Claim offers" action={<button type="button" className="button primary" disabled={!offers.data} onClick={() => setEditing({})}><Plus size={16} /> Add offer</button>}>Create and price demo rewards. Remove offers from the member catalog or restore them.</PageHeading>
    <RequestState {...offers} fallback="The offer catalog couldn’t be loaded." />
    {notice && <p className="text-sm text-brand" role="status">{notice}</p>}
    {offers.data && <ul className="surface divide-y divide-line">{offers.data.map(offer => <li key={offer.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{offer.title}</h2>{offer.archived && <span className="tag">Removed</span>}</div><p className="mt-1 text-xs text-muted">{categories[offer.category]} · {offer.points.toLocaleString()} pts · {currencyFormatter('USD')(offer.valueUSD)} demo value</p><p className="mt-2 max-w-2xl text-sm text-muted">{offer.description}</p></div>
      <div className="flex gap-2"><button type="button" className="button" aria-label={'Edit ' + offer.title} onClick={() => setEditing(offer)}>Edit</button><button type="button" className="button" aria-label={(offer.archived ? 'Restore ' : 'Remove ') + offer.title} onClick={() => setChanging(offer)}>{offer.archived ? 'Restore' : 'Remove'}</button></div>
    </li>)}</ul>}
    {editing && <OfferEditor api={api} offer={editing} onClose={() => setEditing(null)} onSaved={saved} />}
    {changing && <OfferAvailability api={api} offer={changing} onClose={() => setChanging(null)} onSaved={saved} />}
  </div>
}

function OfferEditor({ api, offer, onClose, onSaved }) {
  const [draft, setDraft] = useState({ title: offer.title || '', description: offer.description || '', category: offer.category || 'travel', valueUSD: offer.valueUSD ?? '', points: offer.points ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const change = field => event => setDraft(current => ({ ...current, [field]: event.target.value }))
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/admin/offers' + (offer.id ? '/' + encodeURIComponent(offer.id) : ''), {
        method: offer.id ? 'PUT' : 'POST', body: { ...draft, valueUSD: Number(draft.valueUSD), points: Number(draft.points) },
      })
      if (!result.success || !result.data?.id) throw new ApiError('invalid-response')
      onSaved(result.data)
    } catch (error) { setError(errorMessage(error, 'The offer couldn’t be saved.')) } finally { setBusy(false) }
  }
  return <Modal title={offer.id ? 'Edit claim offer' : 'Add claim offer'} busy={busy} onClose={onClose}>
    <form onSubmit={submit} className="space-y-4">
      <label className="field">Offer title<input required maxLength={120} value={draft.title} onChange={change('title')} /></label>
      <label className="field">Description<input required maxLength={500} value={draft.description} onChange={change('description')} /></label>
      <label className="field">Category<select value={draft.category} onChange={change('category')}>{Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="field">Demo value (USD)<input required type="number" min="0.01" max="1000000" step="0.01" value={draft.valueUSD} onChange={change('valueUSD')} /></label>
      <label className="field">Points required<input required type="number" min="1" max="1000000000" step="1" value={draft.points} onChange={change('points')} /></label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="modal-actions"><button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save offer'}</button></div>
    </form>
  </Modal>
}

function OfferAvailability({ api, offer, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function change() {
    if (busy) return
    setBusy(true)
    try {
      const result = await api('/admin/offers/' + encodeURIComponent(offer.id) + '/availability', { method: 'PATCH', body: { archived: !offer.archived } })
      if (!result.success) throw new ApiError('invalid-response')
      onSaved(result.data)
    } catch (error) { setError(errorMessage(error, 'The offer couldn’t be updated.')) } finally { setBusy(false) }
  }
  return <Modal title={offer.archived ? 'Restore this offer?' : 'Remove this offer?'} busy={busy} onClose={onClose}>
    <p className="text-sm text-muted">{offer.title} {offer.archived ? 'will become available for new demo claims.' : 'will be removed from the member catalog. Previous claim receipts stay in the history.'}</p>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    <div className="modal-actions"><button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="button primary" disabled={busy} onClick={change}>{busy ? 'Saving…' : offer.archived ? 'Restore offer' : 'Remove offer'}</button></div>
  </Modal>
}
