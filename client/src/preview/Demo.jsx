import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { Dashboard } from '../dashboard/Dashboard.jsx'
import { dashboardDemo } from '../data/dashboardDemo.js'

export default function Demo() {
  const [state, setState] = useState(new URLSearchParams(window.location.search).get('state') || 'ready')
  const data = state === 'ready' ? dashboardDemo : state === 'missing' ? {
    currency: dashboardDemo.currency,
    summary: { totalEntitledValue: 0, totalClaimedValue: 0, totalUnclaimedValue: 0 },
  } : undefined
  return <MemoryRouter>
    <main className="page-content">
      <Dashboard data={data} status={state === 'missing' ? 'ready' : state} name="Akshay" demo onRetry={() => setState('ready')} />
    </main>
  </MemoryRouter>
}
