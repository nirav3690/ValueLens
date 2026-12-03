import { useState } from 'react'
import { Archive, Pencil, Plus } from 'lucide-react'
import { EmptyState, Modal, PageHeading, RequestState, useList } from '../components/ui.jsx'
import { currencyFormatter } from '../dashboard/metrics.js'
import { ApiError, errorMessage } from '../services/api.js'

const networks = ['Visa', 'Mastercard', 'Amex', 'Discover', 'RuPay']
const tiers = { standard: 'Standard', premium: 'Premium', ultra_premium: 'Ultra premium' }
const categories = {
  dining_credit: 'Dining credit', travel_credit: 'Travel credit', lounge_visit: 'Lounge visits',
  protection_coverage: 'Purchase protection', hotel_credit: 'Hotel credit',
  entertainment_credit: 'Entertainment credit', retail_credit: 'Retail credit',
}
const resets = { monthly: 'Monthly', quarterly: 'Quarterly', calendar_year: 'Calendar year', card_anniversary: 'Card anniversary' }
const usd = currencyFormatter('USD')

function newBenefit() {
  return {
    benefitId: 'catalog-' + crypto.randomUUID(), title: '', category: 'travel_credit', resetPeriod: 'calendar_year',
    dollarValueCap: '', totalUnits: '1', unitValueEquivalent: '35', description: '', instructions: '',
    merchantKeywords: '', mccCodes: '', eligibleCategories: '', minTransactionAmount: '',
  }
}

function initialDraft(card) {
  return {
    name: card?.name || '', issuer: card?.issuer || '', network: card?.network || 'Visa',
    tier: card?.tier || 'standard', annualFee: card?.annualFee ?? '',
    benefits: (card?.benefits || []).map(benefit => ({
      ...newBenefit(), ...benefit,
      merchantKeywords: benefit.matchingCriteria?.merchantKeywords?.join(', ') || '',
      mccCodes: benefit.matchingCriteria?.mccCodes?.join(', ') || '',
      eligibleCategories: benefit.matchingCriteria?.eligibleCategories?.join(', ') || '',
      minTransactionAmount: benefit.matchingCriteria?.minTransactionAmount || '',
    })),
  }
}

function cardPayload(draft) {
  const split = value => [...new Set(value.split(',').map(item => item.trim().toLowerCase()).filter(Boolean))]
  return {
    ...draft, name: draft.name.trim(), issuer: draft.issuer.trim(), annualFee: Number(draft.annualFee),
    benefits: draft.benefits.map(benefit => {
      const lounge = benefit.category === 'lounge_visit'
      const totalUnits = lounge ? Number(benefit.totalUnits) : 1
      const unitValueEquivalent = lounge ? Number(benefit.unitValueEquivalent) : 1
      return {
        benefitId: benefit.benefitId, title: benefit.title.trim(), category: benefit.category, resetPeriod: benefit.resetPeriod,
        description: benefit.description.trim(), instructions: benefit.instructions.trim(), totalUnits, unitValueEquivalent,
        dollarValueCap: lounge ? totalUnits * unitValueEquivalent : Number(benefit.dollarValueCap),
        matchingCriteria: {
          merchantKeywords: split(benefit.merchantKeywords), mccCodes: split(benefit.mccCodes),
          eligibleCategories: split(benefit.eligibleCategories), minTransactionAmount: Number(benefit.minTransactionAmount),
        },
      }
    }),
  }
}

export function AdminCatalog({ api }) {
  const catalog = useList(api, '/admin/cards')
  const [editing, setEditing] = useState(null)
  const [archiving, setArchiving] = useState(null)
  const [notice, setNotice] = useState('')

  function updateCatalog(data, message) {
    catalog.setData(rows => rows.some(row => row._id === data._id)
      ? rows.map(row => row._id === data._id ? data : row)
      : [...rows, data].sort((a, b) => a.name.localeCompare(b.name)))
    setEditing(null)
    setArchiving(null)
    setNotice(message)
  }

  return <div className="space-y-5">
    <PageHeading title="Admin catalog" action={<button className="button primary" disabled={!catalog.data} onClick={() => setEditing({})}>
      <Plus size={18} aria-hidden="true" /> Add catalog card
    </button>}>Manage the card templates and matching rules used across ValueLens.</PageHeading>
    <RequestState {...catalog} fallback="The admin catalog couldn’t be loaded." />
    {notice && <p className="text-sm text-brand" role="status">{notice}</p>}
    {catalog.data?.length === 0 && <EmptyState icon={Archive} title="The catalog is empty">Add a card template to open enrollment.</EmptyState>}
    {!!catalog.data?.length && <ul className="surface divide-y divide-line">
      {catalog.data.map(card => <li key={card._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{card.name}</h2>
            {card.archived && <span className="tag">Archived</span>}
          </div>
          <p className="mt-1 text-xs text-muted">{card.issuer} · {usd(card.annualFee)} annual fee · {card.benefits?.length || 0} {card.benefits?.length === 1 ? 'benefit' : 'benefits'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button" aria-label={'Edit ' + card.name} onClick={() => setEditing(card)}>
            <Pencil size={15} aria-hidden="true" /> Edit
          </button>
          <button type="button" className="button" aria-label={(card.archived ? 'Restore ' : 'Archive ') + card.name} onClick={() => setArchiving(card)}>
            <Archive size={15} aria-hidden="true" /> {card.archived ? 'Restore' : 'Archive'}
          </button>
        </div>
      </li>)}
    </ul>}
    {editing && <CatalogEditor card={editing} api={api} onClose={() => setEditing(null)} onSaved={updateCatalog} />}
    {archiving && <ArchiveCard card={archiving} api={api} onClose={() => setArchiving(null)} onSaved={updateCatalog} />}
  </div>
}

function CatalogEditor({ card, api, onClose, onSaved }) {
  const [draft, setDraft] = useState(() => initialDraft(card))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const existing = new Set(card.benefits?.map(benefit => benefit.benefitId))
  const change = key => event => {
    const value = event.target.value
    setDraft(current => ({ ...current, [key]: value }))
  }
  function updateBenefit(id, key, value) {
    setDraft(current => ({ ...current, benefits: current.benefits.map(row => row.benefitId === id ? { ...row, [key]: value } : row) }))
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const path = '/admin/cards' + (card._id ? '/' + encodeURIComponent(card._id) : '')
      const result = await api(path, { method: card._id ? 'PUT' : 'POST', body: cardPayload(draft) })
      if (result?.success !== true || !result.data?._id) throw new ApiError('invalid-response')
      onSaved(result.data, card._id ? 'Catalog card updated.' : 'Catalog card added.')
    } catch (error) {
      setError(errorMessage(error, 'The catalog card couldn’t be saved. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={card._id ? 'Edit catalog card' : 'Add catalog card'} wide busy={busy} onClose={onClose}>
    <form className="space-y-5" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field">Card name<input value={draft.name} onChange={change('name')} maxLength={100} required /></label>
        <label className="field">Issuer<input value={draft.issuer} onChange={change('issuer')} maxLength={100} required /></label>
        <SelectField id="card-network" label="Network" values={Object.fromEntries(networks.map(network => [network, network]))}
          value={draft.network} onChange={change('network')} />
        <SelectField id="card-tier" label="Tier" values={tiers} value={draft.tier} onChange={change('tier')} />
        <label className="field">Annual fee (USD)
          <input value={draft.annualFee} onChange={change('annualFee')} type="number" min="0" step="0.01" required />
        </label>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap justify-between gap-2">
          <h3 className="font-semibold">Benefits</h3>
          <button type="button" className="button" onClick={() =>
            setDraft(current => ({ ...current, benefits: [...current.benefits, newBenefit()] }))}>
            <Plus size={16} aria-hidden="true" /> Add benefit
          </button>
        </div>
        {draft.benefits.map(benefit => <BenefitFields key={benefit.benefitId} benefit={benefit}
          onChange={(key, value) => updateBenefit(benefit.benefitId, key, value)}
          onRemove={() => setDraft(current => ({
            ...current, benefits: current.benefits.filter(row => row.benefitId !== benefit.benefitId),
          }))} />)}
      </div>
      {[...existing].some(id => !draft.benefits.some(benefit => benefit.benefitId === id)) && <label className="flex items-start gap-2 rounded-lg bg-canvas p-3 text-sm text-muted"><input type="checkbox" required className="mt-1" /> Apply the removed benefits to this catalog card and its enrolled portfolios. Historical ledger records stay recorded.</label>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save catalog card'}</button>
      </div>
    </form>
  </Modal>
}

function SelectField({ id, label, value, values, onChange }) {
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={onChange}>
      {Object.entries(values).map(([key, text]) => <option value={key} key={key}>{text}</option>)}
    </select>
  </div>
}

function BenefitFields({ benefit, onChange, onRemove }) {
  const change = field => event => onChange(field, event.target.value)
  const lounge = benefit.category === 'lounge_visit'
  const id = benefit.benefitId
  const capLabel = benefit.category === 'protection_coverage' ? 'Coverage limit (USD)' :
    benefit.resetPeriod === 'monthly' ? 'Total annual credit (USD)' : 'Cycle cap (USD)'
  return <fieldset className="grid gap-3 rounded-xl border border-line p-4">
    <legend className="px-1 text-sm font-semibold">{benefit.title || 'New benefit'}</legend>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="field sm:col-span-2">Benefit title<input value={benefit.title} onChange={change('title')} maxLength={120} required /></label>
      <SelectField id={id + '-category'} label="Benefit category" values={categories} value={benefit.category} onChange={change('category')} />
      <SelectField id={id + '-reset'} label="Reset schedule" values={resets} value={benefit.resetPeriod} onChange={change('resetPeriod')} />
      {lounge ? <>
        <label className="field">Visits per cycle<input value={benefit.totalUnits} onChange={change('totalUnits')} type="number" min="1" step="1" required /></label>
        <label className="field">Value per visit (USD)
          <input value={benefit.unitValueEquivalent} onChange={change('unitValueEquivalent')} type="number" min="0.01" step="0.01" required />
        </label>
      </> : <label className="field">{capLabel}
        <input value={benefit.dollarValueCap} onChange={change('dollarValueCap')} type="number" min="0" step="0.01" required />
      </label>}
      <label className="field sm:col-span-2">Description
        <input value={benefit.description} onChange={change('description')} maxLength={350} />
      </label>
      <label className="field sm:col-span-2">Redemption instructions
        <input value={benefit.instructions} onChange={change('instructions')} maxLength={350} />
      </label>
    </div>
    <details className="rounded-lg bg-canvas p-3">
      <summary className="w-fit cursor-pointer text-sm font-semibold text-brand">Transaction matching rules</summary>
      <p className="mt-2 text-xs text-muted">Separate keywords, codes, and transaction categories with commas.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="field">Merchant keywords<input value={benefit.merchantKeywords} onChange={change('merchantKeywords')} maxLength={350} /></label>
        <label className="field">Merchant category codes<input value={benefit.mccCodes} onChange={change('mccCodes')} maxLength={350} /></label>
        <label className="field">Eligible transaction categories<input value={benefit.eligibleCategories} onChange={change('eligibleCategories')} placeholder="dining, travel" maxLength={350} /></label>
        <label className="field">Minimum purchase (USD)
          <input value={benefit.minTransactionAmount} onChange={change('minTransactionAmount')} type="number" min="0" step="0.01" />
        </label>
      </div>
    </details>
    {onRemove && <button type="button" className="text-link w-fit text-sm" onClick={onRemove} aria-label={'Remove benefit ' + (benefit.title || 'New benefit')}>Remove benefit</button>}
  </fieldset>
}

function ArchiveCard({ card, api, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const archived = !card.archived

  async function update() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/admin/cards/' + encodeURIComponent(card._id) + '/archive', { method: 'PATCH', body: { archived } })
      if (result?.success !== true || !result.data?._id) throw new ApiError('invalid-response')
      onSaved(result.data, archived ? 'Catalog card archived.' : 'Catalog card restored.')
    } catch (error) {
      setError(errorMessage(error, 'The catalog status couldn’t be updated. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={archived ? 'Archive this catalog card?' : 'Restore this catalog card?'} busy={busy} onClose={onClose}>
    <p className="text-sm text-muted">{card.name} {archived
      ? 'will be hidden from new enrollments. People who already track it can continue using it.'
      : 'will be available for enrollment again.'}</p>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    <div className="modal-actions">
      <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="button" className="button primary" disabled={busy} onClick={update}>
        {busy ? 'Saving…' : archived ? 'Archive card' : 'Restore card'}
      </button>
    </div>
  </Modal>
}
