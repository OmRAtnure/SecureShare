import { useEffect, useState } from 'react'
import { allPages, request } from './api'

export function useResource(path, paged = false) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const promise = paged ? allPages(path, controller.signal) : request(path, { signal: controller.signal })
    promise.then(data => {
      if (!controller.signal.aborted) setResult({ path, version, data })
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, version, error: error.message, status: error.status })
    })
    return () => controller.abort()
  }, [path, paged, version])
  const current = result?.path === path && result?.version === version
  return { ...(current ? result : {}), loading: Boolean(path) && !current, reload: () => setVersion(v => v + 1) }
}
