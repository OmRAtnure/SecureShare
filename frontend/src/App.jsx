import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { request, setToken } from './services/api'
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

function ProtectedWorkspace() {
  const identity = useResource('/auth/me')
  return identity.data ? <DashboardLayout /> : <main className="grid min-h-screen place-items-center">
    <ResourceState resource={identity} message="Checking your session…" />
  </main>
}

export default function App() {
  const [account, setAccount] = useState(null)
  const [notice, setNotice] = useState('')
  const [leaving, setLeaving] = useState(false)
  const location = useLocation()
  const end = useCallback((message) => {
    setToken('')
    setAccount(null)
    setNotice(message)
  }, [])
  useEffect(() => {
    const expired = () => end('Your session has ended. Sign in again.')
    window.addEventListener('session-ended', expired)
    return () => window.removeEventListener('session-ended', expired)
  }, [end])
  useEffect(() => {
    if (!account) return
    const timeout = setTimeout(() => end('Your session has expired.'), Math.max(0, account.expires - Date.now()))
    const check = () => { request('/auth/me').catch(() => {}) }
    window.addEventListener('focus', check)
    return () => { clearTimeout(timeout); window.removeEventListener('focus', check) }
  }, [account, end])
  async function login(username, password) {
    const reply = await request('/auth/login', { method: 'POST', data: new URLSearchParams({ username, password }) })
    const claims = JSON.parse(atob(reply.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    setToken(reply.access_token)
    try {
      const user = await request('/auth/me')
      setAccount({ user, expires: claims.exp * 1000 })
      setNotice('')
    } catch (error) { setToken(''); throw error }
  }
  async function logout() {
    setLeaving(true)
    try {
      await request('/auth/logout', { method: 'POST' })
      end('Signed out. The server revoked this session.')
    } catch (error) {
      end(error.status === 401 ? 'This session has already ended.' :
        'Signed out on this device. The server did not confirm token revocation.')
    } finally { setLeaving(false) }
  }
  if (leaving) return <main className="grid min-h-screen place-items-center"><Pending>Signing out…</Pending></main>
  return <Session.Provider value={{ user: account?.user, login, logout, notice }}>
    <Routes>
      {['login', 'register'].map(path => <Route key={path} path={'/' + path}
        element={account ? <Navigate to="/" replace /> : <AuthPage key={path} register={path === 'register'} />} />)}
      <Route element={account ? <ProtectedWorkspace key={location.pathname} /> : <Navigate to="/login" replace />}>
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
