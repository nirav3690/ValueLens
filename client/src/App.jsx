import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Bell, CreditCard, Gift, LayoutDashboard, LogOut, ReceiptText, ShieldCheck, Ticket, User, Users, Library } from 'lucide-react'
import { Auth } from './Auth.jsx'
import { Landing } from './pages/Landing.jsx'
import { Brand, RequestState } from './components/ui.jsx'
import { Cards } from './pages/Cards.jsx'
import { Benefits } from './pages/Benefits.jsx'
import { Claims } from './pages/Claims.jsx'
import { AdminCatalog } from './pages/AdminCatalog.jsx'
import { AdminOverview } from './pages/AdminOverview.jsx'
import { AdminUsers } from './pages/AdminUsers.jsx'
import { AdminActivity } from './pages/AdminActivity.jsx'
import { AdminOffers } from './pages/AdminOffers.jsx'
import { Profile } from './pages/Profile.jsx'
import { Recommendations } from './pages/Recommendations.jsx'
import { Transactions } from './pages/Transactions.jsx'
import { ApiError, requestJson } from './services/api.js'

const sessionKey = 'valuelens.session'
const AnalyticsDashboard = lazy(async () => {
  const module = await import('./dashboard/AnalyticsDashboard.jsx')
  return { default: module.AnalyticsDashboard }
})
const pages = [
  ['overview', 'Overview', LayoutDashboard],
  ['cards', 'My cards', CreditCard],
  ['benefits', 'Benefits', Gift],
  ['claims', 'Claims', Ticket],
  ['transactions', 'Transactions', ReceiptText],
  ['recommendations', 'Recommendations', Bell],
  ['profile', 'Profile', User],
  ['admin', 'Admin overview', ShieldCheck],
  ['admin-users', 'Users', Users],
  ['admin-transactions', 'Transactions', ReceiptText],
  ['admin-claims', 'Claims management', Ticket],
  ['admin-offers', 'Claim offers', Gift],
  ['admin-catalog', 'Admin catalog', Library],
]

function storedToken() {
  try {
    return sessionStorage.getItem(sessionKey) || ''
  } catch {
    return ''
  }
}

function currentPage() {
  const page = window.location.hash.slice(1)
  return pages.some(([id]) => id === page) ? page : 'overview'
}

export function App() {
  const [publicRoute, setPublicRoute] = useState(() => window.location.hash.slice(1))
  useEffect(() => {
    const sync = () => setPublicRoute(window.location.hash.slice(1))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const [session, setSession] = useState(() => ({ token: storedToken() }))
  const [sessionError, setSessionError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const { token, user, notice } = session

  useEffect(() => {
    try {
      if (token) sessionStorage.setItem(sessionKey, token)
      else sessionStorage.removeItem(sessionKey)
    } catch {
      // The active session can still run in memory when browser storage is unavailable.
    }
  }, [token])

  const expire = useCallback(() => {
    setSession(previous => previous.token === token ?
      { token: '', notice: 'Your session expired. Sign in to continue.' } : previous)
  }, [token])

  const api = useCallback(async (path, options) => {
    try {
      return await requestJson(path, { ...options, token })
    } catch (error) {
      if (!options?.signal?.aborted && error.kind === 'unauthorized') expire()
      throw error
    }
  }, [token, expire])

  useEffect(() => {
    if (!token || user) return
    const controller = new AbortController()
    api('/auth/me', { signal: controller.signal }).then(result => {
      if (result?.success !== true || typeof result.user?.name !== 'string') throw new ApiError('invalid-response')
      if (!controller.signal.aborted) setSession({ token, user: result.user })
    }).catch(error => {
      if (!controller.signal.aborted && error.kind !== 'unauthorized') setSessionError(error)
    })
    return () => controller.abort()
  }, [api, token, user, attempt])

  function signOut() {
    setSessionError(null)
    setSession({ token: '' })
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }

  if (!publicRoute || ['home', 'features', 'how-it-works'].includes(publicRoute)) return <Landing signedIn={!!token} />
  if (!token) return <Auth key={publicRoute === 'signup' ? 'signup' : 'signin'} initialRegister={publicRoute === 'signup'} notice={notice} onAuthenticated={(token, user) => {
    setSession({ token, user })
    if (!pages.some(([id]) => id === window.location.hash.slice(1))) window.location.hash = user.role === 'admin' ? 'admin' : 'overview'
  }} />
  if (!user) return <main className="mx-auto grid max-w-md gap-5 px-5 py-16">
    <Brand />
    <RequestState error={sessionError} loading={!sessionError} fallback="Your session couldn’t be loaded." retry={() => {
      setSessionError(null)
      setAttempt(value => value + 1)
    }} />
    {sessionError && <button type="button" className="button w-fit" onClick={signOut}>Back to sign in</button>}
  </main>

  return <Workspace
    token={token}
    user={user}
    api={api}
    onExpire={expire}
    onSignOut={signOut}
    onUserUpdated={updated => setSession(previous => ({ ...previous, user: { ...previous.user, ...updated } }))}
  />
}

function Workspace({ token, user, api, onExpire, onSignOut, onUserUpdated }) {
  const [page, setPage] = useState(currentPage)
  const name = user.name.trim()
  const initials = name.split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('') || 'U'
  const admin = user.role === 'admin'
  let activePage = page
  if (admin && !page.startsWith('admin') && page !== 'profile') {
    activePage = { transactions: 'admin-transactions', claims: 'admin-claims' }[page] || 'admin'
  }
  if (!admin && page.startsWith('admin')) activePage = 'overview'
  const navigation = admin ? [...pages.filter(([id]) => id.startsWith('admin')), ['profile', 'Account settings', User]]
    : pages.filter(([id]) => !id.startsWith('admin'))
  useEffect(() => {
    const sync = () => {
      setPage(currentPage())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  return <div className="workspace">
    <a className="skip-link" href="#workspace-content" onClick={event => {
      event.preventDefault()
      document.getElementById('workspace-content').focus()
    }}>Skip to content</a>
    <aside className="sidebar">
      <a href={admin ? '#admin' : '#overview'} className="sidebar-brand w-fit rounded-lg"><Brand /></a>
      {admin && <p className="mx-3 mb-4 text-xs font-semibold uppercase tracking-wider text-muted">Administration</p>}
      <nav aria-label="Main navigation" className="workspace-nav">
        {navigation.map(([id, label, Icon]) => <a key={id} href={'#' + id} aria-current={activePage === id ? 'page' : undefined}>
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" />{label}
        </a>)}
      </nav>
    </aside>
    <div className="min-w-0">
      <header className="topbar">
        <span className="text-sm font-medium text-muted">{navigation.find(([id]) => id === activePage)?.[1]}</span>
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <a href="#profile" className="flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 hover:bg-canvas" title="Profile and currency settings">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-semibold text-brand" aria-hidden="true">{initials}</span>
            <span className="max-w-28 truncate text-sm font-semibold sm:max-w-52">{name}</span>
          </a>
          <button type="button" className="button sign-out" onClick={onSignOut}>
            <LogOut size={16} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Sign out</span>
          </button>
        </div>
      </header>
      <main id="workspace-content" className="page-content" tabIndex={-1}>
        {activePage === 'overview' && <Suspense fallback={<RequestState loading />}>
          <AnalyticsDashboard
            token={token}
            currency={user.preferredCurrency}
            onSessionExpired={onExpire}
            addCardLink="#cards"
            profileLink="#profile"
          />
        </Suspense>}
        {activePage === 'cards' && <Cards api={api} />}
        {activePage === 'benefits' && <Benefits api={api} />}
        {activePage === 'claims' && <Claims api={api} />}
        {activePage === 'transactions' && <Transactions api={api} defaultCurrency={user.preferredCurrency} />}
        {activePage === 'recommendations' && <Recommendations api={api} />}
        {activePage === 'profile' && <Profile user={user} api={api} onUserUpdated={onUserUpdated} />}
        {activePage === 'admin' && <AdminOverview api={api} />}
        {activePage === 'admin-users' && <AdminUsers api={api} />}
        {activePage === 'admin-transactions' && <AdminActivity key="transactions" api={api} kind="transactions" />}
        {activePage === 'admin-claims' && <AdminActivity key="claims" api={api} kind="claims" />}
        {activePage === 'admin-offers' && <AdminOffers api={api} />}
        {activePage === 'admin-catalog' && <AdminCatalog api={api} />}
      </main>
    </div>
  </div>
}
