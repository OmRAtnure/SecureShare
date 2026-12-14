import { LoaderCircle } from 'lucide-react'

export function Pending({ children }) {
  return <span role="status" className="inline-flex items-center gap-2 text-sm">
    <LoaderCircle aria-hidden="true" size={17} className="shrink-0 motion-safe:animate-spin" />
    {children}
  </span>
}

function Rows({ compact = false }) {
  return <div className="divide-y divide-[#edf0eb]">
    {Array.from({ length: compact ? 3 : 5 }, (_, i) =>
      <div key={i} className="flex items-center gap-5 py-4">
        <div className="h-3 w-2/5 rounded bg-[#e4ece5]" />
        <div className="h-3 w-1/5 rounded bg-[#edf1ed]" />
        {!compact && <div className="hidden h-3 w-1/6 rounded bg-[#edf1ed] sm:block" />}
        <div className="ml-auto h-5 w-16 rounded-md bg-[#e4ece5]" />
      </div>)}
  </div>
}

export function Skeleton({ layout, message }) {
  return <div role="status">
    <span className="sr-only">{message}</span>
    <div aria-hidden="true" className="space-y-7 motion-safe:animate-pulse">
      {layout === 'dashboard' && <div className="grid gap-4 lg:grid-cols-3">
        {[1, 2, 3].map(i => <div key={i} className="panel flex items-center justify-between">
          <div className="w-2/3 space-y-3">
            <div className="h-3 w-24 rounded bg-[#e4ece5]" />
            <div className="h-8 w-16 rounded bg-[#e4ece5]" />
            <div className="h-3 w-4/5 rounded bg-[#edf1ed]" />
          </div>
          <div className="size-12 rounded-lg bg-[#edf3ee]" />
        </div>)}
      </div>}
      {layout === 'details' ? <div className="panel space-y-5">
        <div className="h-7 w-2/5 rounded bg-[#e4ece5]" />
        <div className="h-3 w-2/3 rounded bg-[#edf1ed]" />
        <div className="h-3 w-1/3 rounded bg-[#edf1ed]" />
        <div className="flex gap-3">{[1, 2, 3].map(i =>
          <div key={i} className="h-9 w-28 rounded-lg bg-[#e4ece5]" />)}</div>
      </div> : <div className={layout === 'dashboard' ? 'panel' : ''}>
        {layout === 'dashboard' && <div className="mb-4 h-5 w-32 rounded bg-[#e4ece5]" />}
        <Rows compact={layout === 'compact'} />
      </div>}
    </div>
  </div>
}
