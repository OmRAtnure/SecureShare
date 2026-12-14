import { useEffect, useRef, useState } from 'react'
import { request, transferTimeout } from '../services/api'
import { useResource } from '../services/useResource'
import ResourceState from './ResourceState'
import { Pending } from './Loading'
import { labels } from '../services/permissions'

export default function FileDialog({ file, mode, onClose, onDeleted, onDenied }) {
  const dialog = useRef(null)
  const deleting = mode === 'delete'
  const base = '/files/' + file.id
  const resource = useResource(base + (deleting ? '/deletion-preview' : '/permissions'))
  const [username, setUsername] = useState('')
  const [recipient, setRecipient] = useState(null)
  const [level, setLevel] = useState('VIEW_ONLY')
  const [revoking, setRevoking] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  async function run(status, operation) {
    if (busy) return
    setBusy(status)
    setError('')
    setMessage('')
    try { await operation() } catch (e) {
      setError(e.message)
      if (e.status === 404 && e.message === 'File unavailable') onDenied()
    } finally { setBusy('') }
  }
  function lookup(e) {
    e.preventDefault()
    run('Looking up the recipient…', async () => {
      const found = await request('/users/lookup', { params: { username } })
      if (found.id === file.owner_id) throw new Error('Choose someone other than the owner.')
      setRecipient(found)
    })
  }
  function share() {
    run('Sharing the file…', async () => {
      const grant = await request(base + '/share', { method: 'POST', data: { recipient_id: recipient.id, permission_level: level } })
      if (!grant.active) throw new Error('The server did not confirm access.')
      setMessage('Access confirmed for ' + recipient.username + '.')
      setRecipient(null)
      setLevel('VIEW_ONLY')
      setUsername('')
      resource.reload()
    })
  }
  function revoke(id) {
    run('Revoking access…', async () => {
      await request(base + '/share/' + id, { method: 'DELETE' })
      setRevoking('')
      setMessage('Access revoked.')
      resource.reload()
    })
  }
  function change(grant, permission_level) {
    run('Updating permission…', async () => {
      const updated = await request(base + '/share/' + grant.recipient_id, {
        method: 'PATCH', data: { permission_level },
      })
      setMessage(updated.recipient_username + ' now has ' + labels[updated.permission_level] + ' access.')
      resource.reload()
    })
  }
  function remove() {
    run('Deleting the file and releasing managed copies…', async () => {
      const reply = await request(base, { method: 'DELETE', params: { confirm: resource.data.file_id }, timeout: transferTimeout })
      onDeleted(reply.status)
    })
  }
  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <div className="space-y-5"><h2 id="dialog-title">{deleting ? 'Confirm deletion' : 'Manage access'}</h2>
      <p className="break-all">{file.name}</p>
      <ResourceState resource={resource} layout="compact" message={deleting ? 'Loading deletion preview…' : 'Loading permissions…'} />
      {busy && <Pending>{busy}</Pending>}
      {resource.data && (deleting ? <>
        <p>SecureShare releases managed pins and revokes file access. Independent IPFS caches and previously downloaded plaintext may persist.</p>
        <p>Recorded status <strong>{resource.data.status}</strong></p>
        {resource.data.replicas.length ? <ul className="space-y-1 text-sm">{resource.data.replicas.map(r =>
          <li key={r.index + r.provider}>Chunk {r.index} · {r.provider} · {r.action.replaceAll('_', ' ')}</li>)}</ul> : <p>No recorded replicas.</p>}
        <button className="danger" disabled={busy || !resource.data.eligible} onClick={remove}>
          Confirm deletion</button></> : <>
        <form onSubmit={lookup} className="space-y-3"><label>Recipient username<input required value={username}
          pattern="[a-zA-Z0-9_.\-]{3,64}" disabled={busy}
          onChange={e => { setUsername(e.target.value); setRecipient(null) }} /></label>
          <button className="secondary" disabled={busy}>Find recipient</button></form>
        {recipient && <div><p className="break-all">{recipient.username}</p>
          <label>Share permission<select disabled={busy} value={level} onChange={e => setLevel(e.target.value)}>
            <option value="VIEW_ONLY">View Only</option><option value="VIEW_DOWNLOAD">View &amp; Download</option></select></label>
          <button className="primary mt-2" disabled={busy} onClick={share}>Confirm share</button></div>}
        <h3 className="font-semibold">Permissions</h3>
        {!resource.data.length && <p className="muted">No recipients yet.</p>}
        {resource.data.map(g => <div className="border-t pt-3" key={g.recipient_id}>
          <p className="break-all font-semibold">{g.recipient_username}</p><p>{g.active ? 'Active' : 'Revoked'}</p>
          {g.active ? <label>Permission for {g.recipient_username}<select disabled={busy} value={g.permission_level}
            onChange={e => change(g, e.target.value)}><option value="VIEW_ONLY">View Only</option>
            <option value="VIEW_DOWNLOAD">View &amp; Download</option></select></label> : <p>{labels[g.permission_level]}</p>}
          {g.active && (revoking === g.recipient_id ? <div className="flex gap-2">
            <button className="danger" disabled={busy} onClick={() => revoke(g.recipient_id)}>Confirm revocation</button>
            <button className="secondary" disabled={busy} onClick={() => setRevoking('')}>Cancel</button></div> :
            <button className="secondary" disabled={busy} onClick={() => setRevoking(g.recipient_id)}>Revoke access</button>)}</div>)}</>)}
      {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
      <button className="secondary" disabled={busy} onClick={onClose}>Close</button>
    </div></dialog>
}
