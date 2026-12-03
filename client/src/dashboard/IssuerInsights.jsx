import { percent } from './metrics.js'

const labels = {
  dining: 'Dining', travel: 'Travel', hotels: 'Hotels', entertainment: 'Entertainment',
  lounges: 'Lounges', retail: 'Retail', purchaseProtection: 'Purchase protection',
}

function Metric({ label, value }) {
  return <div>
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="mt-1 break-words text-lg font-semibold tabular-nums">{value}</dd>
  </div>
}

export function PortfolioReturn({ summary, money }) {
  if (!Number.isFinite(summary?.totalAnnualFees) && !Number.isFinite(summary?.netPortfolioValue)) return null

  return <section aria-labelledby="portfolio-return" className="surface flex flex-wrap items-center justify-between gap-4 p-5">
    <div>
      <h2 id="portfolio-return" className="font-semibold">Portfolio return</h2>
      <p className="mt-1 text-sm text-muted">Claimed benefit value minus annual fees.</p>
    </div>
    <dl className="flex flex-wrap gap-x-8 gap-y-3">
      <Metric label="Annual fees" value={money(summary.totalAnnualFees)} />
      <Metric label="Net portfolio value" value={money(summary.netPortfolioValue)} />
    </dl>
    {typeof summary.isNetPositiveROI === 'boolean' && <span className={'tag ' + (summary.isNetPositiveROI ? 'tag-brand' : 'tag-amber')}>
      {summary.isNetPositiveROI ? (summary.netPortfolioValue === 0 ? 'Break-even' : 'Net positive') : 'Below break-even'}
    </span>}
  </section>
}

export function IssuerInsights({ request, money, onRetry }) {
  const data = request.data

  return <section aria-labelledby="issuer-insights" className="surface space-y-5 p-5 sm:p-6">
    <h2 id="issuer-insights" className="font-semibold">Card ROI &amp; issuer insights</h2>
    {request.status === 'loading' && <p className="text-sm text-muted" role="status">Loading issuer insights…</p>}
    {request.status === 'error' && <div role="alert">
      <p className="text-sm text-muted">Issuer insights are unavailable.</p>
      <button type="button" className="button mt-3" onClick={onRetry}>Retry issuer insights</button>
    </div>}
    {data && <>
      <div>
        <h3 className="mb-3 text-sm font-semibold">Annual-fee payback by card</h3>
        {data.cardRoiBreakdown.length ? <ul className="grid gap-3 xl:grid-cols-2">
          {data.cardRoiBreakdown.map(card => <li key={card.userCardId} className="min-w-0 rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h4 className="break-words text-sm font-semibold">{card.cardName}{card.lastFour && <span className="ml-2 font-normal text-muted">•••• {card.lastFour}</span>}</h4>
              <span className={'tag ' + (card.status === 'net_positive' ? 'tag-brand' : 'tag-amber')}>
                {card.status === 'net_positive' ? (card.netValue === 0 ? 'Break-even' : 'Net positive') : 'At risk'}
              </span>
            </div>
            <dl className="my-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Metric label="Annual fee" value={money(card.annualFee)} />
              <Metric label="Claimed" value={money(card.claimed)} />
              <Metric label="Net value" value={money(card.netValue)} />
            </dl>
            <label className="block text-xs text-muted">
              <span className="flex justify-between gap-2"><span>Break-even progress</span><strong>{percent(card.breakevenProgressPct)}</strong></span>
              <progress className="mt-1 h-2 w-full accent-brand" max="100" value={card.breakevenProgressPct} />
            </label>
          </li>)}
        </ul> : <p className="text-sm text-muted">No enrolled cards to compare.</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line p-4">
          <h3 className="mb-3 text-sm font-semibold">Cross-card optimization</h3>
          <dl className="flex flex-wrap gap-x-6 gap-y-3">
            <Metric label="Missed opportunities" value={data.crossCardOptimization.missedOpportunityCount} />
            <Metric label="Potential missed value" value={money(data.crossCardOptimization.missedOptimizationValue)} />
          </dl>
        </section>
        <section className="rounded-xl border border-line p-4">
          <h3 className="mb-3 text-sm font-semibold">Nudge engagement</h3>
          <dl className="flex flex-wrap gap-x-6 gap-y-3">
            <Metric label="Engagement rate" value={percent(data.nudgeEngagement.engagementRatePct)} />
            <Metric label="Redemption rate" value={percent(data.nudgeEngagement.redemptionRatePct)} />
            <Metric label="Recovered value" value={money(data.nudgeEngagement.recoveredValue)} />
          </dl>
        </section>
      </div>
      <section>
        <h3 className="mb-2 text-sm font-semibold">Unclaimed value by category</h3>
        {data.categoryGaps.length ? <dl className="divide-y divide-line">
          {data.categoryGaps.map(gap => <div key={gap.category} className="flex justify-between gap-3 py-2 text-sm">
            <dt>{labels[gap.category] || gap.category}</dt>
            <dd className="font-semibold tabular-nums">{money(gap.unclaimed)}</dd>
          </div>)}
        </dl> : <p className="text-sm text-muted">No category gaps to display.</p>}
      </section>
    </>}
  </section>
}
