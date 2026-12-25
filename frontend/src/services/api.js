import axios from 'axios'

// Use a first-party proxy by default. A dedicated API host must be same-site.
const http = axios.create({
  baseURL: import.meta.env?.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  headers: { 'X-SecureShare-Client': 'web' },
  timeout: 180000,
})
export const transferTimeout = 15 * 60 * 1000
let lifetime = new AbortController()

export function cancelRequests() {
  lifetime.abort()
  lifetime = new AbortController()
}

export async function request(path, options = {}) {
  const signal = options.signal ? AbortSignal.any([options.signal, lifetime.signal]) : lifetime.signal
  try {
    const response = await http.request({ url: path, ...options, signal })
    if (signal.aborted) throw new Error('Request cancelled')
    if (path === '/auth/me') {
      const expires = Number(response.headers['x-session-expires']) * 1000
      if (!response.data?.id || !Number.isFinite(expires)) throw new Error('Invalid session response')
      return { ...response.data, expires }
    }
    return response.data
  } catch (cause) {
    const status = cause.response?.status
    if (status === 401 && !signal.aborted && !path.startsWith('/auth/')) {
      window.dispatchEvent(new Event('session-ended'))
    }
    let body = cause.response?.data
    if (body instanceof Blob) {
      try { body = JSON.parse(await body.text()) } catch { body = null }
    }
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail : detail?.reason
    const error = new Error(message || (status ? 'Request failed (HTTP ' + status + ').' :
      'The server did not confirm the request. Check your connection and try again.'))
    error.status = status
    error.fileId = detail?.file_id
    throw error
  }
}

export async function allPages(path, signal, get = request) {
  const rows = []
  for (let offset = 0; ; offset += 200) {
    const page = await get(path, { params: { limit: 200, offset }, signal })
    rows.push(...page)
    if (page.length < 200) return rows
  }
}

export function safeFilename(name) {
  const leaf = name.split(/[\\/]/).pop().replace(/[<>:"|?*]/g, '_')
  const clean = Array.from(leaf).filter(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127)
    .join('').replace(/[. ]+$/g, '')
  return !clean || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(clean) ? 'download' : clean
}

export async function downloadFile(file) {
  const blob = await request('/files/' + file.id + '/download', { responseType: 'blob', timeout: transferTimeout })
  if (blob.type !== 'application/octet-stream' || blob.size !== file.size) throw new Error('Unexpected download response.')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeFilename(file.name)
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
