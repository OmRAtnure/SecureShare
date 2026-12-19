import { useRef, useState } from 'react'
import { Check, Copy, Ellipsis, File, FileImage, FileSpreadsheet, FileText } from 'lucide-react'
import { fileType } from '../services/format'

const icons = { Image: FileImage, PDF: FileText, Document: FileText, Spreadsheet: FileSpreadsheet }

export function FileIcon({ name }) {
  const Icon = icons[fileType(name)] || File
  return <span className="inline-grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf5ee] text-[#245c45]">
    <Icon size={19} aria-hidden="true" /></span>
}

export function Badge({ value, children }) {
  const color = ['COMPLETED','SUCCESS','VERIFIED','PINNED','ACTIVE'].includes(value) ? 'bg-[#e4f4e9] text-[#1c6039]'
    : /ERROR|DENIED|FAIL|REJECTED|CORRUPT|MISMATCH/.test(value) ? 'bg-red-50 text-red-800'
    : /PENDING|UNCONFIRMED|WRITING/.test(value) ? 'bg-amber-50 text-amber-900'
    : 'bg-slate-100 text-slate-700'
  return <span className={'inline-block max-w-full rounded-md px-2 py-1 text-xs font-medium wrap-anywhere ' + color}>
    {children || value?.replaceAll('_', ' ')}</span>
}

// Inline disclosure keeps every action in the scrollable dialog, including at high zoom.
export function Actions({ label, disabled, children }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  return <div className="flex flex-col items-end [&>button]:absolute [&>button]:top-3 [&>button]:right-0" onKeyDown={e => {
    if (open && e.key === 'Escape') { e.preventDefault(); setOpen(false); trigger.current.focus() }
  }}>
    <button ref={trigger} className="icon-button" aria-label={label} aria-expanded={open}
      disabled={disabled} onClick={() => setOpen(!open)}><Ellipsis /></button>
    {open && <div className="mt-1 flex w-full flex-wrap justify-end gap-2 rounded-lg bg-[#f4f7f3] p-2">{children}</div>}
  </div>
}

export function Identifier({ value, label }) {
  const [message, setMessage] = useState('')
  if (!value) return <span className="muted">Unavailable</span>
  async function copy() {
    try { await navigator.clipboard.writeText(value); setMessage('Copied') }
    catch { setMessage('Expand and select the value to copy manually.') }
  }
  return <div className="flex min-w-0 flex-wrap items-start gap-1 text-sm">
    <details className="min-w-0 grow basis-36 open:basis-full">
      <summary className="cursor-pointer py-3 font-mono text-xs text-[#245c45]" aria-label={'Inspect ' + label}>
        {value.length > 19 ? value.slice(0, 9) + '…' + value.slice(-6) : value}</summary>
      <code className="block select-all wrap-anywhere">{value}</code>
    </details>
    <button className="icon-button" aria-label={'Copy ' + label} onClick={copy}>
      {message === 'Copied' ? <Check size={16} /> : <Copy size={16} />} Copy</button>
    {message && <span className="muted w-full" role="status">{message}</span>}
  </div>
}
