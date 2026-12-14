import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { request, transferTimeout } from '../services/api'
import { labels } from '../services/permissions'
import { useResource } from '../services/useResource'
import ResourceState from '../components/ResourceState'
import { Pending } from '../components/Loading'

function RasterPage({ base, number, zoom, revalidate }) {
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let url
    request(base + '/preview/' + number, { signal: controller.signal, responseType: 'blob', timeout: transferTimeout })
      .then(blob => {
        if (controller.signal.aborted) return
        if (blob.type !== 'image/png') throw new Error('Unexpected preview format.')
        url = URL.createObjectURL(blob)
        setResult({ url, retry })
      }).catch(error => {
        if (controller.signal.aborted) return
        if (error.status === 403 || (error.status === 404 && error.message === 'File unavailable')) revalidate()
        else setResult({ error: error.message, retry })
      })
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [base, number, retry, revalidate])
  if (!result || result.retry !== retry) return <Pending>Rendering page {number}…</Pending>
  if (result.error) return <div role="alert">{result.error} <button className="secondary" onClick={() => setRetry(r => r + 1)}>Retry page</button></div>
  return <div className="overflow-auto rounded-lg bg-[#eef2ec] p-2"><img alt={'Rendered page ' + number}
    src={result.url} className="mx-auto h-auto max-w-none" style={{ width: zoom + '%' }} /></div>
}

function Viewer({ base, metadata, revalidate }) {
  const [number, setNumber] = useState(1)
  const [zoom, setZoom] = useState(100)
  return <section className="panel space-y-4"><h1 className="break-all">{metadata.name}</h1>
    <p>Access · {labels[metadata.effective_permission]}</p>
    <div className="flex flex-wrap items-center gap-3">
      <button className="secondary" disabled={number <= 1} onClick={() => setNumber(n => n - 1)}>Previous</button>
      <span>Page {number} of {metadata.pages}</span>
      <button className="secondary" disabled={number >= metadata.pages} onClick={() => setNumber(n => n + 1)}>Next</button>
      <label>Zoom<select value={zoom} onChange={e => setZoom(Number(e.target.value))}>
        {[75, 100, 125, 150].map(n => <option key={n} value={n}>{n}%</option>)}</select></label>
    </div><RasterPage key={number} base={base} number={number} zoom={zoom} revalidate={revalidate} /></section>
}

export default function FilePreview() {
  const { id } = useParams()
  const base = '/files/' + id
  const meta = useResource(base + '/preview', false, transferTimeout)
  const { data, reload } = meta
  useEffect(() => {
    if (!data) return
    const controller = new AbortController()
    let busy = false
    async function recheck() {
      if (busy || document.hidden) return
      busy = true
      try {
        const file = await request(base, { signal: controller.signal })
        if (!controller.signal.aborted && file.effective_permission !== data.effective_permission) reload()
      } catch { if (!controller.signal.aborted) reload() }
      finally { busy = false }
    }
    const timer = setInterval(recheck, 30000)
    window.addEventListener('focus', recheck)
    return () => { clearInterval(timer); controller.abort(); window.removeEventListener('focus', recheck) }
  }, [base, data, reload])
  return <div className="space-y-5"><Link to={base}>Back to file details</Link>
    <ResourceState resource={meta} message="Preparing the file preview…" />
    {data && <Viewer base={base} metadata={data} revalidate={reload} />}</div>
}
