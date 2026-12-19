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
import { ArrowLeft, Download, Eye, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { Badge, FileIcon, Identifier } from '../components/FileUI'

function Commitment({ id }) {
  const record = useResource('/files/' + id + '/integrity')
  const chain = record.data?.chain_id
  const name = chain === 11155111 ? 'Ethereum Sepolia' : chain === 31337 ? 'Local Hardhat' : ''
  const hash = record.data?.transaction
  return <section className="panel space-y-3">
    <h2>{name ? name + ' commitment' : 'Blockchain commitment'}</h2>
    <ResourceState resource={record} layout="compact" message="Loading integrity records…" />
    {record.data && <>
      {chain === 11155111 && /^0x[0-9a-f]{64}$/i.test(hash) &&
        <a href={'https://sepolia.etherscan.io/tx/' + hash} target="_blank" rel="noopener noreferrer"
          className="inline-block py-2 text-sm">View transaction on Etherscan ↗</a>}
      <details><summary className="py-2 font-medium text-[#245c45]">Transaction details</summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.entries({ transaction: 'Transaction hash', contract: 'Contract address', manifest_sha256: 'Manifest SHA-256' })
            .map(([key, label]) => <div className="min-w-0" key={key}><dt className="muted">{label}</dt>
              <dd><Identifier label={label} value={record.data[key]} /></dd></div>)}
          <div><dt className="muted">Block number</dt><dd>{record.data.block ?? 'Unavailable'}</dd>
            <dt className="muted mt-2">Chain ID</dt><dd>{chain ?? 'Unavailable'}</dd></div>
        </dl>
      </details>
    </>}
  </section>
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
  const completed = file?.status === 'COMPLETED'
  return <div className="space-y-4">
    <Link className="inline-flex items-center gap-2 py-2" to={owner ? '/my-files' : '/shared-files'}><ArrowLeft size={16} />Back to files</Link>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    <ResourceState resource={detail} layout="details" message="Loading file details…" />
    {file && <>
      <section className="panel space-y-4">
        <div className="flex items-start gap-3"><FileIcon name={file.name} />
          <h1 className="min-w-0 text-xl sm:text-2xl">{file.name}</h1></div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge value={file.status} /><span className="muted">{size(file.size)} · Uploaded {date(file.created_at)}</span>
        </div>
        {completed && <div className="flex flex-wrap gap-2">
          <Link className="primary grow sm:grow-0" to={'/files/' + id + '/preview'} state={{ name: file.name }}>
            <Eye size={17} />Preview file</Link>
          {(owner || file.effective_permission === 'VIEW_DOWNLOAD') &&
            <button className="secondary grow sm:grow-0" disabled={busy} onClick={() => act(true)}><Download size={17} />Download</button>}
        </div>}
        {busy && <Pending>{busy}</Pending>}
        <details className="text-sm"><summary className="py-2 text-[#245c45]">File information</summary>
          <p>Version {file.version}</p><div className="max-w-sm"><span className="muted">File ID</span>
            <Identifier label="file ID" value={file.id} /></div>
        </details>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="panel flex min-w-0 flex-col items-start gap-3"><h2>Access permissions</h2>
          <p><Badge>{labels[file.effective_permission]}</Badge>{!owner && <> · Shared by <strong>{file.owner_username}</strong></>}</p>
          {completed && owner && <button className="secondary mt-auto" disabled={busy} onClick={() => setMode('share')}>
            <UserPlus size={16} />Share / manage access</button>}
        </section>
        <section className="panel flex flex-col items-start gap-3"><h2>Integrity verification</h2>
          <p className="muted">Last verification <Badge value={file.verification} /></p>
          {completed && <button className="secondary mt-auto" disabled={busy} onClick={() => act(false)}>
            <ShieldCheck size={16} />Verify integrity</button>}
        </section>
      </div>
      {completed && <Commitment id={id} />}
      {owner && <ReplicaDetails id={id} />}
      {owner && file.status !== 'DELETED' && <section className="panel flex flex-wrap items-center justify-between gap-3 border-red-100">
        <div><h2>File removal</h2><p className="muted">Revoke access and release managed storage copies.</p></div>
        <button className="secondary border-red-200 text-red-800 hover:bg-red-50" disabled={busy} onClick={() => setMode('delete')}>
          <Trash2 size={16} />{file.status.includes('CLEANUP') || file.status === 'DELETE_PENDING' ? 'Retry cleanup' : 'Delete file'}</button>
      </section>}
      {owner && mode && <FileDialog file={file} mode={mode} onClose={() => setMode('')} onDeleted={deleted}
        onDenied={() => { setMode(''); detail.reload() }} />}
    </>}
  </div>
}
