import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.jsx'
import './styles.css'

const Demo = import.meta.env.DEV ? lazy(() => import('./preview/Demo.jsx')) : null
const isDemo = Demo && new URLSearchParams(window.location.search).get('demo') === '1'

createRoot(document.getElementById('root')).render(isDemo ?
  <Suspense fallback={<p role="status">Loading demo…</p>}><Demo /></Suspense> : <App />)
