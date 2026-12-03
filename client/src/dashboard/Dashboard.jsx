import { Link } from 'react-router-dom'
import { ArrowRight, ChartNoAxesCombined, Check, CircleDollarSign, CreditCard, Gift } from 'lucide-react'
import { EmptyState, PageHeading } from '../components/ui.jsx'
import { BenefitBreakdown, BenefitPieChart, CategoryBarChart, MonthlyLineChart } from './BenefitCharts.jsx'
import { IssuerInsights, PortfolioReturn } from './IssuerInsights.jsx'
import { currencyFormatter, percent, usableCategories, usableMonths, utilization } from './metrics.js'

const resetLabels = {
  monthly: 'Monthly', quarterly: 'Quarterly', calendar_year: 'Calendar year', card_anniversary: 'Card anniversary',
}

function SummaryCard({ label, value, icon: Icon, highlighted }) {
  return <div className={'summary-card ' + (highlighted ? 'summary-highlight' : '')}>
    <span className="summary-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
    <h2 className="text-sm font-medium text-muted">{label}</h2>
    <p className="summary-value">{value}</p>
  </div>
}

function GettingStarted({ setup }) {
  const steps = [
    { label: 'Add a card', description: 'Choose a card from the catalog to see its perks.', done: setup.hasCard, href: '/cards', action: 'Go to my cards' },
    { label: 'Import a statement', description: 'Upload a CSV or add your first purchase.', done: setup.hasTransactions, href: '/transactions', action: 'Go to transactions' },
    { label: 'Explore your benefits', description: 'Check remaining credits, lounge visits, and reset dates.', href: '/benefits', action: 'View benefits' },
  ]
  return <section className="surface p-5 sm:p-6" aria-label="Getting started">
    <h2 className="font-semibold">{setup.hasCard ? 'Finish setting up your portfolio' : 'No benefit data yet'}</h2>
    <ol className="mt-3 divide-y divide-line">
      {steps.map(({ label, description, done, href, action }) => <li key={label} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div>
          <p className="text-sm font-semibold">{label}</p>
          <p className="mt-1 text-xs text-muted">{description}</p>
        </div>
        {done ? <span className="tag tag-brand"><Check size={14} aria-hidden="true" /> Done</span> :
          <Link to={href} className="text-link text-sm">{action} <span aria-hidden="true">→</span></Link>}
      </li>)}
    </ol>
  </section>
}

function BenefitInsights({ benefits, money, computedAt, showRecommendations }) {
  const computed = computedAt ? new Date(computedAt) : null
  const daysLeft = computed && Number.isFinite(computed.getTime()) ?
    new Date(Date.UTC(computed.getUTCFullYear(), computed.getUTCMonth() + 1, 0)).getUTCDate() - computed.getUTCDate() : null

  return <section className="surface">
    <div className="benefit-heading">
      <div><h2 className="font-semibold">Top unclaimed benefits</h2>
        <p className="mt-1 text-sm text-muted">Your highest-value unused benefits.</p></div>
      {showRecommendations && <Link className="text-link flex w-fit items-center gap-1.5 text-sm" to="/recommendations">
        View recommendations <ArrowRight size={16} aria-hidden="true" />
      </Link>}
    </div>
    {benefits?.length ? <ul className="divide-y divide-line border-t border-line">
      {benefits.map((benefit, index) => {
        const urgent = benefit.resetPeriod === 'monthly' && daysLeft !== null && daysLeft <= 10
        return <li key={benefit.userCardId && benefit.benefitId ? benefit.userCardId + ':' + benefit.benefitId : index}
          className="benefit-row">
          <div>
            <p className="text-sm font-semibold">{benefit.title}</p>
            <p className="mt-1 text-xs text-muted">{[benefit.cardName, resetLabels[benefit.resetPeriod]].filter(Boolean).join(' · ')}</p>
            {benefit.instructions && <details className="mt-2 text-xs">
              <summary className="w-fit cursor-pointer font-semibold text-brand">How to use it</summary>
              <p className="mt-1.5 max-w-xl leading-relaxed text-muted">{benefit.instructions}</p>
            </details>}
          </div>
          <div className="grid justify-items-end gap-1.5">
            <p className="font-semibold tabular-nums">{money(benefit.unclaimed)}</p>
            {urgent && <span className="tag tag-amber">{daysLeft ? `${daysLeft}d left` : 'Ends today'}</span>}
          </div>
        </li>
      })}
    </ul> : <p className="border-t border-line px-5 py-5 text-sm text-muted">No unused benefits to show.</p>}
  </section>
}

export function Dashboard({ data, status = 'ready', name, demo = false, error, onRetry, onSignIn, addCardLink, profileLink, issuer, onIssuerRetry }) {
  const money = currencyFormatter(data?.currency)
  const summary = data?.summary
  const rate = summary?.overallUtilizationPercentage ?? utilization(summary)
  const categories = usableCategories(data?.categories)
  const months = usableMonths(data?.months)
  const ready = status === 'ready' && Boolean(data)
  const setup = data?.setup
  const showSetup = addCardLink && setup && (!setup.hasCard || !setup.hasTransactions)

  return <div className="space-y-5">
    {demo && <p className="tag tag-brand" role="status">Demo data</p>}
    <PageHeading title={name ? 'Welcome, ' + name : 'Benefit overview'} action={ready && data.currency &&
      <span className="reporting-currency">
        Reporting currency <strong>{data.currency}</strong>
        {profileLink && <Link className="text-link ml-1" to={profileLink}>Change</Link>}
      </span>}>
      {ready && data.card?.name ?
        [data.card.issuer, data.card.name, data.card.lastFour && '•••• ' + data.card.lastFour].filter(Boolean).join(' · ') :
        'See how much of your card benefit value you’ve used and what’s still available.'}
    </PageHeading>
    {showSetup && <GettingStarted setup={setup} />}
    {ready ? <>
      <details className="surface px-5 py-4 text-sm">
        <summary className="cursor-pointer font-semibold text-brand">How these estimates are calculated</summary>
        <p className="mt-3 max-w-3xl leading-relaxed text-muted">Your activity is matched against sample card catalog rules. Total benefit value combines statement credit limits, estimated lounge visit value, and protection coverage limits. Used value reflects matched credits, recorded lounge visits, and eligible protected purchases. Coverage limits and unused perks are estimates.</p>
        <p className="mt-2 max-w-3xl leading-relaxed text-muted">A purchase amount is spending. Only its eligible benefit value contributes to utilization. Bank confirmation and current issuer terms determine your actual entitlement.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full max-w-2xl text-left text-xs">
            <caption className="sr-only">Sources of the dashboard benefit estimates</caption>
            <thead><tr className="border-b border-line"><th className="py-2 font-medium text-muted">Benefit source</th><th className="px-3 py-2 text-right font-medium text-muted">Used value</th><th className="py-2 text-right font-medium text-muted">Unused value</th></tr></thead>
            <tbody>{categories.map(category => <tr className="border-b border-line last:border-0" key={category.name}><th className="py-2 font-medium">{category.name}</th><td className="px-3 py-2 text-right tabular-nums">{money(category.claimed)}</td><td className="py-2 text-right tabular-nums">{money(category.unclaimed)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">All amounts use {data.currency}. {addCardLink && <Link to="/transactions" className="text-link">Review your transaction matches →</Link>}</p>
      </details>
      <section aria-label="Benefit summary" className="summary-grid">
        <SummaryCard label="Total benefit value" value={money(summary?.totalEntitledValue)} icon={Gift} />
        <SummaryCard label="Claimed value" value={money(summary?.totalClaimedValue)} icon={Check} />
        <SummaryCard label="Unclaimed value" value={money(summary?.totalUnclaimedValue)} icon={CircleDollarSign} highlighted />
        <SummaryCard label="Utilization rate" value={percent(rate)} icon={ChartNoAxesCombined} />
      </section>
      <PortfolioReturn summary={summary} money={money} />
      <section aria-label="Utilization over time" className="overview-charts">
        <MonthlyLineChart months={months} />
        <BenefitPieChart summary={summary} rate={rate} money={money} />
      </section>
      <BenefitInsights benefits={data.topBenefits} money={money} computedAt={data.computedAt} showRecommendations={!!addCardLink} />
      <section aria-label="Utilization by category" className="overview-charts">
        <CategoryBarChart categories={categories} money={money} />
        <BenefitBreakdown categories={categories} money={money} />
      </section>
      {issuer && <IssuerInsights request={issuer} money={money} onRetry={onIssuerRetry} />}
    </> : status === 'empty' ? !showSetup && <EmptyState icon={CreditCard} title="No benefit data yet"
      action={addCardLink && <Link className="button primary" to={addCardLink}>Go to my cards <ArrowRight size={16} aria-hidden="true" /></Link>}>
      Your benefit activity will appear here when you add eligible cards to your portfolio.
    </EmptyState> : <section className="surface p-5" role={status === 'loading' ? 'status' : 'alert'} aria-busy={status === 'loading'}>
      {status === 'loading' ? <p className="text-sm text-muted">Loading benefit data…</p> : status === 'unauthorized' ? <>
        <h2 className="font-semibold">Sign in to see your benefits</h2>
        {onSignIn && <button className="button primary mt-3" onClick={onSignIn}>Sign in</button>}
      </> : <>
        <h2 className="font-semibold">Benefit data is unavailable</h2>
        <p className="mt-2 text-sm text-muted">{error === 'network' ? 'The analytics service could not be reached.' :
          error === 'invalid-response' ? 'The analytics service returned incomplete or inconsistent data.' : 'The analytics service could not complete your request.'}</p>
        {onRetry && <button className="button mt-3" onClick={onRetry}>Try again</button>}
      </>}
    </section>}
  </div>
}
