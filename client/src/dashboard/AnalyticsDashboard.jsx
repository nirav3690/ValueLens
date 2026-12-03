import { useEffect, useState } from 'react'
import { getIssuerInsights, getUnderutilization } from '../services/analyticsService.js'
import { Dashboard } from './Dashboard.jsx'

// A session or currency change remounts the request state, clearing stale totals before rendering.
export function AnalyticsDashboard({ token, currency, name, onUnauthorized, onSessionExpired, addCardLink, profileLink }) {
  return <DashboardRequest key={`${token || 'no-session'}:${currency || 'default'}`} token={token} currency={currency}
    name={name} onUnauthorized={onUnauthorized} onSessionExpired={onSessionExpired} addCardLink={addCardLink} profileLink={profileLink} />
}

function DashboardRequest({ token, currency, name, onUnauthorized, onSessionExpired, addCardLink, profileLink }) {
  const [request, setRequest] = useState({ status: token ? 'loading' : 'unauthorized' })
  const [attempt, setAttempt] = useState(0)
  const [issuer, setIssuer] = useState({ status: 'loading' })
  const [issuerAttempt, setIssuerAttempt] = useState(0)
  const reportingCurrency = request.status === 'ready' ? request.data.currency : null

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    getUnderutilization({ token, currency, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setRequest({ status: data.empty ? 'empty' : 'ready', data })
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error.kind === 'unauthorized') onSessionExpired?.()
      setRequest({ status: error.kind === 'unauthorized' ? 'unauthorized' : 'error', error: error.kind })
    })
    return () => controller.abort()
  }, [token, currency, attempt, onSessionExpired])

  useEffect(() => {
    if (!token || !reportingCurrency) return
    const controller = new AbortController()
    getIssuerInsights({ token, currency: reportingCurrency, signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setIssuer({ status: 'ready', data })
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error.kind === 'unauthorized') onSessionExpired?.()
      setIssuer({ status: 'error' })
    })
    return () => controller.abort()
  }, [token, reportingCurrency, issuerAttempt, onSessionExpired])

  return <Dashboard name={name} data={request.data} status={request.status} error={request.error}
    issuer={issuer} onIssuerRetry={() => {
      setIssuer({ status: 'loading' })
      setIssuerAttempt(previous => previous + 1)
    }}
    onSignIn={onUnauthorized} addCardLink={addCardLink} profileLink={profileLink} onRetry={() => {
      setRequest({ status: 'loading' })
      setAttempt(previous => previous + 1)
    }} />
}
