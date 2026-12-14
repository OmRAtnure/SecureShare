import ResourceState from '../components/ResourceState'
import { useResource } from '../services/useResource'
import { date } from '../services/format'

export default function ReplicaDetails({ id }) {
  const replicas = useResource('/files/' + id + '/replicas')
  const r = replicas.data
  return <section className="panel space-y-3"><h2>Storage replicas</h2>
    <p className="muted">Recorded Pinata and Filebase inspections. Fully replicated files can be retrieved through either provider. New uploads require both.</p>
    <ResourceState resource={replicas} layout="table" message="Loading storage replicas…" />
    {r && <><p>{r.confirmed_replicas} confirmed replicas · Target {r.target_per_chunk} per chunk</p>
      <p>Fully replicated at last check: <strong>{r.fully_replicated_at_last_check ? 'Yes' : 'No'}</strong></p>
      {r.chunks.length ? <div className="overflow-x-auto"><table><thead><tr>{['Chunk','Provider','CID','Recorded status','Verified','Error'].map(s => <th key={s}>{s}</th>)}</tr></thead>
      <tbody>{r.chunks.flatMap(c => c.replicas.map(p => <tr key={c.index + p.provider}><td>{c.index}</td><td>{p.provider}</td>
        <td className="break-all font-mono">{p.cid || '—'}</td><td>{p.status}</td><td>{date(p.verified_at)}</td><td>{p.error || '—'}</td></tr>))}</tbody></table></div>
        : <p>No chunks recorded.</p>}</>}
  </section>
}
