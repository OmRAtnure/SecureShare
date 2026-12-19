import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye } from 'lucide-react'
import { size, date } from '../services/format'
import { labels } from '../services/permissions'
import { Actions, Badge, FileIcon } from './FileUI'

function PreviewLink({ file }) {
  if (file.status !== 'COMPLETED') return null
  return <Link className="inline-flex min-h-11 items-center gap-1" aria-label={'Preview ' + file.name}
    to={'/files/' + file.id + '/preview'} state={{ name: file.name }}><Eye size={16} />Preview</Link>
}

function FileRow({ file, shared }) {
  const [expanded, setExpanded] = useState(false)
  const path = '/files/' + file.id
  return <li className="relative py-4 text-sm">
    <Link className="mr-11 flex min-h-11 gap-2" to={path} aria-label={file.name}>
      <FileIcon name={file.name} />
      <span className="min-w-0">
        <span className={expanded ? 'font-semibold' : 'line-clamp-2 font-semibold'}>{file.name}</span>
        <span className="muted mt-1 block">{size(file.size)} · {date(file.created_at)}</span>
      </span>
    </Link>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Badge value={file.status} />
      {shared && <Badge>{labels[file.effective_permission]}</Badge>}
    </div>
    {shared && <p className="mt-2">Shared by <strong>{file.owner_username}</strong></p>}
    <p className="muted mt-1">Last verification · {file.verification}</p>
    <Actions label={'Actions for ' + file.name}>
      <button className="secondary" onClick={() => setExpanded(!expanded)}>{expanded ? 'Collapse name' : 'Show full name'}</button>
      <Link className="secondary" to={path}>File details</Link>
      {!shared && <PreviewLink file={file} />}
    </Actions>
  </li>
}

export default function FileTable({ files, empty, shared = false }) {
  if (!files.length) return <p className="muted py-4">{empty}</p>
  return <>
    <ul className="divide-y divide-[#e1e7df] lg:hidden">{files.map(file =>
      <FileRow key={file.id} file={file} shared={shared} />)}</ul>
    <table className="hidden table-fixed lg:table [&_td]:align-middle [&_td]:px-1.5 [&_th]:px-1.5 xl:[&_td]:px-3 xl:[&_th]:px-3">
      <thead><tr>
        <th className={shared ? 'w-[23%]' : 'w-[29%]'}>File name</th>
        <th className="w-[9%]">Size</th><th>Uploaded</th><th className="w-[16%]">Status</th><th>Last verification</th>
        {shared ? <><th>Access</th><th>Shared By</th></> : <th>Preview</th>}
      </tr></thead><tbody>{files.map(file => <tr className="hover:bg-[#fafcf9]" key={file.id}>
        <td><Link className="flex min-h-11 items-center gap-2" to={'/files/' + file.id}>
          <FileIcon name={file.name} /><span title={file.name} className="line-clamp-2">{file.name}</span></Link></td>
        <td>{size(file.size)}</td><td>{date(file.created_at)}</td><td><Badge value={file.status} /></td>
        <td><Badge value={file.verification} /></td>
        {shared ? <><td><Badge>{labels[file.effective_permission]}</Badge></td><td>{file.owner_username}</td></>
          : <td><PreviewLink file={file} /></td>}
      </tr>)}</tbody>
    </table>
  </>
}
