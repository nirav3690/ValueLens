import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CreditCard, PieChart, ReceiptText } from 'lucide-react'
import { Brand } from './components/ui.jsx'
import { ApiError, errorMessage, requestJson } from './services/api.js'

export function Auth({ onAuthenticated, notice, initialRegister = false }) {
  const [register, setRegister] = useState(initialRegister)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const body = { email: form.get('email').trim().toLowerCase(), password: form.get('password') }
    if (register) {
      body.name = form.get('name').trim()
      if (!body.name) {
        setError('Enter your name.')
        return
      }
    }
    setError('')
    setBusy(true)
    try {
      const result = await requestJson(register ? '/auth/register' : '/auth/login', { method: 'POST', body })
      if (result?.success !== true || typeof result.token !== 'string' || !result.token ||
        typeof result.user?.name !== 'string') throw new ApiError('invalid-response')
      onAuthenticated(result.token, result.user)
    } catch (error) {
      setError(error.kind === 'unauthorized' ? 'Enter a valid email and password.' :
        errorMessage(error, register ? 'Your account couldn’t be created. Try again.' : 'Sign-in failed. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <div className="auth-layout">
    <main className="auth-main">
      <div className="auth-form">
        <Brand />
        <Link to="/" className="mt-4 block w-fit text-sm text-link">← Back to home</Link>
        <h1 className="mt-9 text-3xl font-semibold tracking-tight">{register ? 'Create your account' : 'Sign in to ValueLens'}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">
          {register ? 'Set up an account to track your credit card benefits.' : 'See the benefits you’ve used and what’s still available.'}
        </p>
        {notice && !register && <p className="mt-5 rounded-lg bg-tint px-3 py-2 text-sm text-brand" role="status">{notice}</p>}
        <form className="mt-7 grid gap-4" onSubmit={submit}>
          {register && <label className="field">Full name<input name="name" autoComplete="name" maxLength={100} required /></label>}
          <label className="field">Email address<input name="email" type="email" autoComplete="email" required /></label>
          <label className="field">Password<input name="password" type="password" key={String(register)}
            autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 6 : undefined}
            aria-describedby={register ? 'password-hint' : undefined} required /></label>
          {register && <p id="password-hint" className="-mt-2 text-xs text-muted">Use at least 6 characters.</p>}
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <button className="button primary mt-1 justify-center" disabled={busy}>
            {busy ? (register ? 'Creating account…' : 'Signing in…') : (register ? 'Create account' : 'Sign in')}
            {!busy && <ArrowRight size={17} aria-hidden="true" />}
          </button>
        </form>
        <p className="mt-6 text-sm text-muted">
          {register ? 'Already have an account?' : 'New to ValueLens?'}{' '}
          <button type="button" className="text-link" disabled={busy} onClick={() => {
            setRegister(value => !value)
            setError('')
          }}>{register ? 'Sign in' : 'Create an account'}</button>
        </p>
      </div>
    </main>
    <aside className="auth-aside">
      <div className="auth-aside-inner">
        <div className="auth-cards" aria-hidden="true">
          <div className="auth-card auth-card-back" />
          <div className="auth-card auth-card-front">
            <CreditCard size={24} strokeWidth={1.5} />
            <span className="card-chip" />
            <span className="font-medium tracking-[0.18em]">••••  ••••  ••••  2048</span>
          </div>
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">Your cards and their benefits</h2>
        <ul className="mt-5 grid gap-3.5 text-sm text-muted">
          <li className="flex items-center gap-3"><PieChart size={18} className="text-brand" aria-hidden="true" /> Track claimed and unused value</li>
          <li className="flex items-center gap-3"><ReceiptText size={18} className="text-brand" aria-hidden="true" /> See credits tied to your purchases</li>
        </ul>
      </div>
    </aside>
  </div>
}
