import { useEffect, useState } from 'react'
import { getUnderutilization } from '../services/analyticsService.js'
import { Dashboard } from './Dashboard.jsx'

// A session change remounts the request state, clearing the previous portfolio before rendering.
export function AnalyticsDashboard({ token, name, onUnauthorized, onSessionExpired, addCardLink }) {
  return <DashboardRequest key={token || 'no-session'} token={token} name={name} onUnauthorized={onUnauthorized}
    onSessionExpired={onSessionExpired} addCardLink={addCardLink} />
}

function DashboardRequest({ token, name, onUnauthorized, onSessionExpired, addCardLink }) {
  const [request, setRequest] = useState({ status: token ? 'loading' : 'unauthorized' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    getUnderutilization({ token, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setRequest({ status: data.empty ? 'empty' : 'ready', data })
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error.kind === 'unauthorized') onSessionExpired?.()
      setRequest({ status: error.kind === 'unauthorized' ? 'unauthorized' : 'error', error: error.kind })
    })
    return () => controller.abort()
  }, [token, attempt, onSessionExpired])

  return <Dashboard name={name} data={request.data} status={request.status} error={request.error}
    onSignIn={onUnauthorized} addCardLink={addCardLink} onRetry={() => {
      setRequest({ status: 'loading' })
      setAttempt(previous => previous + 1)
    }} />
}
