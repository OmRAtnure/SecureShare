import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { request, transferTimeout } from '../services/api'
import { labels } from '../services/permissions'
import { useResource } from '../services/useResource'
import ResourceState from '../components/ResourceState'
import { Pending } from '../components/Loading'
import { ArrowLeft, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'

function Sheet({ children }) {
  return <div className="mx-auto aspect-[1/1.414] max-w-3xl space-y-5 bg-white p-6 shadow-sm">
    <Pending>{children}</Pending>
    <div className="space-y-4 motion-safe:animate-pulse" aria-hidden="true">
      <div className="mb-8 h-6 w-2/3 rounded bg-[#dfe9df]" />
      {Array.from({ length: 9 }, (_, i) => <div key={i}
        className="h-3 rounded bg-[#edf2ec] even:w-5/6" />)}
    </div>
  </div>
}

function RasterPage({ base, number, zoom, revalidate }) {
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let url
    request(base + '/preview/' + number, { signal: controller.signal, responseType: 'blob', timeout: transferTimeout })
      .then(async blob => {
        if (controller.signal.aborted) return
        if (blob.type !== 'image/png') throw new Error('Unexpected preview format.')
        url = URL.createObjectURL(blob)
        const image = new Image()
        image.src = url
        try { await image.decode() }
        catch { throw new Error('Could not display the rendered page.') }
        if (!controller.signal.aborted) setResult({ url, retry })
      }).catch(error => {
        if (controller.signal.aborted) return
        if (error.status === 403 || (error.status === 404 && error.message === 'File unavailable')) revalidate()
        else setResult({ error: error.message, retry })
      })
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [base, number, retry, revalidate])
  if (!result || result.retry !== retry) return <Sheet>Rendering page {number}…</Sheet>
  if (result.error) return <div role="alert" className="space-y-3"><p>{result.error}</p>
    <button className="secondary" onClick={() => setRetry(r => r + 1)}>Retry page</button></div>
  return <img alt={'Rendered page ' + number} src={result.url} className="mx-auto h-auto max-w-none shadow-sm"
    style={{ width: zoom + '%' }} />
}

function Viewer({ base, meta }) {
  const [number, setNumber] = useState(1)
  const [zoom, setZoom] = useState(100)
  const pages = meta.data?.pages
  return <>
    <div className="flex flex-wrap items-center justify-between gap-1 border-y border-[#dce5dd] px-1 py-1 sm:px-4">
      <div className="flex items-center text-sm tabular-nums">
        <button className="icon-button" aria-label="Previous" disabled={!pages || number <= 1}
          onClick={() => setNumber(n => n - 1)}><ChevronLeft size={20} /></button>
        <select aria-label="Page number" className="mt-0 w-auto max-w-20 border-none px-0 text-center text-sm text-[#245c45] sm:max-w-none"
          disabled={!pages || pages === 1} value={number} onChange={e => setNumber(Number(e.target.value))}>
          {Array.from({ length: pages || 1 }, (_, i) =>
            <option key={i} value={i + 1}>{i + 1} / {pages || '…'}</option>)}
        </select>
        <button className="icon-button" aria-label="Next" disabled={!pages || number >= pages}
          onClick={() => setNumber(n => n + 1)}><ChevronRight size={20} /></button>
      </div>
      <div className="flex items-center">
        <button className="icon-button" aria-label="Zoom out" disabled={zoom <= 50}
          onClick={() => setZoom(z => z - 25)}><Minus size={18} /></button>
        <button className="icon-button w-12 px-0 tabular-nums sm:w-24" aria-label="Fit to width" title="Fit to width" onClick={() => setZoom(100)}>
          <span aria-live="polite">{zoom === 100 ? <>Fit<span className="hidden sm:inline"> to width</span></> : zoom + '%'}</span>
        </button>
        <button className="icon-button" aria-label="Zoom in" disabled={zoom >= 300}
          onClick={() => setZoom(z => z + 25)}><Plus size={18} /></button>
      </div>
    </div>
    <div key={number} role="region" tabIndex={0} aria-label="Document page"
      className="min-h-0 grow overflow-auto overscroll-contain bg-[#e6ece6] p-1 focus-visible:-outline-offset-2 sm:p-4">
      {meta.loading ? <Sheet>Preparing the file preview…</Sheet> : meta.error ? <ResourceState resource={meta} /> :
        <RasterPage base={base} number={number} zoom={zoom} revalidate={meta.reload} />}
    </div>
  </>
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
  const { state } = useLocation()
  return <section className="-mx-3 -my-5 flex h-[calc(100dvh-65px)] min-h-80 flex-col bg-white sm:-m-3 sm:h-[calc(100dvh-90px)] sm:rounded-xl sm:border sm:border-[#e1e7df] lg:h-[calc(100dvh-103px)] xl:h-[calc(100dvh-127px)]">
    <div className="flex items-center gap-2 px-2 py-2 sm:px-4">
      <Link className="icon-button shrink-0" aria-label="Back to file details" to={base}><ArrowLeft size={20} /></Link>
      <h1 className="line-clamp-2 min-w-0 grow text-base sm:text-lg" title={data?.name}>
        {data?.name || (meta.loading && state?.name) || 'File preview'}</h1>
      {data && <span className="muted max-w-24 shrink-0 text-right text-xs sm:max-w-none">{labels[data.effective_permission]}</span>}
    </div>
    <Viewer base={base} meta={meta} />
  </section>
}
