import { useEffect, useRef } from 'react'
import { LogOut, Menu, ShieldCheck, Upload, X } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useSession } from '../services/session'
import Sidebar from './Sidebar'

const titles = { '/': 'Overview', '/my-files': 'My Files', '/shared-files': 'Shared With Me',
  '/integrity-logs': 'Activity', '/upload': 'Upload File' }

function Account() {
  const { user, logout } = useSession()
  return <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
    <span className="wrap-anywhere lg:truncate" title={user.username}>{user.username}</span>
    <button className="secondary shrink-0" onClick={logout}><LogOut size={16} /> Sign out</button>
  </div>
}

export default function Navbar() {
  const { pathname } = useLocation()
  const drawer = useRef(null)
  const close = () => drawer.current.close()
  useEffect(() => {
    const wide = matchMedia('(min-width: 64rem)')
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [])
  return <header className="border-b border-[#e6e9e4] bg-white">
    <div className="hidden min-h-[76px] items-center justify-between gap-4 px-8 lg:flex">
      <div className="shrink-0"><strong>{titles[pathname] || (pathname.endsWith('/preview') ? 'File preview' : 'File details')}</strong>
        <p className="muted">Private file workspace</p></div>
      <Account />
    </div>
    <div className="flex h-16 items-center justify-between pr-3 pl-1 lg:hidden">
      <button className="icon-button" aria-label="Open navigation" aria-haspopup="dialog"
        onClick={() => drawer.current.showModal()}><Menu size={22} /></button>
      <Link className="mr-auto flex items-center gap-1 font-semibold tracking-tight" to="/">
        <ShieldCheck className="text-[#245c45]" size={22} />SecureShare</Link>
      <Link to="/upload" className="primary px-3"><Upload size={16} />Upload</Link>
    </div>
    <dialog ref={drawer} aria-label="Workspace menu" className="drawer" onClick={e => {
      if (e.clientX > drawer.current.getBoundingClientRect().right) close()
    }}>
      <button className="icon-button absolute top-5 right-2" aria-label="Close navigation" onClick={close}><X /></button>
      <Sidebar close={close} />
      <div className="mt-8 border-t border-[#dde5dc] pt-5"><Account /></div>
    </dialog>
  </header>
}
