import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Upload, X, CheckCircle2 } from 'lucide-react'
import { request, transferTimeout } from '../services/api'
import { size } from '../services/format'
import { useResource } from '../services/useResource'
import ResourceState from '../components/ResourceState'
import { FileIcon } from '../components/FileUI'
import { Pending } from '../components/Loading'

export default function UploadFile() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')
  const [dragActive, setDragActive] = useState(false)
  const config = useResource('/upload-config')
  const limit = config.data?.max_upload_bytes
  const [key, setKey] = useState('')
  const [progress, setProgress] = useState(null)
  const [record, setRecord] = useState('')
  const busy = progress !== null

  function handleFile(file) {
    if (!file || busy || !limit) return
    setMessage('')
    setRecord('')
    if (file.size > limit) {
      setSelectedFile(null)
      setMessage('File exceeds the configured limit of ' + size(limit) + '.')
      setMessageType('error')
      return
    }

    setSelectedFile(file)
    setKey(crypto.randomUUID())
  }

  function handleFileInput(event) {
    handleFile(event.target.files[0])
    event.target.value = ''
  }

  function handleDrop(event) {
    event.preventDefault()
    setDragActive(false)
    handleFile(event.dataTransfer.files[0])
  }

  async function handleUpload() {
    if (!selectedFile || busy || record) return
    setProgress(0)
    setMessage('')
    const data = new FormData()
    data.append('file', selectedFile)
    try {
      let result
      try {
        result = await request('/files/upload', { method: 'POST', data, timeout: transferTimeout,
          headers: { 'Idempotency-Key': key },
          onUploadProgress: e => { if (e.total) setProgress(Math.floor(100 * e.loaded / e.total)) } })
      } catch (e) {
        if (!e.fileId) throw e
        setRecord(e.fileId)
        result = await request('/files/' + e.fileId)
      }
      setRecord(result.id)
      if (result.status !== 'COMPLETED') throw new Error('Recorded status: ' + result.status + '. Inspect the file before starting a new upload.')
      setMessage('Upload completed.')
      setMessageType('success')
    } catch (e) { setMessage(e.message); setMessageType('error') }
    finally { setProgress(null) }
  }

  return <div className="mx-auto max-w-2xl space-y-5">
    <div><h1>Upload a file</h1><p className="muted mt-2">Add a file to your private workspace.</p></div>
    <section className="panel space-y-5">
      {!selectedFile && <label
        onDragOver={e => { e.preventDefault(); setDragActive(true) }}
        onDragLeave={() => setDragActive(false)} onDrop={handleDrop}
        className={'flex min-h-52 cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed px-4 text-center focus-within:outline-2 focus-within:outline-[#245c45] ' +
          (dragActive ? 'border-[#245c45] bg-[#edf3ee]' : 'border-[#dce4dc] bg-[#fafbf8] hover:border-[#789b82]')}>
        <Upload size={26} className="text-[#245c45]" />
        Drag and drop your file here
        <span className="secondary">Browse files</span>
        <input type="file" className="sr-only" aria-label="Choose file" disabled={busy || !limit} onChange={handleFileInput} />
      </label>}
      <ResourceState resource={config} message="Checking the upload limit…" />
      {limit && !selectedFile && <p className="muted text-center">Maximum file size: {size(limit)}</p>}
      {selectedFile && <div className="flex items-start gap-2">
        <FileIcon name={selectedFile.name} />
        <div className="min-w-0 grow"><p className="font-semibold">{selectedFile.name}</p>
          <p className="muted mt-1">{selectedFile.type || 'Unknown type'} · {size(selectedFile.size)}</p>
        </div>
        <button className="icon-button" disabled={busy} aria-label="Remove selected file"
          onClick={() => { setSelectedFile(null); setRecord(''); setMessage('') }}><X size={18} /></button>
      </div>}
      {busy && <div className="space-y-3 rounded-xl bg-[#f2f7f2] p-4 text-sm text-[#245c45]">
        <div className="flex justify-between font-semibold"><span>1. File transfer</span><span>{progress}%</span></div>
        <progress className="block h-2 w-full accent-[#245c45]" aria-label="Transfer progress" max="100" value={progress} />
        <p className="font-semibold">2. Secure processing and confirmation</p>
        <Pending>{progress < 100 ? 'Uploading to the server…' : 'Transfer complete. The server is processing your file…'}</Pending>
      </div>}
      {message && (messageType === 'error' ? <p role="alert">{message}</p> :
        <p className="flex items-center gap-2 rounded-lg bg-green-50 p-4 text-green-900" role="status"><CheckCircle2 size={18} />{message}</p>)}
      {record && !busy ? <div className="flex flex-wrap gap-3">
        <Link className="primary" to={'/files/' + record}>View file details</Link>
        <button className="secondary" onClick={() => { setSelectedFile(null); setRecord(''); setMessage('') }}>Choose another file</button>
      </div> : <button className="primary w-full" onClick={handleUpload} disabled={!selectedFile || busy || !limit}>
        <Upload size={17} />{selectedFile && message ? 'Retry upload' : 'Upload file'}</button>}
    </section>
    <p className="muted px-2">SecureShare encrypts your file on the backend and replicates the encrypted chunks to Pinata and Filebase.</p>
  </div>
}
