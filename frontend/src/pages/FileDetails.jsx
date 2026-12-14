import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { request, downloadFile, transferTimeout } from '../services/api'
import { useResource } from '../services/useResource'
import { useSession } from '../services/session'
import { size, date } from '../services/format'
import ResourceState from '../components/ResourceState'
import { Pending } from '../components/Loading'
import FileDialog from '../components/FileDialog'
import ReplicaDetails from './StorageNodes'
import { labels } from '../services/permissions'

function Integrity({ id }) {
  const record = useResource('/files/' + id + '/integrity')
  const [copy, setCopy] = useState('')
  const fields = { last_verification: 'Last verification', manifest_sha256: 'Manifest SHA-256', transaction: 'Transaction hash',
    block: 'Block number', contract: 'Contract address', chain_id: 'Chain ID' }
  return <section className="panel space-y-3"><h2>Local Hardhat commitment</h2>
    <ResourceState resource={record} layout="compact" message="Loading integrity records…" />
    {record.data && <dl>{Object.entries(fields).map(([key,label]) => <div className="border-b border-[#edf0eb] py-2" key={key}>
      <dt className="muted">{label}</dt><dd className="break-all">{record.data[key] ?? 'Unavailable'}
        {['transaction','contract','manifest_sha256'].includes(key) && <button className="secondary ml-2" aria-label={'Copy ' + label}
          onClick={async () => { try { await navigator.clipboard.writeText(record.data[key]); setCopy(label + ' copied.') }
            catch { setCopy('Select the value to copy it manually.') } }}>Copy</button>}</dd></div>)}</dl>}
    {copy && <p role="status">{copy}</p>}</section>
}

export default function FileDetails() {
  const { id } = useParams()
  const { user } = useSession()
  const detail = useResource('/files/' + id)
  const file = detail.data
  const owner = file?.owner_id === user.id
  const [mode, setMode] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function act(download) {
    if (busy) return
    setBusy(download ? 'Preparing your verified download…' : 'Verifying file integrity…')
    setError('')
    setMessage('')
    try {
      if (download) { await downloadFile(file); setMessage('Download started.') }
      else {
        const result = await request('/files/' + id + '/verify', { method: 'POST', timeout: transferTimeout })
        setMessage('Verification result: ' + result.verification)
      }
    } catch (e) { setError(e.message) } finally { setBusy(''); detail.reload() }
  }
  function deleted(status) {
    setMode('')
    setMessage(status === 'DELETED' ? 'Deletion confirmed.' : 'Cleanup status: ' + status + '. Inspect replicas and retry cleanup.')
    detail.reload()
  }
  return <div className="space-y-5"><Link to={file && owner ? '/my-files' : '/shared-files'}>Back to files</Link>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    <ResourceState resource={detail} layout="details" message="Loading file details…" />{file && <>
      <section className="panel space-y-4"><h1 className="break-all">{file.name}</h1>
        <p className="muted break-all">File ID · {file.id}</p><p>{size(file.size)} · Uploaded {date(file.created_at)}</p>
        <p>Status <strong>{file.status}</strong> · Last verification <strong>{file.verification}</strong></p>
        <div className="flex flex-wrap gap-2">{file.status === 'COMPLETED' && <>
          <Link className="primary" to={'/files/' + id + '/preview'}>Preview file</Link>
          <span className="self-center">{labels[file.effective_permission]}</span>
          {(owner || file.effective_permission === 'VIEW_DOWNLOAD') &&
            <button className="secondary" disabled={busy} onClick={() => act(true)}>Download</button>}
          <button className="secondary" disabled={busy} onClick={() => act(false)}>Verify integrity</button>
          {owner && <button className="secondary" disabled={busy} onClick={() => setMode('share')}>Share / manage access</button>}</>}
          {owner && file.status !== 'DELETED' && <button className="secondary" disabled={busy} onClick={() => setMode('delete')}>
            {file.status.includes('CLEANUP') || file.status === 'DELETE_PENDING' ? 'Retry cleanup' : 'Delete file'}</button>}
        </div>{busy && <Pending>{busy}</Pending>}</section>
      {file.status === 'COMPLETED' && <Integrity id={id} />}
      {owner && <ReplicaDetails id={id} />}
      {owner && mode && <FileDialog file={file} mode={mode} onClose={() => setMode('')} onDeleted={deleted}
        onDenied={() => { setMode(''); detail.reload() }} />}
    </>}</div>
}
