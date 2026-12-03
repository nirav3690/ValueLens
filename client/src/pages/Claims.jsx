import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Gift, Hotel, Laptop, Plane, ReceiptText, TrainFront, Utensils, Wallet } from 'lucide-react'
import { Modal, PageHeading, RequestState, useResource } from '../components/ui.jsx'
import { currencyFormatter } from '../dashboard/metrics.js'
import { ApiError, errorMessage } from '../services/api.js'
import { offerImage } from '../services/rewardImages.js'

const filters = [
  ['all', 'All offers'], ['travel', 'Travel'], ['subscriptions', 'Subscriptions'],
  ['gift-cards', 'Gift cards'], ['dining', 'Dining'], ['cashback', 'Cashback'],
]
const offerIcons = { flight: Plane, train: TrainFront, hotel: Hotel, streaming: Laptop, shopping: Gift, dining: Utensils, delivery: Utensils, cashback: Wallet }
const number = new Intl.NumberFormat()
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const points = value => number.format(value) + ' pts'

function readWallet(result) {
  if (result?.success !== true || !Array.isArray(result.history) || !Array.isArray(result.sources) ||
    ![result.pointsBalance, result.pointsUsed, result.pointsFromCredits].every(Number.isFinite)) {
    throw new ApiError('invalid-response')
  }
  return result
}

function selectClaims(result) {
  const wallet = readWallet(result)
  if (!Array.isArray(wallet.offers)) throw new ApiError('invalid-response')
  return wallet
}

export function Claims({ api }) {
  const rewards = useResource(api, '/rewards', selectClaims)
  const [filter, setFilter] = useState('all')
  const [selected, selectOffer] = useState(null)
  const [notice, setNotice] = useState('')
  const wallet = rewards.data
  const money = currencyFormatter(wallet?.currency, { omitTrailingZeros: false })
  const offers = wallet?.offers.filter(offer => filter === 'all' || offer.category === filter) ?? []

  return <div className="space-y-5">
    <PageHeading title="Claims" action={<Link to="/benefits" className="button">View card benefits <ArrowRight size={16} aria-hidden="true" /></Link>}>
      Explore sample redemptions for travel, subscriptions, gifts, dining, and cashback.
    </PageHeading>
    <RequestState {...rewards} fallback="Your demo rewards couldn’t be loaded." />
    {wallet && <>
      <section className="surface border-tint-strong bg-tint p-4 sm:p-6" aria-label="Demo rewards balance">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-brand">Available demo points</p>
            <p className="text-3xl font-semibold tracking-tight tabular-nums" data-testid="claim-balance">{points(wallet.pointsBalance)}</p>
          </div>
          <dl className="flex flex-wrap gap-5 text-sm">
            <div><dt className="text-muted">From unused credits</dt><dd className="mt-1 font-semibold">{points(wallet.pointsFromCredits)}</dd></div>
            <div><dt className="text-muted">Claimed so far</dt><dd className="mt-1 font-semibold">{points(wallet.pointsUsed)}</dd></div>
          </dl>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Each US dollar in unused statement credits represents {number.format(wallet.pointsPerDollar)} demo points. All offers and payouts are simulated.
        </p>
        {wallet.sources.length > 0 ? <details className="mt-3 text-sm">
          <summary className="w-fit cursor-pointer font-semibold text-brand">See points by card</summary>
          <ul className="mt-2 space-y-1 text-muted">
            {wallet.sources.map(source => <li key={source.id} className="flex flex-wrap justify-between gap-2">
              <span>{source.name}</span><span className="tabular-nums">{points(source.points)}</span>
            </li>)}
          </ul>
        </details> : <p className="mt-3 text-sm"><Link to="/cards" className="text-link">Go to my cards</Link> to add a card with statement credits.</p>}
      </section>
      {notice && <p className="text-sm font-medium text-brand" role="status">{notice}</p>}
      <section className="space-y-3" aria-labelledby="offers-heading">
        <h2 className="font-semibold" id="offers-heading">Reward offers</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Offer categories">
          {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value}
            className={'button ' + (filter === value ? 'primary' : '')} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {offers.map(offer => {
            const Icon = offerIcons[offer.id] || Gift
            const shortfall = Math.max(0, offer.points - wallet.pointsBalance)
            return <li key={offer.id} className="surface flex flex-col overflow-hidden">
              <img className="offer-photo" src={offerImage(offer.id)} width={768} height={512} alt="" loading="lazy" decoding="async" />
              <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
                <div className="flex-1">
                  <h3 className="flex items-start gap-2 font-semibold"><Icon size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />{offer.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{offer.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-sm">
                  <strong className="tabular-nums">{points(offer.points)}</strong>
                  <span className="text-muted">{money(offer.value)} demo value</span>
                </div>
                <button type="button" className="button w-fit" disabled={shortfall > 0}
                  aria-label={shortfall ? undefined : 'Claim ' + offer.title} onClick={() => selectOffer(offer)}>
                  {shortfall ? 'Need ' + points(shortfall) + ' more' : 'Claim offer'}
                </button>
              </div>
            </li>
          })}
        </ul>
      </section>
      <section className="surface" aria-labelledby="claims-history">
        <h2 className="border-b border-line px-4 py-3.5 font-semibold sm:px-5" id="claims-history">Recent claims</h2>
        {wallet.history.length === 0 ? <p className="px-4 py-4 text-sm text-muted sm:px-5">Your simulated redemptions will appear here.</p> :
          <ul className="divide-y divide-line">
            {wallet.history.map(receipt => <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
              <div className="flex items-start gap-3">
                <ReceiptText size={17} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">{receipt.title}</p>
                  {receipt.status === 'reversed' && <p className="mt-1 text-xs text-brand">Reversed · Demo points returned</p>}
                  <p className="mt-1 text-xs text-muted">{date.format(new Date(receipt.claimedAt))} · Ref {receipt.id.slice(0, 8).toUpperCase()}</p>
                </div>
              </div>
              <p className="text-sm tabular-nums text-muted">{points(receipt.points)} · {currencyFormatter(receipt.currency, { omitTrailingZeros: false })(receipt.value)}</p>
            </li>)}
          </ul>}
      </section>
    </>}
    {selected && wallet && <ClaimOffer api={api} offer={selected} money={money} balance={wallet.pointsBalance}
      onClose={() => selectOffer(null)} onSync={rewards.setData} onClaimed={result => {
        rewards.setData(current => ({ ...current, ...result }))
        selectOffer(null)
        setNotice(`${result.receipt.title} claimed. ${points(result.pointsBalance)} available.`)
      }} />}
  </div>
}

function ClaimOffer({ api, offer, money, balance, onClose, onSync, onClaimed }) {
  const [requestId] = useState(() => crypto.randomUUID())
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || offer.points > balance) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const result = readWallet(await api('/rewards/claims', { method: 'POST', body: { offerId: offer.id, requestId } }))
      if (!result.receipt?.id) throw new ApiError('invalid-response')
      onClaimed(result)
    } catch (error) {
      if (error.status === 409) {
        const wallet = await api('/rewards').then(selectClaims).catch(() => null)
        if (wallet) onSync(wallet)
      }
      setError(errorMessage(error, 'Your demo claim couldn’t be completed. Try again.'))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <Modal title="Confirm demo claim" busy={busy} onClose={onClose}>
    <form onSubmit={submit}>
      <p className="font-semibold">{offer.title}</p>
      <p className="mt-1 text-sm text-muted">Exchange {points(offer.points)} for {money(offer.value)} in simulated value.</p>
      <p className="mt-3 text-sm text-muted">Balance after claim: {points(Math.max(0, balance - offer.points))}</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="button primary" disabled={busy || offer.points > balance}>{busy ? 'Claiming…' : 'Confirm claim'}</button>
      </div>
    </form>
  </Modal>
}
