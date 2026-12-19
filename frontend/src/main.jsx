import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import App from './App'
import './index.css'

// Send only known route names, never file IDs, query parameters or fragments.
const publicPaths = new Set(['/', '/login', '/register', '/my-files', '/shared-files', '/upload', '/integrity-logs'])

function sanitizeEvent(event) {
  const { pathname } = new URL(event.url, window.location.origin)
  const path = pathname.replace(/^\/files\/[^/]+(\/preview)?$/, '/files/:id$1')
  if (!publicPaths.has(path) && path !== '/files/:id' && path !== '/files/:id/preview') return null
  return { ...event, url: window.location.origin + path }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Analytics beforeSend={sanitizeEvent} />
      <SpeedInsights beforeSend={sanitizeEvent} />
    </BrowserRouter>
  </React.StrictMode>
)
