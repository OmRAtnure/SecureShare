import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useSession } from '../services/session'
import { request } from '../services/api'
import { Pending } from '../components/Loading'

export default function AuthPage({ register }) {
  const { login, notice, retryLogout, logout } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const { username, password } = Object.fromEntries(new FormData(event.currentTarget))
    if (register && (Array.from(password).length < 12 || Array.from(password).length > 128)) {
      setError('Choose a password with 12 to 128 characters.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (register) {
        await request('/auth/register', { method: 'POST', data: { username, password } })
        navigate('/login', { state: { registered: true } })
      } else await login(username, password)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <main className="min-h-screen grid place-items-center p-5"><section className="panel w-full max-w-md space-y-6">
    <div className="flex items-center gap-2 font-semibold text-[#245c45]"><ShieldCheck /> SecureShare</div>
    <h1>{register ? 'Create an account' : 'Sign in'}</h1>
    {notice && <p role="status">{notice}</p>}
    {retryLogout && <button className="secondary" onClick={logout}>Retry sign out</button>}
    {!register && location.state?.registered && <p role="status">Account created. Sign in to continue.</p>}
    <form className="space-y-4" onSubmit={submit}>
      <label>Username<input name="username" autoComplete="username" required pattern={register ? '[a-zA-Z0-9_.\\-]{3,64}' : undefined} /></label>
      {register && <p className="muted">Use 3–64 letters, numbers, periods, underscores or hyphens.</p>}
      <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required /></label>
      {register && <p className="muted">Use 12–128 characters.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary w-full" disabled={busy}>
        {busy ? <Pending>{register ? 'Creating your account…' : 'Signing in…'}</Pending>
          : register ? 'Create account' : 'Sign in'}
      </button>
    </form>
    <Link to={register ? '/login' : '/register'}>{register ? 'Back to sign in' : 'Create an account'}</Link>
  </section></main>
}
