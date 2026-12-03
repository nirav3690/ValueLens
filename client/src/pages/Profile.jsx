import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { PageHeading } from '../components/ui.jsx'
import { errorMessage } from '../services/api.js'
import { SUPPORTED_CURRENCIES, updatePreferredCurrency } from '../services/userService.js'

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function formatMemberDate(value) {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? dateFormat.format(time) : null
}

export function Profile({ user, api, onUserUpdated }) {
  const currentCurrency = (user.preferredCurrency || 'USD').toUpperCase()
  const [selectedCurrency, setSelectedCurrency] = useState(currentCurrency)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setSelectedCurrency(currentCurrency)
  }, [currentCurrency])

  const memberSince = formatMemberDate(user.createdAt)
  const unchanged = selectedCurrency === currentCurrency

  async function submit(event) {
    event.preventDefault()
    if (busy || unchanged) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const updatedUser = await updatePreferredCurrency(api, selectedCurrency)
      onUserUpdated(updatedUser)
      setNotice(`Preferred reporting currency updated to ${updatedUser.preferredCurrency}.`)
    } catch (err) {
      setError(errorMessage(err, 'Your currency preference couldn’t be updated. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <div className="space-y-5">
    <PageHeading title="Profile">
      Manage your account details and preferred reporting currency.
    </PageHeading>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="surface p-5 sm:p-6" aria-labelledby="account-details-heading">
        <h2 id="account-details-heading" className="text-base font-semibold">Account details</h2>
        <dl className="mt-4 divide-y divide-line text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <dt className="text-muted">Full name</dt>
            <dd className="font-semibold">{user.name}</dd>
          </div>
          {user.email && <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <dt className="text-muted">Email address</dt>
            <dd className="font-medium break-all">{user.email}</dd>
          </div>}
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <dt className="text-muted">Reporting currency</dt>
            <dd><span className="tag tag-brand">{currentCurrency}</span></dd>
          </div>
          {memberSince && <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <dt className="text-muted">Member since</dt>
            <dd className="text-muted">{memberSince}</dd>
          </div>}
        </dl>
      </section>

      <section className="surface p-5 sm:p-6" aria-labelledby="currency-preference-heading">
        <h2 id="currency-preference-heading" className="text-base font-semibold">Reporting currency</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Overview totals, category breakdowns, and monthly utilization history convert automatically to this currency.
        </p>
        <form className="mt-5 grid gap-4" onSubmit={submit}>
          <div className="field">
            <label htmlFor="preferred-currency">Preferred currency</label>
            <select
              id="preferred-currency"
              name="preferredCurrency"
              value={selectedCurrency}
              disabled={busy}
              onChange={event => {
                setSelectedCurrency(event.target.value)
                setError('')
                setNotice('')
              }}
            >
              {SUPPORTED_CURRENCIES.map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          {notice && <p className="text-sm text-brand" role="status">{notice}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button className="button primary" disabled={busy || unchanged}>
              <Check size={16} aria-hidden="true" />
              {busy ? 'Saving…' : 'Save currency'}
            </button>
            <Link className="button" to="/overview">Back to overview</Link>
          </div>
        </form>
      </section>
    </div>
  </div>
}
