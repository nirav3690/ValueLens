import { useEffect, useState } from 'react'
import { getUnderutilization } from '../services/analyticsService.js'
import { Dashboard } from './Dashboard.jsx'

// A session change remounts the request state, clearing the previous portfolio before rendering.
export function AnalyticsDashboard({ token, name, onUnauthorized }) {
  return <DashboardRequest key={token || 'no-session'} token={token} name={name} onUnauthorized={onUnauthorized} />
}

function DashboardRequest({ token, name, onUnauthorized }) {
  const [request, setRequest] = useState({ status: token ? 'loading' : 'unauthorized' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    getUnderutilization({ token, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setRequest({ status: data.empty ? 'empty' : 'ready', data })
    }).catch(error => {
      if (controller.signal.aborted) return
      setRequest({ status: error.kind === 'unauthorized' ? 'unauthorized' : 'error', error: error.kind })
    })
    return () => controller.abort()
  }, [token, attempt])

  return <Dashboard name={name} data={request.data} status={request.status} error={request.error}
    onSignIn={onUnauthorized} onRetry={() => {
      setRequest({ status: 'loading' })
      setAttempt(previous => previous + 1)
    }} />
}
