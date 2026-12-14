import { useState } from 'react'
import { useResource } from '../services/useResource'
import ResourceState from '../components/ResourceState'
import { date } from '../services/format'

export default function IntegrityLogs() {
  const audit = useResource('/audit', true)
  const [action, setAction] = useState('')
  const [outcome, setOutcome] = useState('')
  const rows = audit.data?.filter(r => (!action || r.action === action) && (!outcome || r.outcome === outcome))
  return <div className="space-y-6"><h1>Activity</h1><p className="muted">Your application audit history in PostgreSQL.</p>
    <section className="panel space-y-4"><div className="flex flex-wrap items-end gap-3">
      {[[action, setAction, 'action'], [outcome, setOutcome, 'outcome']].map(([value, set, key]) =>
        <label key={key} className="capitalize">{key}<select value={value} onChange={e => set(e.target.value)}>
          <option value="">All</option>{[...new Set(audit.data?.map(r => r[key]))].sort().map(s => <option key={s}>{s}</option>)}</select></label>)}
      <button className="secondary" disabled={audit.loading} onClick={audit.reload}>Refresh</button></div>
      <ResourceState resource={audit} layout="table" message="Loading activity…" />
      {rows && (rows.length ? <div className="overflow-x-auto"><table><thead><tr>
        <th>Time</th><th>Action</th><th>Outcome</th><th>File ID</th></tr></thead><tbody>{rows.map((r,i) =>
        <tr key={i}><td>{date(r.created_at)}</td><td>{r.action}</td><td>{r.outcome}</td><td className="break-all">{r.file_id || '—'}</td></tr>)}
      </tbody></table></div> : <p>No matching events.</p>)}</section></div>
}
