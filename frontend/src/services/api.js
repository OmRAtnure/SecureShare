import axios from 'axios'

// Leave room for the free API instance to wake up before serving the first request.
const http = axios.create({ baseURL: import.meta.env?.VITE_API_BASE_URL || '/api/v1', timeout: 180000 })
export const transferTimeout = 15 * 60 * 1000
const tokenKey = 'secureshare.access_token'
let token = ''
let lifetime = new AbortController()
let channel
let current = null

// These claims only scope tab messages and timers. FastAPI still validates the JWT.
function sessionInfo(value) {
  try {
    if (typeof value !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) return null
    const payload = value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp, jti } = JSON.parse(atob(payload))
    if (typeof jti !== 'string' || !jti || !Number.isFinite(exp) || exp * 1000 <= Date.now()) return null
    return { id: jti, expires: exp * 1000 }
  } catch { return null }
}

export function setToken(value, publish = true) {
  const previous = current
  current = sessionInfo(value)
  lifetime.abort()
  lifetime = new AbortController()
  token = current ? value : ''
  try {
    if (token) window.sessionStorage.setItem(tokenKey, token)
    else window.sessionStorage.removeItem(tokenKey)
  } catch { /* Storage blocked or full. Keep this page usable in memory. */ }
  if (publish && channel) {
    if (current) channel.postMessage({ type: 'login', token })
    else if (previous) channel.postMessage({ type: 'end', id: previous.id })
  }
  return current
}

export function watchSession(onChange) {
  if (!current) {
    try {
      const stored = window.sessionStorage.getItem(tokenKey)
      if (stored !== null) setToken(stored, false)
    } catch { /* A live tab can still supply a memory-only session. */ }
  }
  try { channel = new BroadcastChannel('secureshare.session') }
  catch {
    onChange(current)
    return
  }

  // Only accept a reply to this tab's outstanding request. Never echo peer updates.
  let pending = null
  let timer
  function finish(session) {
    clearTimeout(timer)
    pending = null
    onChange(session)
  }
  channel.onmessage = ({ data }) => {
    if (data?.type === 'request' && current?.expires > Date.now()) {
      channel.postMessage({ type: 'reply', request: data.request, token })
    } else if (data?.type === 'end') {
      if (current?.id === data.id) finish(setToken('', false))
      else if (pending) finish(null)
    } else if (data?.type === 'login' || (data?.type === 'reply' && pending && data.request === pending)) {
      if (data.token !== token && sessionInfo(data.token)) finish(setToken(data.token, false))
    }
  }
  if (current) finish(current)
  else {
    pending = crypto.getRandomValues(new Uint32Array(4)).join('-')
    // A background tab can miss the first message or reply after a pause.
    // Reuse one request ID so a late reply to any attempt is still valid.
    const waits = [250, 500, 750, 1000]
    function discover(attempt) {
      if (attempt === waits.length) return finish(null)
      channel.postMessage({ type: 'request', request: pending })
      timer = setTimeout(() => discover(attempt + 1), waits[attempt])
    }
    discover(0)
  }
  return () => {
    clearTimeout(timer)
    channel.close()
    channel = undefined
  }
}

export function revokeSession() {
  const credential = token
  setToken('')
  return request('/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + credential } })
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
