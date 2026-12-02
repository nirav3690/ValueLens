import { useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { percent } from './metrics.js'

const claimedColor = 'var(--color-brand)'
const unusedColor = 'var(--chart-unused)'
const gridColor = 'var(--chart-grid)'
const axisTick = { fill: 'var(--color-muted)', fontSize: 11 }
const colors = ['#1954b4', '#77a8e4', '#324f83', '#4e75cb', '#3f8aa7', '#9baddf', '#224683']

export function Panel({ title, detail, action, children }) {
  return <section className="min-w-0 rounded-2xl border border-line bg-white p-5 sm:p-6">
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-base font-semibold">{title}</h2><p className="mt-1 text-sm text-muted">{detail}</p></div>
      {action}
    </div>
    {children}
  </section>
}

function ChartEmpty({ children }) {
  return <p className="grid min-h-40 place-items-center rounded-xl bg-canvas px-4 text-center text-sm text-muted">{children}</p>
}

function Legend({ rows, format }) {
  return <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
    {rows.map(({ name, color, value }) => <li key={name} className="flex items-center gap-2">
      <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: color }} />
      {name}{value !== undefined && <strong className="font-semibold text-ink">{format(value)}</strong>}
    </li>)}
  </ul>
}

export function BenefitPieChart({ summary, rate, money }) {
  const rows = [
    { name: 'Claimed', value: summary?.totalClaimedValue, color: claimedColor },
    { name: 'Unclaimed', value: summary?.totalUnclaimedValue, color: unusedColor },
  ]
  const hasData = rows.every(row => Number.isFinite(row.value) && row.value >= 0) && rows.some(row => row.value > 0)
  return <Panel title="Claimed vs. unclaimed" detail="How much of your benefit value you’ve used">
    {hasData ? <>
      <div className="relative h-48 min-w-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 280, height: 192 }}>
          <PieChart accessibilityLayer>
            <Pie data={rows} dataKey="value" innerRadius="66%" outerRadius="91%" paddingAngle={rows.every(row => row.value > 0) ? 3 : 0} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
              {rows.map(row => <Cell key={row.name} fill={row.color} />)}
            </Pie>
            <Tooltip formatter={money} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-3xl font-semibold tracking-tight">{percent(rate)}</span>
          <span className="text-xs text-muted">utilized</span>
        </div>
      </div>
      <div className="mt-3 flex justify-center"><Legend rows={rows} format={money} /></div>
    </> : <ChartEmpty>Claimed and unclaimed values will appear here.</ChartEmpty>}
  </Panel>
}

export function CategoryBarChart({ categories, money }) {
  return <Panel title="Benefit utilization by category" detail="Compare claimed and unused value">
    {categories.some(row => row.claimed > 0 || row.unclaimed > 0) ? <>
      <div className="h-48 min-w-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 192 }}>
          <BarChart accessibilityLayer data={categories} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barSize={24}>
            <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="4 4" />
            <XAxis dataKey="name" tickLine={false} axisLine={false} minTickGap={12} tick={axisTick} />
            <YAxis width={64} tickLine={false} axisLine={false} tickFormatter={money} tick={axisTick} />
            <Tooltip cursor={{ fill: 'var(--color-tint)' }} formatter={money} />
            <Bar name="Claimed" dataKey="claimed" stackId="benefit" fill={claimedColor} isAnimationActive={false} />
            <Bar name="Unclaimed" dataKey="unclaimed" stackId="benefit" fill={unusedColor} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3"><Legend rows={[{ name: 'Claimed', color: claimedColor }, { name: 'Unclaimed', color: unusedColor }]} /></div>
    </> : <ChartEmpty>No category utilization to display.</ChartEmpty>}
  </Panel>
}

export function MonthlyLineChart({ months }) {
  const [period, setPeriod] = useState('6')
  const visible = months.slice(-Number(period))
  return <Panel title="Monthly utilization" detail="Share of benefit value used each month"
    action={months.length > 3 && <select aria-label="Monthly chart period" value={period} onChange={event => setPeriod(event.target.value)} className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm">
      <option value="6">Last 6 months</option><option value="3">Last 3 months</option>
    </select>}>
    {visible.length ? <div className="h-48 min-w-0">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 192 }}>
        <LineChart accessibilityLayer data={visible} margin={{ top: 8, right: 12, left: 0, bottom: 1 }}>
          <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="4 4" />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={axisTick} />
          <YAxis width={43} domain={[0, dataMax => Math.max(100, dataMax)]} tickFormatter={percent} axisLine={false} tickLine={false} tick={axisTick} />
          <Tooltip formatter={percent} />
          <Line name="Utilization" type="monotone" dataKey="rate" stroke={claimedColor} strokeWidth={3} dot={{ r: 3, fill: claimedColor }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div> : <ChartEmpty>No monthly utilization history available.</ChartEmpty>}
  </Panel>
}

export function BenefitBreakdown({ categories, money }) {
  const rows = categories.map((row, index) => ({ name: row.name, value: row.claimed + row.unclaimed, color: colors[index % colors.length] }))
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  return <Panel title="Benefit value breakdown" detail="Each category’s share of the displayed value">
    {total > 0 ? <>
      <div aria-hidden="true" className="mb-5 flex h-3 overflow-hidden rounded-full">
        {rows.map(row => <div key={row.name} className="h-full" style={{ backgroundColor: row.color, flexGrow: row.value, flexBasis: 0 }} />)}
      </div>
      <dl className="divide-y divide-line">
        {rows.map(row => <div key={row.name} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2.5 text-sm">
          <dt className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: row.color }} />{row.name}</dt>
          <dd className="font-semibold tabular-nums">{money(row.value)}</dd>
          <dd className="w-12 text-right text-xs tabular-nums text-muted">{percent(row.value / total * 100)}</dd>
        </div>)}
      </dl>
    </> : <ChartEmpty>No benefit values to break down.</ChartEmpty>}
  </Panel>
}
