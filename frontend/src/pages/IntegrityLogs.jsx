import { useState } from 'react'
import { useResource } from '../services/useResource'
import ResourceState from '../components/ResourceState'
import { Badge, Identifier } from '../components/FileUI'
import { date } from '../services/format'
import { labels } from '../services/permissions'

const events = {
  REGISTER: 'Account registration', LOGIN: 'Sign in', LOGOUT: 'Sign out', UPLOAD: 'File upload',
  VERIFY: 'Integrity check', ACCESS: 'File access', PREVIEW: 'File preview', DOWNLOAD: 'File download',
  DELETE: 'File deletion', CHANGE_PERMISSION: 'Permission change', REVOKE: 'Access revocation',
  SHARE: 'File sharing', DENIED_VIEW_ONLY: 'Blocked by View Only', DELETE_PENDING: 'Cleanup pending',
  ...labels,
}
function readable(value) {
  return events[value] || value[0] + value.slice(1).toLowerCase().replaceAll('_', ' ')
}

export default function IntegrityLogs() {
  const audit = useResource('/audit', true)
  const [action, setAction] = useState('')
  const [outcome, setOutcome] = useState('')
  const rows = audit.data?.filter(r => (!action || r.action === action) && (!outcome || r.outcome === outcome))
  return <div className="space-y-6"><div><h1>Activity</h1>
    <p className="muted mt-2">Sign-ins, file operations and access changes for your account.</p></div>
    <section className="panel space-y-4"><div className="flex flex-wrap items-end gap-3">
      {[[action, setAction, 'action'], [outcome, setOutcome, 'outcome']].map(([value, set, key]) =>
        <label key={key} className="grow basis-40 capitalize">{key}<select aria-label={key} value={value} onChange={e => set(e.target.value)}>
          <option value="">All</option>{[...new Set(audit.data?.map(r => r[key]))].sort().map(s =>
            <option key={s} value={s}>{readable(s)}</option>)}</select></label>)}
      <button className="secondary" disabled={audit.loading} onClick={audit.reload}>Refresh</button></div>
      <ResourceState resource={audit} layout="table" message="Loading activity…" />
      {rows && (rows.length ? <table className="table-fixed max-md:block">
        <thead className="max-md:sr-only"><tr><th>Action</th><th>Outcome</th><th className="w-1/3">File</th><th>Time</th></tr></thead>
        <tbody className="max-md:block">{rows.map(r =>
          <tr key={[r.created_at, r.file_id, r.action, r.outcome].join('/')} className="max-md:grid max-md:gap-2 max-md:border-b max-md:border-[#e1e7df] max-md:py-4 max-md:[&_td]:border-0 max-md:[&_td]:p-0">
            <td className="font-semibold">{readable(r.action)}</td>
            <td><Badge value={r.outcome}>{readable(r.outcome)}</Badge></td>
            <td>{r.file_name || (r.file_id ? <Identifier label="file ID" value={r.file_id} /> : '—')}</td>
            <td className="muted"><time dateTime={r.created_at}>{date(r.created_at)}</time></td>
          </tr>)}</tbody></table> : <p className="muted py-6">No matching events.</p>)}</section></div>
}
