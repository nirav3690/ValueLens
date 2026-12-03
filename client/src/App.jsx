import { lazy, Suspense, useEffect } from 'react'
import { HashRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CreditCard, Gift, LayoutDashboard, Library, LogOut, ReceiptText, ShieldCheck, Ticket, User, Users } from 'lucide-react'
import { Auth } from './Auth.jsx'
import { Brand, RequestState } from './components/ui.jsx'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import { AdminActivity } from './pages/AdminActivity.jsx'
import { AdminCatalog } from './pages/AdminCatalog.jsx'
import { AdminOffers } from './pages/AdminOffers.jsx'
import { AdminOverview } from './pages/AdminOverview.jsx'
import { AdminUsers } from './pages/AdminUsers.jsx'
import { Benefits } from './pages/Benefits.jsx'
import { Cards } from './pages/Cards.jsx'
import { Claims } from './pages/Claims.jsx'
import { Landing } from './pages/Landing.jsx'
import { Profile } from './pages/Profile.jsx'
import { Recommendations } from './pages/Recommendations.jsx'
import { Transactions } from './pages/Transactions.jsx'

const AnalyticsDashboard = lazy(async () => {
  const module = await import('./dashboard/AnalyticsDashboard.jsx')
  return { default: module.AnalyticsDashboard }
})

const userNavigation = [
  ['/overview', 'Overview', LayoutDashboard],
  ['/cards', 'My cards', CreditCard],
  ['/benefits', 'Benefits', Gift],
  ['/claims', 'Claims', Ticket],
  ['/transactions', 'Transactions', ReceiptText],
  ['/recommendations', 'Recommendations', Bell],
  ['/profile', 'Profile', User],
]

const adminNavigation = [
  ['/admin', 'Admin overview', ShieldCheck],
  ['/admin-users', 'Users', Users],
  ['/admin-transactions', 'Transactions', ReceiptText],
  ['/admin-claims', 'Claims management', Ticket],
  ['/admin-offers', 'Claim offers', Gift],
  ['/admin-catalog', 'Admin catalog', Library],
  ['/profile', 'Account settings', User],
]

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  return null
}

function AppRoutes() {
  const { token, user, notice, sessionError, authenticate, signOut, retrySession } = useAuth()
  const navigate = useNavigate()

  function handleAuthenticated(nextToken, nextUser) {
    authenticate(nextToken, nextUser)
    navigate(nextUser.role === 'admin' ? '/admin' : '/overview', { replace: true })
  }

  function handleSignOut() {
    signOut()
    navigate('/', { replace: true })
  }

  const defaultHome = user?.role === 'admin' ? '/admin' : '/overview'

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Landing signedIn={!!token} />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route
          path="/signin"
          element={
            token && user
              ? <Navigate to={defaultHome} replace />
              : <Auth key="signin" initialRegister={false} notice={notice} onAuthenticated={handleAuthenticated} />
          }
        />
        <Route
          path="/signup"
          element={
            token && user
              ? <Navigate to={defaultHome} replace />
              : <Auth key="signup" initialRegister={true} notice={notice} onAuthenticated={handleAuthenticated} />
          }
        />
        <Route
          path="/*"
          element={
            !token
              ? <Navigate to="/signin" replace />
              : !user
                ? <SessionLoading sessionError={sessionError} onRetry={retrySession} onBackToSignIn={handleSignOut} />
                : <Workspace onSignOut={handleSignOut} />
          }
        />
      </Routes>
    </>
  )
}

function SessionLoading({ sessionError, onRetry, onBackToSignIn }) {
  return (
    <main className="mx-auto grid max-w-md gap-5 px-5 py-16">
      <Brand />
      <RequestState
        error={sessionError}
        loading={!sessionError}
        fallback="Your session couldn’t be loaded."
        retry={onRetry}
      />
      {sessionError && (
        <button type="button" className="button w-fit" onClick={onBackToSignIn}>Back to sign in</button>
      )}
    </main>
  )
}

function Workspace({ onSignOut }) {
  const { token, user, api, expire, updateUser } = useAuth()
  const { pathname } = useLocation()
  const name = user.name.trim()
  const initials = name.split(/\s+/).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('') || 'U'
  const admin = user.role === 'admin'
  const navigation = admin ? adminNavigation : userNavigation
  const activeRoute = navigation.find(([path]) => path === pathname)
  const pageTitle = activeRoute?.[1] || (admin ? 'Admin overview' : 'Overview')

  return (
    <div className="workspace">
      <a
        className="skip-link"
        href="#workspace-content"
        onClick={event => {
          event.preventDefault()
          document.getElementById('workspace-content')?.focus()
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to={admin ? '/admin' : '/overview'} className="sidebar-brand w-fit rounded-lg"><Brand /></Link>
        {admin && <p className="mx-3 mb-4 text-xs font-semibold uppercase tracking-wider text-muted">Administration</p>}
        <nav aria-label="Main navigation" className="workspace-nav">
          {navigation.map(([path, label, Icon]) => (
            <NavLink key={path} to={path}>
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="topbar">
          <span className="text-sm font-medium text-muted">{pageTitle}</span>
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Link to="/profile" className="flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 hover:bg-canvas" title="Profile and currency settings">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs font-semibold text-brand" aria-hidden="true">{initials}</span>
              <span className="max-w-28 truncate text-sm font-semibold sm:max-w-52">{name}</span>
            </Link>
            <button type="button" className="button sign-out" onClick={onSignOut}>
              <LogOut size={16} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Sign out</span>
            </button>
          </div>
        </header>
        <main id="workspace-content" className="page-content" tabIndex={-1}>
          <Routes>
            {!admin && (
              <>
                <Route
                  path="/overview"
                  element={
                    <Suspense fallback={<RequestState loading />}>
                      <AnalyticsDashboard
                        token={token}
                        currency={user.preferredCurrency}
                        onSessionExpired={expire}
                        addCardLink="/cards"
                        profileLink="/profile"
                      />
                    </Suspense>
                  }
                />
                <Route path="/cards" element={<Cards api={api} />} />
                <Route path="/benefits" element={<Benefits api={api} />} />
                <Route path="/claims" element={<Claims api={api} />} />
                <Route path="/transactions" element={<Transactions api={api} defaultCurrency={user.preferredCurrency} />} />
                <Route path="/recommendations" element={<Recommendations api={api} />} />
              </>
            )}
            {admin && (
              <>
                <Route path="/admin" element={<AdminOverview api={api} />} />
                <Route path="/admin-users" element={<AdminUsers api={api} />} />
                <Route path="/admin-transactions" element={<AdminActivity key="transactions" api={api} kind="transactions" />} />
                <Route path="/admin-claims" element={<AdminActivity key="claims" api={api} kind="claims" />} />
                <Route path="/admin-offers" element={<AdminOffers api={api} />} />
                <Route path="/admin-catalog" element={<AdminCatalog api={api} />} />
              </>
            )}
            <Route path="/profile" element={<Profile user={user} api={api} onUserUpdated={updateUser} />} />
            <Route path="*" element={<Navigate to={admin ? '/admin' : '/overview'} replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </HashRouter>
  )
}
