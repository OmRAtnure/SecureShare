import ResourceState from '../components/ResourceState'
import { Badge, Identifier } from '../components/FileUI'
import { useResource } from '../services/useResource'
import { date } from '../services/format'

const providers = { pinata: 'Pinata', filebase: 'Filebase' }

export default function ReplicaDetails({ id }) {
  const replicas = useResource('/files/' + id + '/replicas')
  const r = replicas.data
  return <section className="panel space-y-3"><h2>Storage replicas</h2>
    <ResourceState resource={replicas} layout="compact" message="Loading storage replicas…" />
    {r && <>
      <p>{r.confirmed_replicas} confirmed replicas · Target {r.target_per_chunk} per chunk</p>
      <p className="muted">Fully replicated at last check: <strong>{r.fully_replicated_at_last_check ? 'Yes' : 'No'}</strong></p>
      {r.chunks.length ? r.chunks.map(chunk => <div key={chunk.index}>
        <h3 className="mb-2 font-semibold">Chunk {chunk.index}</h3>
        <div className="grid gap-3 sm:grid-cols-2">{chunk.replicas.map(p =>
          <article key={p.provider} className="min-w-0 rounded-lg border border-[#dfe7de] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{providers[p.provider] || p.provider}</strong><Badge value={p.status} />
            </div>
            <div className="mt-2 flex items-baseline gap-2"><span className="muted">CID</span>
              <div className="min-w-0 grow"><Identifier value={p.cid} label="CID" /></div></div>
            <p className="muted">Verified · {date(p.verified_at)}</p>
            {p.error && <p className="mt-2 text-sm text-red-800">{p.error.replaceAll('_', ' ')}</p>}
          </article>)}</div>
      </div>) : <p>No chunks recorded.</p>}</>}
  </section>
}
