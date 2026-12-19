import { Folder, HardDrive, Share2, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSession } from '../services/session'
import { useResource } from '../services/useResource'
import { size } from '../services/format'
import StatCard from '../components/StatCard'
import FileTable from '../components/FileTable'
import ResourceState from '../components/ResourceState'

export default function Dashboard() {
  const { user } = useSession()
  const files = useResource('/files', true)
  const owned = files.data?.filter(f => f.owner_id === user.id && f.status !== 'DELETED') || []
  return <div className="space-y-7">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1>Workspace overview</h1>
      <p className="muted mt-2">Your files, incoming shares and recent uploads.</p></div>
      <Link className="primary hidden lg:inline-flex" to="/upload"><Upload size={17} />Upload a file</Link></div>
    <ResourceState resource={files} layout="dashboard" message="Loading file totals and recent uploads…" />
    {files.data && <><section className="grid gap-4 lg:grid-cols-3">
      <StatCard to="/my-files" title="My Files" value={owned.length} icon={Folder} color="bg-[#edf3ee] text-[#245c45]" description="Excludes deleted records" />
      <StatCard to="/shared-files" title="Shared With Me" value={files.data.filter(f => f.owner_id !== user.id).length} icon={Share2} color="bg-[#edf3ee] text-[#245c45]" description="Files you can access" />
      <StatCard to="/my-files" title="Total Storage" value={size(owned.reduce((n, f) => n + f.size, 0))} icon={HardDrive} color="bg-[#edf3ee] text-[#245c45]" description="Your files before replication" />
    </section><section className="panel"><div className="mb-4 flex justify-between"><h2>Recent uploads</h2><Link to="/my-files">View all</Link></div>
      <FileTable files={owned.slice(0, 5)} empty="No uploads yet." /></section></>}
  </div>
}
