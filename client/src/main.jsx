import { lazy, Suspense, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AnalyticsDashboard } from './dashboard/AnalyticsDashboard.jsx'
import './styles.css'

const Demo = import.meta.env.DEV ? lazy(() => import('./preview/Demo.jsx')) : null

function StandaloneDashboard() {
  const [token, setToken] = useState('')
  const [showSession, setShowSession] = useState(false)

  return <>
    {showSession && <div className="border-b border-line bg-white px-4 py-4 sm:px-8">
      <form className="mx-auto flex max-w-3xl flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault()
        const next = String(new FormData(event.currentTarget).get('session') || '').trim()
        if (!next) return
        setToken(next)
        setShowSession(false)
      }}>
        <div className="min-w-0 flex-1 basis-56">
          <label htmlFor="dashboard-session" className="mb-1 block text-sm font-semibold">Existing ValueLens session token</label>
          <input id="dashboard-session" name="session" type="password" autoComplete="off" required
            className="w-full rounded-lg border border-line px-3 py-2 text-sm" />
        </div>
        <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">Connect</button>
        <button type="button" className="rounded-lg border border-line px-4 py-2 text-sm" onClick={() => setShowSession(false)}>Cancel</button>
      </form>
    </div>}
    <AnalyticsDashboard token={token} onUnauthorized={() => setShowSession(true)} />
  </>
}

const isDemo = Demo && new URLSearchParams(window.location.search).get('demo') === '1'
createRoot(document.getElementById('root')).render(isDemo ?
  <Suspense fallback={<p role="status">Loading demo…</p>}><Demo /></Suspense> : <StandaloneDashboard />)
