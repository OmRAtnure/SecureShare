import { Link } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { size, date } from '../services/format'
import { labels } from '../services/permissions'

export default function FileTable({ files, empty, shared = false }) {
  if (!files.length) return <p className="muted py-4">{empty}</p>
  return <div className="overflow-x-auto"><table><thead><tr>
    {['File name', 'Size', 'Uploaded', 'Status', 'Last verification'].map(h => <th key={h}>{h}</th>)}
    {shared ? <><th>Access</th><th>Shared By</th></> : <th>Preview</th>}
  </tr></thead><tbody>{files.map(file => <tr key={file.id}>
    <td><Link className="inline-flex items-center gap-2 break-all" to={'/files/' + file.id}>
      <FileText size={17} className="shrink-0" />{file.name}</Link></td>
    <td>{size(file.size)}</td><td>{date(file.created_at)}</td><td>{file.status}</td><td>{file.verification}</td>
    {shared ? <>
      <td>{labels[file.effective_permission]}</td>
      <td className="max-w-56 wrap-anywhere">{file.owner_username}</td>
    </> : <td>{file.status === 'COMPLETED' &&
      <Link aria-label={'Preview ' + file.name} to={'/files/' + file.id + '/preview'}>Preview</Link>}</td>}
  </tr>)}</tbody></table></div>
}
