import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Gift, Plane } from 'lucide-react'
import { EmptyState, PageHeading, RequestState, useResource } from '../components/ui.jsx'
import { currencyFormatter } from '../dashboard/metrics.js'
import { ApiError, errorMessage, listData } from '../services/api.js'
import { benefitImage } from '../services/rewardImages.js'

const resetDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function selectBenefits(result) {
  return { currency: result?.currency, cards: listData(result) }
}

export function Benefits({ api }) {
  const portfolio = useResource(api, '/benefits', selectBenefits)
  const money = currencyFormatter(portfolio.data?.currency, { omitTrailingZeros: false })
  return <div className="space-y-5">
    <PageHeading title="Benefits" action={<Link to="/claims" className="button">Explore demo claims <ArrowRight size={16} aria-hidden="true" /></Link>}>
      See what’s left on each card and when credits and passes reset.
    </PageHeading>
    <RequestState {...portfolio} fallback="Your benefits couldn’t be loaded." />
    {portfolio.data?.cards.length === 0 && <EmptyState icon={Gift} title="No cards to track"
      action={<Link className="button primary" to="/cards">Go to my cards</Link>}>
      Add a card to see its credits, lounge access, and coverage.
    </EmptyState>}
    {portfolio.data?.cards.map(card => <section key={card.id} className="surface">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-5 py-4">
        <h2 className="font-semibold">{card.name}</h2>
        {card.lastFour && <span className="text-xs tracking-widest text-muted">•••• {card.lastFour}</span>}
      </header>
      {card.benefits.length === 0 && <p className="px-5 py-4 text-sm text-muted">This card has no benefits in the catalog.</p>}
      <ul className="divide-y divide-line">
        {card.benefits.map(benefit => <li key={benefit.id}>
          <Benefit cardId={card.id} benefit={benefit} money={money} api={api} onRecorded={usage => {
            portfolio.setData(current => ({ ...current, cards: current.cards.map(group => group.id !== card.id ? group : {
              ...group, benefits: group.benefits.map(row => row.id === benefit.id ? { ...row, ...usage } : row),
            }) }))
          }} />
        </li>)}
      </ul>
    </section>)}
  </div>
}

function Benefit({ cardId, benefit, money, api, onRecorded }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(null)
  const lounge = benefit.units === 'passes'
  const coverage = benefit.units === 'coverage'
  const available = lounge ? benefit.remaining + ' of ' + benefit.total + ' visits left' :
    coverage ? money(benefit.used) + ' covered' : money(benefit.remaining) + ' remaining'

  async function record() {
    if (pending.current?.busy) return
    const requestId = pending.current?.requestId || crypto.randomUUID()
    pending.current = { requestId, busy: true }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const route = '/benefits/' + encodeURIComponent(cardId) + '/' + encodeURIComponent(benefit.id) + '/visits'
      const result = await api(route, { method: 'POST', body: { requestId } })
      if (result?.success !== true || !Number.isInteger(result.remaining)) throw new ApiError('invalid-response')
      pending.current = null
      onRecorded({ used: result.used, remaining: result.remaining })
      setNotice('Lounge visit recorded.')
    } catch (error) {
      pending.current = { requestId, busy: false }
      setError(errorMessage(error, 'The visit couldn’t be recorded. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <article className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,17rem)]">
    <div className="flex min-w-0 items-start gap-3 sm:gap-4">
      <img className="benefit-photo" src={benefitImage(benefit.category)} width={112} height={80} alt="" loading="lazy" decoding="async" />
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">{benefit.title}</h3>
        {benefit.description && <p className="mt-1 text-sm leading-relaxed text-muted">{benefit.description}</p>}
        {benefit.instructions && <details className="mt-2 text-sm">
          <summary className="w-fit cursor-pointer font-semibold text-brand">How to use it</summary>
          <p className="mt-1.5 text-muted">{benefit.instructions}</p>
        </details>}
      </div>
    </div>
    <div className="space-y-2">
      <p className="text-sm font-semibold tabular-nums">{available}</p>
      <p className="text-xs text-muted">{coverage ? benefit.items + ' active purchases · Rolling 90 days' :
        `Resets ${resetDate.format(new Date(benefit.resetsAt))} (UTC)`}</p>
      {benefit.total > 0 && <progress className="benefit-progress" aria-label={benefit.title + ' usage'}
        value={benefit.used} max={benefit.total} />}
      {!lounge && <p className="text-xs text-muted">{coverage ? money(benefit.total) + ' coverage limit' :
        `${money(benefit.used)} used of ${money(benefit.total)}`}</p>}
      {lounge && <button type="button" className="button mt-1" disabled={busy || benefit.remaining <= 0} onClick={record}>
        <Plane size={16} aria-hidden="true" />{busy ? 'Recording…' : 'Record a lounge visit'}
      </button>}
      {notice && <p className="text-xs text-brand" role="status">{notice}</p>}
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
    </div>
  </article>
}
