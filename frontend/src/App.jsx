import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { request, revokeSession, setToken, watchSession } from './services/api'
import { Session } from './services/session'
import { useResource } from './services/useResource'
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

function ProtectedWorkspace({ logout }) {
  const identity = useResource('/auth/me')
  if (identity.data) return <Session.Provider value={{ user: identity.data, logout }}>
    <DashboardLayout />
  </Session.Provider>
  return <main className="grid min-h-screen place-items-center p-4">
    <div className="space-y-3">
      <ResourceState resource={identity} message="Checking your session…" />
      {identity.error && <button className="secondary" onClick={logout}>Sign out</button>}
    </div>
  </main>
}

export default function App() {
  const [session, setSession] = useState()
  const [notice, setNotice] = useState('')
  const [leaving, setLeaving] = useState(false)
  const location = useLocation()
  const end = useCallback((message) => {
    setToken('')
    setSession(null)
    setNotice(message)
  }, [])
  useEffect(() => {
    const stop = watchSession(next => {
      setSession(next)
      setNotice('')
    })
    const expired = () => end('Your session has ended. Sign in again.')
    window.addEventListener('session-ended', expired)
    return () => { stop?.(); window.removeEventListener('session-ended', expired) }
  }, [end])
  useEffect(() => {
    if (!session) return
    const timeout = setTimeout(() => end('Your session has expired.'), Math.max(0, session.expires - Date.now()))
    const check = () => { request('/auth/me').catch(() => {}) }
    window.addEventListener('focus', check)
    return () => { clearTimeout(timeout); window.removeEventListener('focus', check) }
  }, [session, end])
  async function login(username, password) {
    const reply = await request('/auth/login', { method: 'POST', data: new URLSearchParams({ username, password }) })
    const next = setToken(reply.access_token)
    if (!next) throw new Error('Invalid or expired session. Sign in again.')
    setSession(next)
    setNotice('')
  }
  async function logout() {
    setLeaving(true)
    setSession(null)
    try {
      await revokeSession()
      setNotice('Signed out. The server revoked this session.')
    } catch (error) {
      setNotice(error.status === 401 ? 'This session has already ended.' :
        'Signed out on this device. The server did not confirm token revocation.')
    } finally { setLeaving(false) }
  }
  if (session === undefined || leaving) return <main className="grid min-h-screen place-items-center">
    <Pending>{leaving ? 'Signing out…' : 'Checking your session…'}</Pending>
  </main>
  return <Session.Provider value={{ login, notice }}>
    <Routes>
      {['login', 'register'].map(path => <Route key={path} path={'/' + path}
        element={session ? <Navigate to="/" replace /> : <AuthPage key={path} register={path === 'register'} />} />)}
      <Route element={session ? <ProtectedWorkspace key={session.id + location.pathname} logout={logout} /> : <Navigate to="/login" replace />}>
        <Route index element={<Dashboard />} />
        <Route path="my-files" element={<MyFiles />} />
        <Route path="shared-files" element={<MyFiles key="shared" shared />} />
        <Route path="files/:id" element={<FileDetails key={location.pathname} />} />
        <Route path="files/:id/preview" element={<FilePreview key={location.pathname} />} />
        <Route path="integrity-logs" element={<IntegrityLogs />} />
        <Route path="upload" element={<UploadFile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Session.Provider>
}
