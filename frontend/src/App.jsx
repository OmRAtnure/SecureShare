import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { cancelRequests, request } from './services/api'
import { Session } from './services/session'
import ResourceState from './components/ResourceState'
import { Pending } from './components/Loading'
import DashboardLayout from './layouts/DashboardLayout'
import Dashboard from './pages/Dashboard'
import MyFiles from './pages/MyFiles'
import IntegrityLogs from './pages/IntegrityLogs'
import UploadFile from './pages/UploadFile'
import AuthPage from './pages/AuthPage'
import FileDetails from './pages/FileDetails'
import FilePreview from './pages/FilePreview'

// A non-secret flag prevents automatic sign-in if logout could not reach FastAPI.
// Only the server can remove the HttpOnly credential.
const pendingKey = '__Host-secureshare-signout'
function pendingLogout() {
  try { return document.cookie.split('; ').includes(pendingKey + '=1') }
  catch { return false }
}
function markLogout(pending) {
  try { document.cookie = pendingKey + '=1; Path=/; Secure; SameSite=Strict; Max-Age=' + (pending ? 86400 : 0) }
  catch { /* Cookies may be blocked by browser policy. */ }
}
const warning = 'The server did not confirm token revocation. Retry sign out before leaving this device.'

export default function App() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const channel = useRef(null)
  const authenticated = useRef(false)
  const signingIn = useRef(false)
  const [notice, setNotice] = useState(() => pendingLogout() ? warning : '')
  const [phase, setPhase] = useState(() => pendingLogout() ? 'guest' : 'check')
  const [identity, setIdentity] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const current = identity?.path === pathname && identity.attempt === attempt ? identity : null
  const user = current?.user

  const end = useCallback((message, notify = true) => {
    authenticated.current = false
    signingIn.current = false
    cancelRequests()
    setIdentity(null)
    setPhase('guest')
    setNotice(message)
    if (notify) channel.current?.postMessage('logout')
  }, [])

  const retry = useCallback(() => {
    setAttempt(n => n + 1)
    setPhase('check')
  }, [])

  useEffect(() => {
    // Remove the old tab credential once. Never migrate it to a cookie in JS.
    try { sessionStorage.removeItem('secureshare.access_token') } catch { /* blocked storage */ }
    const expired = () => end('Your session has ended. Sign in again.')
    window.addEventListener('session-ended', expired)
    try {
      channel.current = new BroadcastChannel('secureshare.session')
      channel.current.onmessage = ({ data }) => {
        if (data === 'logout') end('', false)
        if (data === 'login') { cancelRequests(); setNotice(''); retry() }
      }
    } catch { /* Revalidate on focus and navigation without cross-tab messaging. */ }
    return () => {
      channel.current?.close()
      channel.current = null
      window.removeEventListener('session-ended', expired)
    }
  }, [end, retry])

  // Gate the initial URL and every protected navigation on the server's identity.
  useEffect(() => {
    if (phase !== 'check') return
    const controller = new AbortController()
    const { signal } = controller
    request('/auth/me', { signal }).then(user => {
      if (signal.aborted) return
      authenticated.current = true
      if (signingIn.current) channel.current?.postMessage('login')
      signingIn.current = false
      setIdentity({ path: pathname, attempt, user })
    }).catch(error => {
      if (signal.aborted) return
      if (error.status === 401) {
        const message = signingIn.current ? 'Session unavailable. Allow cookies for this site and sign in again.'
          : authenticated.current ? 'Your session has ended. Sign in again.' : ''
        end(message, authenticated.current)
      }
      else setIdentity({ path: pathname, attempt, error: error.message })
    })
    return () => controller.abort()
  }, [phase, pathname, attempt, end])

  useEffect(() => {
    if (!user) return
    const timeout = setTimeout(() => end('Your session has expired.'), Math.max(0, user.expires - Date.now()))
    const controller = new AbortController()
    const { signal } = controller
    function check() {
      if (pendingLogout()) return end('', false)
      request('/auth/me', { signal }).then(next => {
        if (!signal.aborted && (next.id !== user.id || next.expires !== user.expires)) retry()
      }).catch(error => {
        if (!signal.aborted && error.status === 401) end('Your session has ended. Sign in again.')
      })
    }
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearTimeout(timeout)
      controller.abort()
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }, [user, end, retry])

  async function login(username, password) {
    await request('/auth/login', { method: 'POST', data: new URLSearchParams({ username, password }) })
    markLogout(false)
    setNotice('')
    signingIn.current = true
    navigate('/', { replace: true })
    retry()
  }
  async function logout() {
    markLogout(true)
    end('')
    setPhase('leaving')
    try {
      await request('/auth/logout', { method: 'POST' })
      markLogout(false)
      setNotice('Signed out. The server revoked this session.')
    } catch (error) {
      if (error.status === 401) markLogout(false)
      setNotice(error.status === 401 ? 'This session has already ended.' : warning)
    } finally { setPhase('guest') }
  }
  if (phase !== 'guest' && !user) return <main className="grid min-h-screen place-items-center p-4">
    {phase === 'leaving' ? <Pending>Signing out…</Pending> : <div className="space-y-3">
      <ResourceState resource={{ loading: !current, error: current?.error, reload: retry }} message="Checking your session…" />
      {current?.error && <button className="secondary" onClick={logout}>Sign out</button>}
    </div>}
  </main>
  return <Session.Provider value={{ user, login, logout, notice, retryLogout: notice === warning }}>
    <Routes>
      {['login', 'register'].map(path => <Route key={path} path={'/' + path}
        element={user ? <Navigate to="/" replace /> : <AuthPage key={path} register={path === 'register'} />} />)}
      <Route element={user ? <DashboardLayout /> : <Navigate to="/login" replace />}>
        <Route index element={<Dashboard />} />
        <Route path="my-files" element={<MyFiles />} />
        <Route path="shared-files" element={<MyFiles key="shared" shared />} />
        <Route path="files/:id" element={<FileDetails key={pathname} />} />
        <Route path="files/:id/preview" element={<FilePreview key={pathname} />} />
        <Route path="integrity-logs" element={<IntegrityLogs />} />
        <Route path="upload" element={<UploadFile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Session.Provider>
}
