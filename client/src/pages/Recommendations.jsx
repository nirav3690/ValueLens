import { useState } from 'react'
import { Bell, Check } from 'lucide-react'
import { EmptyState, PageHeading, RequestState, useList } from '../components/ui.jsx'
import { ApiError, errorMessage } from '../services/api.js'

const urgency = {
  high: ['High priority', 'tag-amber'],
  medium: ['Medium priority', 'tag-blue'],
  low: ['Low priority', ''],
}

export function Recommendations({ api }) {
  const feed = useList(api, '/nudges')
  const [notice, setNotice] = useState('')
  const visible = feed.data?.filter(nudge => ['active', 'read'].includes(nudge.status))

  function onUpdated(nudge, status) {
    feed.setData(rows => rows.map(row => row._id === nudge._id ? nudge : row))
    setNotice({ id: nudge._id, message: status === 'dismissed' ? 'Recommendation dismissed.' :
      status === 'redeemed' ? 'Recommendation marked redeemed.' : 'Recommendation marked as read.' })
  }

  return <div className="space-y-5">
    <PageHeading title="Recommendations">See which card benefits to use and when they need your attention.</PageHeading>
    <RequestState {...feed} fallback="Your recommendations couldn’t be loaded." />
    {notice && <p key={notice.id} className="text-sm text-brand" role="status">{notice.message}</p>}
    {visible?.length === 0 && <EmptyState icon={Bell} title="You’re all caught up">
      Recommendations will appear here when your cards or recent purchases have benefits to check.
    </EmptyState>}
    {!!visible?.length && <ul className="grid gap-3">
      {visible.map(nudge => <li key={nudge._id}><Recommendation nudge={nudge} api={api} onUpdated={onUpdated} /></li>)}
    </ul>}
  </div>
}

function Recommendation({ nudge, api, onUpdated }) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [label, color] = urgency[nudge.urgency] || []
  const redeemable = ['URGENT_EXPIRY', 'LOUNGE_REMINDER'].includes(nudge.type)

  async function update(status) {
    if (busy) return
    setBusy(status)
    setError('')
    try {
      const result = await api('/nudges/' + encodeURIComponent(nudge._id) + '/status', { method: 'PUT', body: { status } })
      if (result?.success !== true || result.data?._id !== nudge._id || result.data.status !== status) {
        throw new ApiError('invalid-response')
      }
      onUpdated(result.data, status)
    } catch (error) {
      setError(errorMessage(error, 'The recommendation couldn’t be updated. Try again.'))
    } finally {
      setBusy('')
    }
  }

  return <article className="surface p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h2 className="font-semibold">{nudge.title}</h2>
      {label && <span className={'tag ' + color}>{label}</span>}
    </div>
    <p className="mt-2 text-sm leading-relaxed text-muted">{nudge.message}</p>
    {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {redeemable && <button className="button" disabled={!!busy} onClick={() => update('redeemed')}>
        <Check size={16} aria-hidden="true" />{busy === 'redeemed' ? 'Saving…' : 'Mark redeemed'}
      </button>}
      {!redeemable && nudge.status === 'active' && <button className="button" disabled={!!busy} onClick={() => update('read')}>
        <Check size={16} aria-hidden="true" />{busy === 'read' ? 'Saving…' : 'Mark as read'}
      </button>}
      <button className="button quiet" disabled={!!busy} onClick={() => update('dismissed')}>
        {busy === 'dismissed' ? 'Dismissing…' : 'Dismiss'}
      </button>
    </div>
  </article>
}
