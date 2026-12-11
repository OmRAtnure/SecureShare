import { LogOut } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useSession } from '../services/session'

const titles = { '/': 'Overview', '/my-files': 'My Files', '/shared-files': 'Shared With Me',
  '/integrity-logs': 'Activity', '/upload': 'Upload File' }
export default function Navbar() {
  const { user, logout } = useSession()
  const { pathname } = useLocation()
  return <header className="flex min-h-[76px] items-center justify-between gap-4 border-b border-[#e6e9e4] bg-white px-4 sm:px-8">
    <div><strong>{titles[pathname] || 'File details'}</strong><p className="muted">Private file workspace</p></div>
    <div className="flex min-w-0 items-center gap-3"><span className="truncate">{user.username}</span>
      <button className="secondary shrink-0" onClick={logout}><LogOut size={16} /> Sign out</button></div>
  </header>
}
