import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { errorMessage, listData } from '../services/api.js'

export function Brand() {
  return <span className="brand-lockup"><img src={import.meta.env.BASE_URL + 'valuelens-logo.png'} alt="ValueLens" /></span>
}

export function PageHeading({ title, children, action }) {
  return <div className="page-heading">
    <div>
      <h1>{title}</h1>
      {children && <p className="mt-2 text-sm text-muted">{children}</p>}
    </div>
    {action}
  </div>
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return <section className="surface grid justify-items-center px-5 py-12 text-center sm:py-16">
    <span className="mb-4 grid size-12 place-items-center rounded-xl bg-tint text-brand"><Icon size={23} aria-hidden="true" /></span>
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{children}</p>
    {action && <div className="mt-5">{action}</div>}
  </section>
}

export function RequestState({ error, retry, loading, fallback }) {
  if (loading) return <p className="surface px-5 py-6 text-sm text-muted" role="status">Loading…</p>
  if (!error) return null
  return <div className="surface px-5 py-6">
    <p className="text-sm text-danger" role="alert">{errorMessage(error, fallback)}</p>
    {retry && <button type="button" className="button mt-3" onClick={retry}>Try again</button>}
  </div>
}

export function Modal({ title, onClose, busy, children, wide = false }) {
  const dialogRef = useRef(null)
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return <dialog ref={dialogRef} aria-labelledby="modal-title" className={wide ? 'dialog dialog-wide' : 'dialog'} onCancel={event => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <header className="mb-5 flex items-center justify-between gap-3">
      <h2 id="modal-title" className="text-xl font-semibold tracking-tight">{title}</h2>
      <button type="button" className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}>
        <X size={18} aria-hidden="true" />
      </button>
    </header>
    {children}
  </dialog>
}

export function useList(api, path) {
  return useResource(api, path, listData)
}

export function useResource(api, path, select) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then(select).then(rows => {
      if (!controller.signal.aborted) setData(rows)
    }).catch(error => {
      if (!controller.signal.aborted) setError(error)
    })
    return () => controller.abort()
  }, [api, path, select, attempt])

  function retry() {
    setError(null)
    setData(null)
    setAttempt(value => value + 1)
  }

  return { data, setData, error, retry, loading: !data && !error }
}
