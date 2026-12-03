import { Link } from 'react-router-dom'
import { CreditCard, Gift, Library, ReceiptText, ShieldCheck, Users } from 'lucide-react'
import { PageHeading, RequestState, useResource } from '../components/ui.jsx'
import { ApiError } from '../services/api.js'

export const joinedDate = value => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : 'Unavailable'

function selectOverview(result) {
  if (!result?.success || !Array.isArray(result.data?.recentUsers)) throw new ApiError('invalid-response')
  return result.data
}

export function AdminOverview({ api }) {
  const overview = useResource(api, '/admin/overview', selectOverview)
  const stats = [
    ['Registered users', 'users', Users], ['Administrators', 'administrators', ShieldCheck],
    ['Active enrolled cards', 'activeCards', CreditCard], ['Transactions', 'transactions', ReceiptText],
    ['Demo redemptions', 'demoClaims', Gift], ['Available catalog cards', 'catalogCards', Library],
  ]
  return <div className="space-y-5">
    <PageHeading title="Administration" action={<Link to="/admin-users" className="button primary">View users</Link>}>
      Monitor ValueLens accounts and platform activity.
    </PageHeading>
    <RequestState {...overview} fallback="The admin overview couldn’t be loaded." />
    {overview.data && <>
      <section className="surface p-5" aria-labelledby="admin-controls-heading">
        <h2 id="admin-controls-heading" className="font-semibold">Administration controls</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
          ['/admin-users', 'Users', 'Search accounts and inspect member activity.'],
          ['/admin-transactions', 'All transactions', 'View purchases across member accounts.'],
          ['/admin-claims', 'Claims management', 'Review redemptions and return demo points.'],
          ['/admin-offers', 'Claim offers', 'Add, edit, remove, and restore reward offers.'],
        ].map(([href, title, description]) => <Link key={href} to={href} className="rounded-xl border border-line p-4 hover:bg-canvas"><h3 className="text-sm font-semibold text-brand">{title} →</h3><p className="mt-2 text-xs leading-relaxed text-muted">{description}</p></Link>)}</div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Platform totals">
        {stats.map(([label, key, Icon]) => <article key={key} className="surface p-5">
          <Icon size={19} className="mb-4 text-brand" aria-hidden="true" />
          <h2 className="text-sm text-muted">{label}</h2>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{new Intl.NumberFormat().format(overview.data[key])}</p>
        </article>)}
      </section>
      <section className="surface" aria-labelledby="recent-users-heading">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="font-semibold" id="recent-users-heading">Recently registered</h2><Link to="/admin-users" className="text-link text-sm">All users →</Link>
        </header>
        {overview.data.recentUsers.length === 0 && <p className="p-5 text-sm text-muted">No accounts have been registered.</p>}
        <ul className="divide-y divide-line">{overview.data.recentUsers.map(user => <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
          <div><p className="text-sm font-semibold">{user.name}</p><p className="mt-1 break-all text-xs text-muted">{user.email}</p></div>
          <div className="text-right"><span className="tag">{user.role === 'admin' ? 'Administrator' : 'Member'}</span><p className="mt-1 text-xs text-muted">{joinedDate(user.createdAt)}</p></div>
        </li>)}</ul>
      </section>
      <Link to="/admin-catalog" className="surface flex flex-wrap items-center justify-between gap-3 p-5">
        <div><h2 className="font-semibold">Card catalog</h2><p className="mt-1 text-sm text-muted">Maintain the card templates and benefit rules available to members.</p></div>
        <span className="text-link text-sm">Manage catalog →</span>
      </Link>
    </>}
  </div>
}
