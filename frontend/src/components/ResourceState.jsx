export default function ResourceState({ resource }) {
  if (resource.loading) return <p className="muted" role="status">Loading…</p>
  if (resource.error) return <div role="alert">{resource.error} <button className="secondary" onClick={resource.reload}>Retry</button></div>
  return null
}
