import { Pending, Skeleton } from './Loading'

export default function ResourceState({ resource, layout, message }) {
  if (resource.loading) return layout
    ? <Skeleton layout={layout} message={message} />
    : <Pending>{message}</Pending>
  if (resource.error) return <div role="alert">{resource.error} <button className="secondary" onClick={resource.reload}>Retry</button></div>
  return null
}
