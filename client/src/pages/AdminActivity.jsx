import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, ReceiptText } from 'lucide-react'
import { EmptyState, Modal, PageHeading, RequestState, useResource } from '../components/ui.jsx'
import { ApiError, errorMessage } from '../services/api.js'
import { currencyFormatter } from '../dashboard/metrics.js'
import { joinedDate } from './AdminOverview.jsx'

function selectActivity(result) {
  if (!result?.success || !Array.isArray(result.data) || !Number.isInteger(result.total)) throw new ApiError('invalid-response')
  return result
}

export function AdminActivity({ api, kind }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const claims = kind === 'claims'
  return <div className="space-y-5">
    <PageHeading title={claims ? 'Claims management' : 'All transactions'} action={claims && <Link className="button primary" to="/admin-offers">Manage claim offers</Link>}>
      {claims ? 'Review demo redemptions across accounts and reverse claims when points should be returned.' : 'Review transaction activity across all member accounts.'}
    </PageHeading>
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setQuery(search.trim()); setPage(1) }}>
      <label className="field w-full sm:max-w-md">{claims ? 'Search claims' : 'Search transactions'}<input value={search} maxLength={100} type="search" placeholder={claims ? 'User, email, or reward title' : 'User, email, or merchant'} onChange={event => setSearch(event.target.value)} /></label>
      <button className="button"><Search size={16} aria-hidden="true" /> Search</button>
      {query && <button type="button" className="button quiet" onClick={() => { setSearch(''); setQuery(''); setPage(1) }}>Clear search</button>}
    </form>
    <ActivityResults key={kind + query + page} api={api} kind={kind} query={query} page={page} setPage={setPage} />
  </div>
}

function ActivityResults({ api, kind, query, page, setPage }) {
  const resource = useResource(api, '/admin/' + kind + '?page=' + page + '&search=' + encodeURIComponent(query), selectActivity)
  const [selected, setSelected] = useState(null)
  const [notice, setNotice] = useState('')
  const claims = kind === 'claims'
  const results = resource.data
  return <>
    <RequestState {...resource} fallback="The activity list couldn’t be loaded." />
    {notice && <p role="status" className="text-sm text-brand">{notice}</p>}
    {results && !results.data.length && <EmptyState icon={ReceiptText} title={claims ? 'No claims found' : 'No transactions found'}>Try another search or check again after members record activity.</EmptyState>}
    {!!results?.data.length && <div className="surface overflow-x-auto">
      <table className="w-full min-w-[850px] text-left text-sm">
        <caption className="sr-only">{claims ? 'Claims across all users' : 'Transactions across all users'}</caption>
        <thead className="border-b border-line bg-canvas text-xs text-muted"><tr>{['Account', claims ? 'Reward' : 'Merchant', 'Date', 'Value', claims ? 'Points' : 'Currency', 'Status', ...(claims ? ['Action'] : [])].map(label => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{results.data.map(row => <tr key={row.id}>
          <td className="px-4 py-4"><p className="font-semibold">{row.user.name}</p><p className="mt-1 text-xs text-muted">{row.user.email}</p></td>
          <td className="px-4 py-4">{row.title}</td><td className="whitespace-nowrap px-4 py-4 text-xs text-muted">{joinedDate(row.date)}</td>
          <td className="whitespace-nowrap px-4 py-4 tabular-nums">{currencyFormatter(row.currency)(row.amount)}</td>
          <td className="px-4 py-4 tabular-nums">{claims ? row.points.toLocaleString() : row.currency}</td>
          <td className="px-4 py-4"><span className="tag">{row.status}</span></td>
          {claims && <td className="px-4 py-4"><button type="button" className="button" disabled={row.status === 'reversed'} onClick={() => setSelected(row)}>Reverse claim</button></td>}
        </tr>)}</tbody>
      </table>
    </div>}
    {results && <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><p className="text-muted">{results.total} records · Page {page} of {Math.max(1, Math.ceil(results.total / results.limit))}</p><div className="flex gap-2"><button type="button" className="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" className="button" disabled={page * results.limit >= results.total} onClick={() => setPage(page + 1)}>Next</button></div></div>}
    {selected && <ReverseClaim api={api} claim={selected} onClose={() => setSelected(null)} onSaved={() => {
      resource.setData(current => ({ ...current, data: current.data.map(row => row.id === selected.id ? { ...row, status: 'reversed' } : row) }))
      setSelected(null)
      setNotice('Claim reversed. Demo points returned to the member’s balance.')
    }} />}
  </>
}

function ReverseClaim({ api, claim, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function reverse() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await api('/admin/claims/' + encodeURIComponent(claim.user.id) + '/' + encodeURIComponent(claim.id) + '/reverse', { method: 'POST' })
      if (!result.success) throw new ApiError('invalid-response')
      onSaved()
    } catch (error) { setError(errorMessage(error, 'The claim couldn’t be reversed.')) } finally { setBusy(false) }
  }
  return <Modal title="Reverse this demo claim?" busy={busy} onClose={onClose}>
    <p className="text-sm text-muted">Reverse {claim.title} for {claim.user.name} and return {claim.points.toLocaleString()} demo points. The claim history will show the reversal.</p>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    <div className="modal-actions"><button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="button primary" disabled={busy} onClick={reverse}>{busy ? 'Reversing…' : 'Reverse claim'}</button></div>
  </Modal>
}
