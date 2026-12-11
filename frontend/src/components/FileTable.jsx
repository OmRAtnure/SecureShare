import { Link } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { size, date } from '../services/format'

export default function FileTable({ files, empty }) {
  if (!files.length) return <p className="muted py-4">{empty}</p>
  return <div className="overflow-x-auto"><table><thead><tr>
    {['File name', 'Size', 'Uploaded', 'Status', 'Last verification'].map(h => <th key={h}>{h}</th>)}
  </tr></thead><tbody>{files.map(file => <tr key={file.id}>
    <td><Link className="inline-flex items-center gap-2 break-all" to={'/files/' + file.id}>
      <FileText size={17} className="shrink-0" />{file.name}</Link></td>
    <td>{size(file.size)}</td><td>{date(file.created_at)}</td><td>{file.status}</td><td>{file.verification}</td>
  </tr>)}</tbody></table></div>
}
