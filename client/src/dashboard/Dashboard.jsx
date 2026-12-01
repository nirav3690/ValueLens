import { useEffect, useState } from 'react'
import { BenefitBreakdown, BenefitPieChart, CategoryBarChart, MonthlyLineChart } from './BenefitCharts.jsx'
import { currencyFormatter, percent, usableCategories, usableMonths, utilization } from './metrics.js'

const sections = [
  ['overview', 'Overview', '◫'],
  ['card', 'My card', '▤'],
  ['benefits', 'Benefits', '◇'],
  ['analytics', 'Analytics', '⌁'],
  ['recommendations', 'Recommendations', '✧'],
]

function DashboardNavigation() {
  const currentSection = () => window.location.hash.slice(1) || 'overview'
  const [active, setActive] = useState(currentSection)
  useEffect(() => {
    const sync = () => setActive(currentSection())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  return <aside className="flex flex-col bg-[#102532] px-4 py-5 text-white lg:sticky lg:top-0 lg:h-dvh lg:px-5 lg:py-7">
    <a href="#overview" className="flex w-fit items-center gap-3 rounded-md pl-1">
      <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-[#b9e7d0] text-xl font-black text-[#113d37]">V</span>
      <span className="text-lg font-semibold tracking-tight">ValueLens</span>
    </a>
    <nav aria-label="Dashboard" className="mt-4 flex flex-wrap gap-1.5 lg:mt-12 lg:flex-col">
      {sections.map(([id, title, mark]) => <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}
        className={'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium lg:px-3 lg:py-2.5 ' + (active === id ? 'bg-[#264c53] text-white' : 'text-[#d3e2e4] hover:bg-white/10')}>
        <span aria-hidden="true" className="w-4 text-center text-lg leading-none text-[#a6d9c8]">{mark}</span>{title}
      </a>)}
    </nav>
  </aside>
}

function DashboardHeader({ name, hasInsights }) {
  return <header className="flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3.5 sm:px-7 lg:px-8">
    <p className="text-sm font-semibold">Benefit dashboard</p>
    <div className="flex min-w-0 items-center gap-3 sm:gap-4">
      <a href="#recommendations" title="View benefit insights" className="relative grid size-9 shrink-0 place-items-center rounded-full border border-line text-brand hover:bg-emerald-50">
        <span className="sr-only">View benefit insights</span>
        <span aria-hidden="true" className="relative h-3 w-2.5 rounded-t-full border border-current after:absolute after:-bottom-1 after:left-[2px] after:w-1 after:border-b" />
        {hasInsights && <span aria-hidden="true" className="absolute right-1 top-1 size-1.5 rounded-full bg-brand" />}
      </a>
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#dcefe7] text-sm font-semibold text-brand">{name?.trim().charAt(0).toUpperCase() || 'U'}</span>
        <span className="truncate text-sm font-medium">{name || 'Your account'}</span>
      </div>
    </div>
  </header>
}

function SelectedCard({ card }) {
  return <div id="card" className="relative overflow-hidden rounded-xl bg-[#173d45] px-4 py-3 text-white sm:min-w-65">
    <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-8 size-32 rounded-full border border-[#48716d]" />
    <div aria-hidden="true" className="pointer-events-none absolute -right-3 -top-5 size-24 rounded-full border border-[#48716d]" />
    <p className="relative text-xs font-medium text-[#bfe4d5]">{card?.issuer || 'Selected card'}</p>
    <p className="relative mt-1 text-sm font-semibold">{card?.name || 'No card selected'}</p>
    {card?.lastFour && <p className="relative mt-1 text-xs tracking-widest text-[#daebe6]">•••• {card.lastFour}</p>}
  </div>
}

function SummaryCard({ label, value, mark, highlighted }) {
  return <div className={'min-w-0 rounded-2xl border p-4 sm:p-5 ' + (highlighted ? 'border-[#bcdad0] bg-[#e6f3ed]' : 'border-line bg-white')}>
    <div className="flex items-center justify-between gap-1.5">
      <h2 className="text-sm font-medium text-muted">{label}</h2>
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#ecf5f1] text-sm font-semibold text-brand">{mark}</span>
    </div>
    <p className="mt-2 text-[clamp(1.25rem,3vw,2rem)] font-semibold leading-tight tracking-tight tabular-nums">{value}</p>
  </div>
}

function BenefitInsights({ categories, money }) {
  const opportunities = categories.filter(row => row.unclaimed > 0).toSorted((a, b) => b.unclaimed - a.unclaimed).slice(0, 3)
  return <section id="recommendations" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
    <h2 className="text-base font-semibold">Benefit insights</h2>
    {opportunities.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-3">
      {opportunities.map(row => <li key={row.name} className="rounded-xl bg-[#edf5f1] p-4">
        <p className="text-sm font-semibold">{row.name}</p>
        <p className="mt-1 text-sm text-muted">{money(row.unclaimed)} in unused benefit value</p>
      </li>)}
    </ul> : <p className="mt-2 text-sm text-muted">No unused benefit opportunities to show.</p>}
  </section>
}

export function Dashboard({ data, status = 'ready', name, demo = false, error, onRetry, onSignIn }) {
  const money = currencyFormatter(data?.currency)
  const summary = data?.summary
  const rate = summary?.overallUtilizationPercentage ?? utilization(summary)
  const categories = usableCategories(data?.categories)
  const months = usableMonths(data?.months)
  const ready = status === 'ready' && Boolean(data)
  return <div className="min-h-dvh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
    <DashboardNavigation />
    <main id="overview" className="min-w-0">
      <DashboardHeader name={name} hasInsights={ready && categories.some(row => row.unclaimed > 0)} />
      <div className="mx-auto max-w-360 space-y-5 px-4 py-5 sm:px-7 lg:px-8 lg:py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {demo && <p className="mb-2 w-fit rounded-md bg-[#deede7] px-2 py-1 text-xs font-semibold text-brand">Demo data</p>}
            <h1 className="text-[clamp(1.65rem,3.2vw,2.25rem)] leading-tight font-semibold tracking-tight">{name ? 'Welcome, ' + name : 'Benefit overview'}</h1>
            <p className="mt-1.5 text-sm text-muted">Track the value you’ve used and see what’s still available.</p>
          </div>
          <SelectedCard card={ready ? data.card : undefined} />
        </div>
        {ready ? <>
          <section id="benefits" aria-label="Benefit summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <SummaryCard label="Total benefit value" value={money(summary?.totalEntitledValue)} mark="◇" />
            <SummaryCard label="Claimed value" value={money(summary?.totalClaimedValue)} mark="✓" />
            <SummaryCard label="Unclaimed value" value={money(summary?.totalUnclaimedValue)} mark="↗" highlighted />
            <SummaryCard label="Utilization rate" value={percent(rate)} mark="%" />
          </section>
          <section id="analytics" aria-label="Utilization analytics" className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <BenefitPieChart summary={summary} rate={rate} money={money} />
            <CategoryBarChart categories={categories} money={money} />
            <MonthlyLineChart months={months} />
            <BenefitBreakdown categories={categories} money={money} />
          </section>
          <BenefitInsights categories={categories} money={money} />
        </> : <section className="rounded-2xl border border-line bg-white p-6" role={['error', 'unauthorized'].includes(status) ? 'alert' : 'status'} aria-busy={status === 'loading'}>
          {status === 'loading' ? <p>Loading benefit data…</p> : status === 'unauthorized' ? <>
            <h2 className="font-semibold">Sign in to see your benefits</h2>
            <p className="mt-2 text-sm text-muted">Connect a valid ValueLens session to view your account analytics.</p>
            {onSignIn && <button onClick={onSignIn} className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">Connect session</button>}
          </> : status === 'error' ? <>
            <h2 className="font-semibold">Benefit data is unavailable</h2>
            <p className="mt-2 text-sm text-muted">{error === 'network' ? 'The analytics service could not be reached.' : error === 'invalid-response' ? 'The analytics service returned incomplete or inconsistent data.' : 'The analytics service could not complete your request.'}</p>
            {onRetry && <button onClick={onRetry} className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e4d3f]">Try again</button>}
          </> : <><h2 className="font-semibold">No benefit data yet</h2><p className="mt-2 text-sm text-muted">Benefit activity will appear here when it’s available.</p></>}
        </section>}
      </div>
    </main>
  </div>
}
