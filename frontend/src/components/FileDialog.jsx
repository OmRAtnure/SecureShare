import { useEffect, useRef, useState } from 'react'
import { request, transferTimeout } from '../services/api'
import { useResource } from '../services/useResource'
import ResourceState from './ResourceState'
import { Pending } from './Loading'
import { labels } from '../services/permissions'
import { Search, X } from 'lucide-react'
import { Actions, Badge, FileIcon } from './FileUI'

function Avatar({ name }) {
  return <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e3f0e7] font-semibold text-[#245c45]">
    {name.slice(0, 2).toUpperCase()}</span>
}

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
    // Some mobile browsers shrink only the visual viewport when the keyboard opens.
    const viewport = window.visualViewport
    function resize() {
      if (!viewport || window.innerWidth >= 640) return node.style.removeProperty('height')
      node.style.height = viewport.height + 'px'
      if (node.contains(document.activeElement)) {
        const target = document.activeElement.closest('form') || document.activeElement
        target.scrollIntoView({ block: 'nearest' })
      }
    }
    resize()
    viewport?.addEventListener('resize', resize)
    return () => { viewport?.removeEventListener('resize', resize); node.close() }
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
    const query = username.trim()
    if (!/^[a-zA-Z0-9_.-]{3,64}$/.test(query)) {
      setMessage('')
      setError('Use 3–64 letters, numbers, periods, underscores or hyphens.')
      return
    }
    run('Looking up the recipient…', async () => {
      const found = await request('/users/lookup', { params: { username: query } })
      if (found.id === file.owner_id) throw new Error('Choose someone other than the owner.')
      if (resource.data.some(g => g.active && g.recipient_id === found.id))
        throw new Error('This person already has access. Use their actions below to change it.')
      setLevel('VIEW_ONLY')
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
  return <dialog ref={dialog} className="file-dialog" aria-labelledby="dialog-title"
    onCancel={e => { e.preventDefault(); if (!busy) onClose() }}>
    <header><h2 id="dialog-title">{deleting ? 'Confirm deletion' : 'Manage access'}</h2>
      <button className="icon-button" disabled={busy} aria-label="Close" onClick={onClose}><X size={20} /></button>
    </header>
    <div className="overflow-y-auto overscroll-contain p-4 sm:p-6">
      <div className="mb-5 flex items-center gap-3 font-semibold"><FileIcon name={file.name} />{file.name}</div>
      <ResourceState resource={resource} layout="compact" message={deleting ? 'Loading deletion preview…' : 'Loading permissions…'} />
      {resource.data && (deleting ? <div className="space-y-4">
        <p>SecureShare releases managed pins and revokes file access. Independent IPFS caches and previously downloaded plaintext may persist.</p>
        <p>Recorded status <Badge value={resource.data.status} /></p>
        {resource.data.replicas.length ? <ul className="space-y-1 text-sm">{resource.data.replicas.map(r =>
          <li key={r.index + r.provider}>Chunk {r.index} · {r.provider} · {r.action.replaceAll('_', ' ')}</li>)}</ul> : <p>No recorded replicas.</p>}
      </div> : <>
        <section className="space-y-3">
          <h3 className="font-semibold">Add a person</h3>
          {!recipient ? <form onSubmit={lookup} className="flex flex-wrap items-end gap-2">
            <label className="grow basis-60">Recipient username
              <input required value={username} disabled={busy} autoComplete="off" autoCapitalize="none"
                spellCheck="false" placeholder="Enter exact username" enterKeyHint="search"
                onChange={e => { setUsername(e.target.value); setError(''); setMessage('') }} /></label>
            <button className="primary grow sm:grow-0" disabled={busy || !username.trim()}><Search size={16} />Find recipient</button>
          </form> : <div className="space-y-3 rounded-xl bg-[#f4f8f4] p-3">
            <div className="flex items-center gap-2"><Avatar name={recipient.username} />
              <strong className="min-w-0 grow">{recipient.username}</strong>
              <button className="icon-button" aria-label="Change recipient" disabled={busy}
                onClick={() => { setRecipient(null); setError('') }}><X size={18} /></button>
            </div>
            <label>Share permission<select disabled={busy} value={level} onChange={e => setLevel(e.target.value)}>
              <option value="VIEW_ONLY">View Only</option><option value="VIEW_DOWNLOAD">View &amp; Download</option>
            </select></label>
            <button className="primary w-full" disabled={busy} onClick={share}>Confirm share</button>
          </div>}
          <p className="muted"><strong>View Only</strong> allows watermarked previews of supported files.
            <br /><strong>View &amp; Download</strong> also allows saving the original.</p>
        </section>
        <section>
          <h3 className="mb-2 font-semibold">People with access</h3>
          {!resource.data.some(g => g.active) && <p className="muted py-3">No one else has access.</p>}
          {[true, false].map(active => {
            const rows = resource.data.filter(g => g.active === active)
            if (!rows.length) return null
            return <div key={String(active)}>
              {!active && <h4 className="muted mt-4">Revoked access</h4>}
              {rows.map(g => {
                const name = g.recipient_username
                const next = g.permission_level === 'VIEW_ONLY' ? 'VIEW_DOWNLOAD' : 'VIEW_ONLY'
                return <div key={g.recipient_id} className="relative border-t border-[#e6ece5] py-3">
                  <div className="flex items-start gap-2 pr-11">
                    <Avatar name={name} /><div className="min-w-0 grow sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                      <p className="grow font-medium">{name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:mt-0">
                        <span className={active ? 'text-[#245c45]' : 'text-slate-600'}>{active ? 'Active' : 'Revoked'}</span>
                        <Badge value={active ? 'ACTIVE' : ''}>{labels[g.permission_level]}</Badge>
                      </div>
                    </div>
                  </div>
                  {active && (revoking === g.recipient_id ? <div className="mt-3 space-y-2 rounded-lg bg-red-50 p-3">
                    <p className="text-sm">Remove access for <strong>{name}</strong>? Saved copies will remain available.</p>
                    <div className="flex flex-wrap gap-2">
                      <button className="danger" disabled={busy} onClick={() => revoke(g.recipient_id)}>Confirm revocation</button>
                      <button className="secondary" disabled={busy} onClick={() => setRevoking('')}>Cancel</button>
                    </div>
                  </div> : <Actions label={'Actions for ' + name} disabled={busy}>
                    <button className="secondary" disabled={busy} onClick={() => change(g, next)}>Change to {labels[next]}</button>
                    <button className="secondary text-red-800" disabled={busy} onClick={() => setRevoking(g.recipient_id)}>Revoke access</button>
                  </Actions>)}
                </div>
              })}
            </div>
          })}
        </section>
      </>)}
    </div>
    {(busy || message || error || deleting) && <footer className="shrink-0 space-y-2 border-t border-[#e1e7df] p-4">
      {busy && <Pending>{busy}</Pending>}
      {message && <p className="text-sm text-[#245c45]" role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {deleting && <div className="flex flex-wrap justify-end gap-3">
        <button className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="danger" disabled={busy || !resource.data?.eligible} onClick={remove}>Confirm deletion</button>
      </div>}
    </footer>}
  </dialog>
}
