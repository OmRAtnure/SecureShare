import { Link } from 'react-router-dom'

export default function StatCard({ to, title, value, description, icon: Icon, color }) {
  return (
    <Link to={to} className="block cursor-pointer rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-[#8db59d] hover:bg-[#fbfdfb] hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#245c45]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">{title}</p>
          <h3 className="text-3xl font-bold text-slate-800 mt-2">
            {value}
          </h3>
          <p className="text-xs text-slate-500 mt-2">{description}</p>
        </div>

        <div className={`p-3 rounded-lg ${color}`}>
          <Icon size={24} aria-hidden="true" />
        </div>
      </div>
    </Link>
  )
}
