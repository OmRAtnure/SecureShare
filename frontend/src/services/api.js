import axios from 'axios'

// Leave room for the free API instance to wake up before serving the first request.
const http = axios.create({ baseURL: import.meta.env?.VITE_API_BASE_URL || '/api/v1', timeout: 120000 })
export const transferTimeout = 15 * 60 * 1000
let token = ''
let lifetime = new AbortController()

export function setToken(value) {
  lifetime.abort()
  lifetime = new AbortController()
  token = value
}

export async function request(path, options = {}) {
  const credential = token
  const signal = options.signal ? AbortSignal.any([options.signal, lifetime.signal]) : lifetime.signal
  try {
    const response = await http.request({
      url: path, ...options, signal,
      headers: { ...options.headers, ...(credential && { Authorization: 'Bearer ' + credential }) },
    })
    if (signal.aborted) throw new Error('Request cancelled')
    return response.data
  } catch (cause) {
    const status = cause.response?.status
    if (status === 401 && credential && credential === token) {
      setToken('')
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
