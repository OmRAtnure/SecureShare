import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { useSession } from '../services/session'
import { useResource } from '../services/useResource'
import { fileType, types } from '../services/format'
import FileTable from '../components/FileTable'
import ResourceState from '../components/ResourceState'

export default function MyFiles({ shared = false }) {
  const { user } = useSession()
  const files = useResource('/files', true)
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const rows = files.data?.filter(f => (f.owner_id !== user.id) === shared)
    .filter(f => f.name.toLowerCase().includes(search.toLowerCase()) && (!type || fileType(f.name) === type))
  return <div className="space-y-6"><div className="flex flex-wrap justify-between gap-4">
    <div><h1>{shared ? 'Shared With Me' : 'My Files'}</h1><p className="muted mt-2">
      {shared ? 'Files shared with your account.' : 'Open a file to download it, verify integrity or manage access.'}</p></div>
    {!shared && <Link to="/upload" className="primary hidden lg:inline-flex"><Upload size={17} /> Upload a file</Link>}</div>
    <section className="panel space-y-5"><div className="flex flex-wrap items-end gap-3">
      <label className="grow basis-full sm:basis-48">Search files<input type="search" placeholder="Search by filename" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label>File type (extension)<select value={type} onChange={e => setType(e.target.value)}>
        <option value="">All files</option>{types.map(t => <option key={t}>{t}</option>)}</select></label>
      <button className="secondary" disabled={files.loading} onClick={files.reload}>Refresh</button></div>
      <ResourceState resource={files} layout="table" message={shared ? 'Loading shared files…' : 'Loading your files…'} />
      {rows && <FileTable files={rows} shared={shared} empty={search || type ? 'No files match your filters.' :
        shared ? 'No files are currently shared with you.' : 'No files yet. Upload your first file.'} />}</section></div>
}
