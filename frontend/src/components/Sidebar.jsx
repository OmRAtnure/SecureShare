import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Folder,
  Share2,
  Clock3,
  ShieldCheck,
  Upload,
} from 'lucide-react'

const navigation = [
  { name: 'Overview', path: '/', icon: LayoutDashboard },
  { name: 'My Files', path: '/my-files', icon: Folder },
  { name: 'Upload', path: '/upload', icon: Upload },
  { name: 'Shared With Me', path: '/shared-files', icon: Share2 },
  { name: 'Activity', path: '/integrity-logs', icon: Clock3 },
]

export default function Sidebar({ close }) {
  return (
    <aside className={close ? '' : 'hidden lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-60 overflow-auto border-r border-[#e6e9e4] bg-white px-5 py-7'}>
      <div className="mb-9 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#245c45] text-white">
          <ShieldCheck size={21} />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#202923]">
            SecureShare
          </h1>
          <p className="text-xs text-[#58675d]">Private file workspace</p>
        </div>
      </div>

      <p className="mb-4 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#58675d]">
        Workspace
      </p>

      <nav className="space-y-1">
        {navigation.map((item) => {
          const Icon = item.icon

          return (
            <NavLink
              key={item.path}
              onClick={close}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors ${
                  isActive
                    ? 'bg-[#edf3ee] font-semibold text-[#245c45]'
                    : 'text-[#58675d] hover:bg-[#f6f7f3] hover:text-[#202923]'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.8} />
              {item.name}
            </NavLink>
          )
        })}
      </nav>

    </aside>
  )
}
