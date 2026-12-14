
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { request, transferTimeout } from '../services/api'
import { useResource } from '../services/useResource'
import ResourceState from '../components/ResourceState'
import { Pending } from '../components/Loading'
import {
  Upload,
  FileText,
  FileImage,
  FileSpreadsheet,
  File,
  X,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
}

function getFileIcon(fileName) {
  const extension = fileName.split('.').pop().toLowerCase()

  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(extension)) {
    return FileImage
  }

  if (['xls', 'xlsx', 'csv'].includes(extension)) {
    return FileSpreadsheet
  }

  if (['pdf', 'doc', 'docx', 'txt'].includes(extension)) {
    return FileText
  }

  return File
}

export default function UploadFile() {
  const navigate = useNavigate()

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
      setMessage('File exceeds the configured limit of ' + formatFileSize(limit) + '.')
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
    if (!selectedFile || busy) return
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
      setSelectedFile(null)
      if (result.status !== 'COMPLETED') throw new Error('Recorded status: ' + result.status + '. Inspect the file before starting a new upload.')
      setMessage('Upload completed.')
      setMessageType('success')
    } catch (e) { setMessage(e.message); setMessageType('error') }
    finally { setProgress(null) }
  }

  const FileIcon = selectedFile
    ? getFileIcon(selectedFile.name)
    : File

  return (
    <div className="mx-auto max-w-2xl space-y-7">

      {/* Heading */}
      <section>
        <button
          onClick={() => navigate('/')}
          className="mb-5 flex items-center gap-2 text-sm text-[#788179] hover:text-[#245c45]"
        >
          <ArrowLeft size={16} />
          Back to overview
        </button>

        <p className="mb-2 text-sm font-medium text-[#64806c]">
          YOUR WORKSPACE
        </p>

        <h1 className="text-3xl font-semibold tracking-tight text-[#202923]">
          Upload a file
        </h1>

        <p className="mt-2 text-sm text-[#788179]">
          Select a document to add to your secure workspace.
        </p>
      </section>

      {/* Upload area */}
      <section className="rounded-xl border border-[#e6e9e4] bg-white p-6 sm:p-8">

        <label
          onDragOver={(event) => {
            event.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 text-center transition focus-within:outline-2 focus-within:outline-[#245c45] ${
            dragActive
              ? 'border-[#245c45] bg-[#edf3ee]'
              : 'border-[#dce4dc] bg-[#fafbf8] hover:border-[#789b82] hover:bg-[#f5f8f4]'
          }`}
        >
          <div className="mb-4 rounded-full bg-[#edf3ee] p-4 text-[#245c45]">
            <Upload size={28} strokeWidth={1.7} />
          </div>

          <p className="text-sm font-semibold text-[#303a32]">
            Drag and drop your file here
          </p>

          <p className="mt-2 text-xs text-[#89928a]">
            or click below to browse your computer
          </p>

          <span className="mt-5 rounded-lg border border-[#dce4dc] bg-white px-5 py-2.5 text-sm font-medium text-[#245c45]">
            Browse files
          </span>

          <input
            type="file"
            className="sr-only"
            aria-label="Choose file"
            disabled={busy || !limit}
            onChange={handleFileInput}
          />
        </label>

        <p className="mt-4 text-center text-xs text-[#89928a]">
          {limit && 'Maximum file size: ' + formatFileSize(limit)}
        </p>
        <ResourceState resource={config} message="Checking the upload limit…" />

        {/* Selected file */}
        {selectedFile && (
          <div className="mt-6 rounded-lg border border-[#e6e9e4] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-lg bg-[#edf3ee] p-3 text-[#245c45]">
                  {React.createElement(FileIcon, { size: 22 })}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#303a32]">
                    {selectedFile.name}
                  </p>

                  <p className="mt-1 text-xs text-[#89928a]">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedFile(null)
                  setMessage('')
                }}
                aria-label="Remove selected file"
                disabled={busy}
                className="rounded-lg p-2 text-[#89928a] hover:bg-red-50 hover:text-red-600"
              >
                <X size={19} />
              </button>
            </div>
          </div>
        )}

        {/* Feedback */}
        {message && (
          <div
            className={`mt-5 flex items-start gap-3 rounded-lg p-4 ${
              messageType === 'error'
                ? 'border border-red-100 bg-red-50 text-red-700'
                : 'border border-[#dce7dc] bg-[#f0f5ef] text-[#42664b]'
            }`}
          >
            {messageType === 'error' ? (
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            )}

            <p role={messageType === 'error' ? 'alert' : 'status'} className="text-sm">{message}</p>
          </div>
        )}

        {/* Upload button */}
        {record && <Link className="block mt-3" to={'/files/' + record}>View file details</Link>}
        {busy && <div className="mt-4 space-y-2 text-[#245c45]">
          <Pending>{progress < 100 ? 'Uploading to the server…' : 'Transfer complete. The server is processing your file…'}</Pending>
          {progress < 100 && <div className="flex items-center gap-3 text-sm">
            <progress className="h-2 w-full accent-[#245c45]" aria-label="Transfer progress" max="100" value={progress} />
            <span>{progress}%</span>
          </div>}
        </div>}
        <button
          onClick={handleUpload}
          disabled={!selectedFile || busy || !limit}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#245c45] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#194b36] disabled:cursor-not-allowed disabled:bg-[#aab8ad]"
        >
          <Upload size={17} />
          Upload file
        </button>

      </section>

      {/* Security information */}
      <section className="rounded-xl border border-[#e6e9e4] bg-white p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-[#edf3ee] p-2 text-[#245c45]">
            <CheckCircle2 size={19} />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#303a32]">
              Secure file storage
            </h3>

            <p className="mt-1 text-xs leading-5 text-[#788179]">
              SecureShare encrypts your file on the backend and replicates the encrypted chunks to Pinata and Filebase.
            </p>
          </div>
        </div>
      </section>

    </div>
  )
}
