import { useState } from 'react'
import { Search, Users } from 'lucide-react'
import { EmptyState, Modal, PageHeading, RequestState, useResource } from '../components/ui.jsx'
import { ApiError } from '../services/api.js'
import { currencyFormatter } from '../dashboard/metrics.js'
import { joinedDate } from './AdminOverview.jsx'

function selectDirectory(result) {
  if (!result?.success || !Array.isArray(result.users) || !Number.isInteger(result.total)) throw new ApiError('invalid-response')
  return result
}

function selectUser(result) {
  if (!result?.success || !result.data?.user) throw new ApiError('invalid-response')
  return result.data
}

export function AdminUsers({ api }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null)
  const path = '/admin/users?page=' + page + '&search=' + encodeURIComponent(query)
  return <div className="space-y-5">
    <PageHeading title="Users">Find member accounts and review their card and reward activity.</PageHeading>
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
      event.preventDefault()
      setQuery(search.trim())
      setPage(1)
    }}>
      <label className="field w-full sm:max-w-md">Search users<input value={search} maxLength={100}
        placeholder="Name or email address" onChange={event => setSearch(event.target.value)} type="search" /></label>
      <button className="button"><Search size={16} aria-hidden="true" /> Search</button>
      {query && <button className="button quiet" type="button" onClick={() => { setSearch(''); setQuery(''); setPage(1) }}>Clear search</button>}
    </form>
    <DirectoryResults key={path} api={api} path={path} page={page} setPage={setPage} onSelect={setSelected} />
    {selected && <UserDetails key={selected.id} api={api} user={selected} onClose={() => setSelected(null)} />}
  </div>
}

function DirectoryResults({ api, path, page, setPage, onSelect }) {
  const directory = useResource(api, path, selectDirectory)
  const results = directory.data
  return <>
    <RequestState {...directory} fallback="The user directory couldn’t be loaded." />
    {results?.users.length === 0 && <EmptyState icon={Users} title="No users found">Try another name or email address.</EmptyState>}
    {!!results?.users.length && <div className="surface overflow-x-auto">
      <table className="w-full min-w-[780px] text-left text-sm">
        <caption className="sr-only">Registered ValueLens users</caption>
        <thead className="border-b border-line bg-canvas text-xs text-muted"><tr>
          {['Account', 'Role', 'Joined', 'Cards', 'Transactions', 'Demo claims', 'Details'].map(label => <th className="px-4 py-3 font-medium" key={label}>{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-line">{results.users.map(user => <tr key={user.id}>
          <td className="max-w-64 px-4 py-4"><p className="font-semibold">{user.name}</p><p className="mt-1 break-all text-xs text-muted">{user.email}</p><p className="mt-1 text-xs text-muted">{user.preferredCurrency}</p></td>
          <td className="px-4 py-4"><span className="tag">{user.role === 'admin' ? 'Admin' : 'Member'}</span></td>
          <td className="whitespace-nowrap px-4 py-4 text-xs text-muted">{joinedDate(user.createdAt)}</td>
          <td className="px-4 py-4 tabular-nums">{user.activeCards}</td>
          <td className="px-4 py-4 tabular-nums">{user.transactions}</td>
          <td className="px-4 py-4 tabular-nums">{user.demoClaims}</td>
          <td className="px-4 py-4"><button className="button" type="button" aria-label={'View ' + user.name} onClick={() => onSelect(user)}>View</button></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {results && <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted">{results.total} accounts · Page {page} of {Math.max(1, Math.ceil(results.total / results.limit))}</p>
      <div className="flex gap-2"><button className="button" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <button className="button" type="button" disabled={page * results.limit >= results.total} onClick={() => setPage(page + 1)}>Next</button></div>
    </div>}
  </>
}

function UserDetails({ api, user, onClose }) {
  const details = useResource(api, '/admin/users/' + encodeURIComponent(user.id), selectUser)
  const data = details.data
  return <Modal title={user.name} wide onClose={onClose}>
    <RequestState {...details} fallback="The account details couldn’t be loaded." />
    {data && <div className="space-y-5 text-sm">
      <div><p className="break-all text-muted">{data.user.email}</p><p className="mt-1 text-xs text-muted">Joined {joinedDate(data.user.createdAt)} · {data.user.preferredCurrency} · {data.user.role === 'admin' ? 'Administrator' : 'Member'}</p></div>
      <section><h3 className="mb-2 font-semibold">Enrolled cards</h3>
        {data.cards.length ? <ul className="divide-y divide-line">{data.cards.map(card => <li key={card.id} className="flex justify-between gap-3 py-2"><div><p>{card.name}</p><p className="mt-1 text-xs text-muted">{card.issuer} · Added {joinedDate(card.enrolledDate)}</p></div><span className="tag h-fit">{card.status}</span></li>)}</ul> : <p className="text-muted">No cards enrolled.</p>}
      </section>
      <section><h3 className="mb-2 font-semibold">Latest transactions</h3>
        {data.recentTransactions.length ? <ul className="divide-y divide-line">{data.recentTransactions.map(transaction => <li key={transaction.id} className="flex flex-wrap justify-between gap-2 py-2"><div><p>{transaction.merchant}</p><p className="mt-1 text-xs text-muted">{joinedDate(transaction.date)} · {transaction.matched ? 'Benefit matched' : 'No benefit matched'}</p></div><span className="tabular-nums">{currencyFormatter(transaction.currency)(transaction.amount)}</span></li>)}</ul> : <p className="text-muted">No transactions recorded.</p>}
      </section>
      <section><h3 className="mb-2 font-semibold">Latest demo claims</h3>
        {data.recentDemoClaims.length ? <ul className="divide-y divide-line">{data.recentDemoClaims.map(claim => <li key={claim.id} className="flex flex-wrap justify-between gap-2 py-2"><div><p>{claim.title}</p><p className="mt-1 text-xs text-muted">{joinedDate(claim.claimedAt)} · {claim.status}</p></div><span>{claim.points.toLocaleString()} pts</span></li>)}</ul> : <p className="text-muted">No demo rewards claimed.</p>}
      </section>
      <p className="text-xs text-muted">{data.benefitRecords} benefit ledger records. Activity lists show up to 10 recent entries each.</p>
    </div>}
  </Modal>
}
