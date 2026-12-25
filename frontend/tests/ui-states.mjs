import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { chromium } from 'playwright-core'
import { fixture } from './browser-fixture.mjs'

let browser
const origin = 'http://127.0.0.1:5173'
before(async () => { browser = await chromium.launch({ channel: 'msedge' }) })
after(async () => { await browser?.close() })

function rejectSession(route) {
  return route.fulfill({ status: 401, json: { detail: 'Invalid credentials' },
    headers: { 'Set-Cookie': '__Secure-secureshare=; Secure; HttpOnly; SameSite=Strict; Path=/api/v1; Max-Age=0' } })
}
const stored = page => page.evaluate(() => sessionStorage.getItem('secureshare.access_token') !== null)
const hasCookie = async page => (await page.context().cookies()).some(c => c.name === '__Secure-secureshare')

test('a tab already on login adopts a new session and ends it when the other tab expires', async t => {
  let waiting
  const page = await fixture(browser, t, async () => false, 390, async first => {
    waiting = await first.context().newPage()
    waiting.setDefaultTimeout(7000)
    await waiting.goto(origin + '/login')
    await waiting.getByLabel('Password').waitFor()
    await first.clock.install()
  })
  await page.getByText('No uploads yet.').waitFor()
  await waiting.getByText('No uploads yet.').waitFor()
  assert.equal(await hasCookie(waiting), true)
  await page.clock.fastForward(601000)
  await waiting.getByLabel('Password').waitFor()
  assert.equal(await stored(waiting), false)
})

test('without BroadcastChannel a tab can still sign in, refresh and sign out', async t => {
  const page = await fixture(browser, t, async () => false, 1366, p => p.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { value: undefined })
  }))
  await page.getByText('No uploads yet.').waitFor()
  await page.reload()
  await page.getByText('No uploads yet.').waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel('Password').waitFor()
  assert.equal(await stored(page), false)
})

test('independent tabs validate the same session, retain deep links and sign out together', async t => {
  const validation = Promise.withResolvers()
  const logout = Promise.withResolvers()
  let second, validations = 0, logouts = 0
  const first = await fixture(browser, t, async (route, path) => {
    if (path === '/auth/me' && route.request().frame().page() === second) {
      validations++
      await validation.promise
    }
    if (path !== '/auth/logout') return false
    logouts++
    await logout.promise
    return false
  }, 1366)
  await first.getByText('No uploads yet.').waitFor()
  second = await first.context().newPage()
  second.setDefaultTimeout(7000)
  await second.addInitScript(() => {
    window.sawLogin = false
    new MutationObserver(() => {
      if (document.querySelector('input[type=password]')) window.sawLogin = true
    }).observe(document, { childList: true, subtree: true })
  })
  const url = origin + '/my-files?view=list#files'
  await second.goto(url)
  assert.equal(await second.opener(), null)
  assert.ok(await hasCookie(second))
  await second.getByText('Checking your session…').waitFor()
  assert.equal(await second.getByRole('navigation').count(), 0)
  validation.resolve()
  await second.getByLabel('Search files').waitFor()
  assert.ok(validations > 0)
  assert.equal(await second.evaluate(() => window.sawLogin), false)
  assert.equal(second.url(), url)
  await second.reload()
  await second.getByLabel('Search files').waitFor()
  assert.equal(second.url(), url)
  assert.equal(await second.evaluate(() => window.sawLogin), false)
  await second.getByRole('button', { name: 'Sign out' }).click()
  await first.getByLabel('Password').waitFor()
  assert.equal(await stored(first), false)
  assert.equal(await stored(second), false)
  logout.resolve()
  await second.getByText('Signed out. The server revoked this session.').waitFor()
  assert.equal(logouts, 1)
  await first.reload()
  await first.getByLabel('Password').waitFor()
})

for (const reason of ['failed logout', 'server rejection']) {
  test(reason + ' clears every tab without revoking twice', async t => {
    let reject = false, logouts = 0
    const first = await fixture(browser, t, async (route, path) => {
      if (path === '/auth/logout') {
        logouts++
        await route.abort()
      } else if (reject && path === '/auth/me') {
        await rejectSession(route)
      } else return false
      return true
    }, 1366)
    await first.getByText('No uploads yet.').waitFor()
    const other = await first.context().newPage()
    other.setDefaultTimeout(7000)
    await other.goto(origin)
    await other.getByText('No uploads yet.').waitFor()
    if (reason === 'failed logout') {
      await first.getByRole('button', { name: 'Sign out' }).click()
      await first.getByText(/did not confirm token revocation/).waitFor()
    } else {
      reject = true
      await first.evaluate(() => window.dispatchEvent(new Event('focus')))
    }
    for (const page of [first, other]) {
      await page.getByLabel('Password').waitFor()
      assert.equal(await stored(page), false)
      assert.equal(await page.getByRole('navigation').count(), 0)
    }
    assert.equal(logouts, reason === 'failed logout' ? 1 : 0)
  })
}

test('restoration checks identity before loading private data and retries transient failures', async t => {
  const gate = Promise.withResolvers()
  let failure, lists = 0
  const page = await fixture(browser, t, async (route, path) => {
    if (path === '/files') lists++
    if (path !== '/auth/me' || !failure) return false
    await gate.promise
    if (failure === 'offline') await route.abort()
    else await route.fulfill({ status: failure, json: { detail: 'Unavailable ' + failure } })
    return true
  })
  await page.getByText('No uploads yet.').waitFor()
  assert.equal(await hasCookie(page), true)
  assert.deepEqual(await page.evaluate(() => Object.keys(sessionStorage)), [])
  failure = 'offline'
  lists = 0
  await page.reload()
  await page.getByText('Checking your session…').waitFor()
  assert.equal(await page.getByLabel('Password').count(), 0)
  gate.resolve()
  for (const [message, next] of [[/Check your connection/, 429], [/Unavailable 429/, 503], [/Unavailable 503/, null]]) {
    await page.getByRole('alert').filter({ hasText: message }).waitFor()
    assert.equal(await hasCookie(page), true)
    assert.equal(lists, 0)
    assert.equal(page.url(), origin + '/')
    failure = next
    await page.getByRole('button', { name: 'Retry' }).click()
  }
  await page.getByText('No uploads yet.').waitFor()
})

for (const reason of ['malformed', 'expired', 'revoked']) {
  test(reason + ' token is removed on reload', async t => {
    let deny = false
    const page = await fixture(browser, t, async (route, path) => {
      if (!deny || path !== '/auth/me') return false
      await rejectSession(route)
      return true
    })
    await page.getByText('No uploads yet.').waitFor()
    if (reason === 'revoked') deny = true
    else if (reason === 'expired') await page.context().clearCookies()
    else await page.context().addCookies([{ name: '__Secure-secureshare', value: 'invalid', domain: '127.0.0.1',
      path: '/api/v1', secure: true, httpOnly: true, sameSite: 'Strict' }])
    await page.reload()
    await page.waitForURL('**/login')
    assert.equal(await hasCookie(page), false)
    assert.equal(await stored(page), false)
    assert.equal(await page.getByRole('navigation').count(), 0)
  })
}

test('expiry timer ends the restored session', async t => {
  const page = await fixture(browser, t, async () => false, 390, p => p.clock.install())
  await page.getByText('No uploads yet.').waitFor()
  await page.reload()
  await page.getByText('No uploads yet.').waitFor()
  await page.clock.fastForward(601000)
  await page.getByText('Your session has expired.').waitFor()
  assert.equal(await stored(page), false)
})

test('logout clears private state before the authenticated revocation response', async t => {
  const gate = Promise.withResolvers()
  const page = await fixture(browser, t, async (route, path) => {
    if (path !== '/auth/logout') return false
    assert.equal(route.request().method(), 'POST')
    await gate.promise
    return false
  }, 1366)
  await page.getByText('No uploads yet.').waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByText('Signing out…').waitFor()
  assert.equal(await stored(page), false)
  assert.equal(await page.getByRole('navigation').count(), 0)
  gate.resolve()
  await page.getByText('Signed out. The server revoked this session.').waitFor()
  await page.reload()
  await page.getByLabel('Password').waitFor()
})

test('blocked sessionStorage does not affect cookie restoration', async t => {
  const page = await fixture(browser, t, async () => false, 390, p => p.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('Blocked') } })
  }))
  await page.getByText('No uploads yet.').waitFor()
  await page.reload()
  await page.getByText('No uploads yet.').waitFor()
})

test('mobile workspace retries a failed list and restores the session on reload', async t => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  let first = true
  const page = await fixture(browser, t, async (route, path) => {
    if (path !== '/files' || !first) return false
    first = false
    await gate
    await route.fulfill({ status: 503, json: { detail: 'Storage temporarily unavailable' } })
    return true
  })
  await page.getByRole('heading', { name: 'Workspace overview' }).waitFor()
  const loading = page.getByText('Loading file totals and recent uploads…')
  await loading.waitFor()
  assert.equal(await page.getByRole('main').locator('[aria-hidden="true"] .panel').count(), 4)
  release()
  await page.getByText('Storage temporarily unavailable').waitFor()
  assert.equal(await loading.count(), 0)
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByText('No uploads yet.').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await page.reload()
  await page.getByText('No uploads yet.').waitFor()
  assert.equal(page.url(), origin + '/')
})
test('dashboard cards work by keyboard and pointer, and owned files keep their previews', async t => {
  const file = { id: 'owned', owner_id: 'owner', owner_username: 'tester', name: 'notes.txt', size: 512,
    effective_permission: 'OWNER', status: 'COMPLETED', verification: 'VERIFIED', created_at: '2026-01-01T00:00:00Z' }
  const page = await fixture(browser, t, async (route, path) => {
    if (path !== '/files') return false
    await route.fulfill({ json: [file, { ...file, id: 'gone', status: 'DELETED' }] })
    return true
  })
  await page.setViewportSize({ width: 1366, height: 900 })
  const main = page.getByRole('main')
  const card = main.getByRole('link', { name: /My Files 1/ })
  await card.focus()
  assert.equal(await card.evaluate(node => getComputedStyle(node).cursor), 'pointer')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/my-files')
  await page.getByRole('columnheader', { name: 'Preview' }).waitFor()
  await page.getByRole('link', { name: 'Preview notes.txt' }).waitFor()
  assert.equal(await page.getByRole('columnheader', { name: 'Shared By' }).count(), 0)
  await page.getByRole('link', { name: 'Overview', exact: true }).click()
  await main.getByRole('link', { name: /Total Storage 512 B/ }).click({ position: { x: 8, y: 8 } })
  await page.waitForURL('**/my-files')
})

test('detail, replica and permission placeholders clear and pending grants cannot be repeated', async t => {
  const file = { id: 'item', owner_id: 'owner', owner_username: 'tester', name: 'notes.txt', size: 10,
    effective_permission: 'OWNER', status: 'COMPLETED', verification: 'UNCHECKED', created_at: '2026-01-01T00:00:00Z' }
  const detail = Promise.withResolvers()
  const replicas = Promise.withResolvers()
  const permissions = Promise.withResolvers()
  const share = Promise.withResolvers()
  const change = Promise.withResolvers()
  const revoke = Promise.withResolvers()
  const grants = []
  const page = await fixture(browser, t, async (route, path) => {
    if (path === '/files') await route.fulfill({ json: [file] })
    else if (path === '/files/item') {
      await detail.promise
      await route.fulfill({ json: file })
    } else if (path === '/files/item/replicas') {
      await replicas.promise
      await route.fulfill({ json: { chunks: [], confirmed_replicas: 0, target_per_chunk: 2 } })
    } else if (path === '/files/item/permissions') {
      await permissions.promise
      await route.fulfill({ json: grants })
    } else if (path === '/users/lookup') await route.fulfill({ json: { id: 'guest', username: 'casey' } })
    else if (path === '/files/item/share') {
      const grant = { ...route.request().postDataJSON(), active: true, recipient_username: 'casey' }
      grants.push(grant)
      await share.promise
      await route.fulfill({ json: grant })
    } else if (path === '/files/item/share/guest' && route.request().method() === 'PATCH') {
      await change.promise
      grants[0].permission_level = route.request().postDataJSON().permission_level
      await route.fulfill({ json: grants[0] })
    } else if (path === '/files/item/share/guest' && route.request().method() === 'DELETE') {
      await revoke.promise
      grants[0].active = false
      await route.fulfill({ status: 204 })
    } else return false
    return true
  })
  await page.getByRole('link', { name: file.name, exact: true }).click()
  await page.getByText('Loading file details…').waitFor()
  detail.resolve()
  await page.getByText('Loading storage replicas…').waitFor()
  replicas.resolve()
  await page.getByText('No chunks recorded.').waitFor()
  await page.getByRole('button', { name: 'Share / manage access' }).click()
  await page.getByText('Loading permissions…').waitFor()
  permissions.resolve()
  await page.getByLabel('Recipient username').fill('casey')
  await page.getByRole('button', { name: 'Find recipient' }).click()
  const confirm = page.getByRole('button', { name: 'Confirm share' })
  await confirm.click()
  await page.getByText('Sharing the file…').waitFor()
  assert.ok(await confirm.isDisabled())
  await confirm.evaluate(button => button.click())
  share.resolve()
  await page.getByLabel('Actions for casey').waitFor()
  assert.equal(grants.length, 1)
  assert.equal(grants[0].permission_level, 'VIEW_ONLY')
  assert.equal(await page.getByText('Sharing the file…').count(), 0)
  const permission = page.getByLabel('Actions for casey')
  await permission.click()
  await page.getByRole('button', { name: 'Change to View & Download' }).click()
  await page.getByText('Updating permission…').waitFor()
  assert.ok(await permission.isDisabled())
  change.resolve()
  await page.getByText('casey now has View & Download access.').waitFor()
  await permission.click()
  await page.getByRole('button', { name: 'Revoke access' }).click()
  const remove = page.getByRole('button', { name: 'Confirm revocation' })
  await remove.click()
  await page.getByText('Revoking access…').waitFor()
  assert.ok(await remove.isDisabled())
  revoke.resolve()
  await page.getByText('Revoked', { exact: true }).waitFor()
  assert.equal(await permission.count(), 0)
})

test('a download grant exposes preview and original with distinct download and verification states', async t => {
  const file = { id: 'shared', owner_id: 'another', owner_username: 'taylor', name: 'ledger.csv', size: 3,
    effective_permission: 'VIEW_DOWNLOAD', status: 'COMPLETED', verification: 'UNCHECKED', created_at: '2026-01-01T00:00:00Z' }
  const download = Promise.withResolvers()
  const verify = Promise.withResolvers()
  const page = await fixture(browser, t, async (route, path) => {
    if (path === '/files') await route.fulfill({ json: [file] })
    else if (path === '/files/shared') await route.fulfill({ json: file })
    else if (path === '/files/shared/download') {
      await download.promise
      await route.fulfill({ contentType: 'application/octet-stream', body: Buffer.from('a,b') })
    } else if (path === '/files/shared/verify') {
      await verify.promise
      file.verification = 'VERIFIED'
      await route.fulfill({ json: { verification: file.verification } })
    } else return false
    return true
  })
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.getByRole('navigation').getByRole('link', { name: 'Shared With Me' }).click()
  await page.getByRole('cell', { name: 'View & Download' }).waitFor()
  await page.getByRole('link', { name: file.name, exact: true }).click()
  await page.getByRole('link', { name: 'Preview file' }).waitFor()
  const button = page.getByRole('button', { name: 'Download', exact: true })
  const check = page.getByRole('button', { name: 'Verify integrity' })
  await button.click()
  await page.getByText('Preparing your verified download…').waitFor()
  assert.ok(await button.isDisabled())
  const event = page.waitForEvent('download')
  download.resolve()
  assert.equal((await event).suggestedFilename(), file.name)
  await check.click()
  await page.getByText('Verifying file integrity…').waitFor()
  assert.ok(await check.isDisabled())
  verify.resolve()
  await page.getByText('Verification result: VERIFIED').waitFor()
})

test('revoked session returned by route check clears the private workspace', async t => {
  let revoked = false
  const page = await fixture(browser, t, async (route, path) => {
    if (path !== '/auth/me' || !revoked) return false
    await rejectSession(route)
    return true
  })
  await page.getByText('No uploads yet.').waitFor()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  revoked = true
  await page.getByRole('link', { name: 'My Files', exact: true }).click()
  await page.waitForURL('**/login')
  await page.getByText('Your session has ended. Sign in again.').waitFor()
  assert.equal(await page.evaluate(() => sessionStorage.length), 0)
  assert.equal(await page.getByRole('navigation').count(), 0)
})

test('a view-only recipient navigates raster pages and loses the image on a rejected session', async t => {
  const file = { id: 'item', owner_id: 'another', owner_username: 'casey', name: 'manual.pdf', status: 'COMPLETED', size: 20,
    effective_permission: 'VIEW_ONLY', verification: 'VERIFIED', created_at: '2026-01-01T00:00:00Z' }
  let expired = false
  const page = await fixture(browser, t, async (route, path) => {
    if (path === '/files') await route.fulfill({ json: [file] })
    else if (path === '/files/item') await route.fulfill({ json: file })
    else if (path === '/files/item/integrity') await route.fulfill({ json: { chain_id: 31337 } })
    else if (path === '/files/item/preview') await route.fulfill({ json: { ...file, pages: 2 } })
    else if (path.startsWith('/files/item/preview/')) {
      if (expired) await rejectSession(route)
      else await route.fulfill({ contentType: 'image/png', body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9p8AAAAASUVORK5CYII=', 'base64') })
    } else return false
    return true
  })
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.getByRole('main').getByRole('link', { name: /Shared With Me/ }).click()
  await page.getByRole('cell', { name: 'View Only' }).waitFor()
  await page.getByRole('columnheader', { name: 'Shared By' }).waitFor()
  await page.getByRole('cell', { name: 'casey' }).waitFor()
  assert.equal(await page.getByRole('columnheader', { name: 'Preview' }).count(), 0)
  await page.getByLabel('Search files').fill('casey')
  await page.getByText('No files match your filters.').waitFor()
  await page.getByLabel('Search files').fill('manual')
  await page.getByLabel('File type (extension)').selectOption('Image')
  await page.getByText('No files match your filters.').waitFor()
  await page.getByLabel('File type (extension)').selectOption('PDF')
  await page.getByRole('link', { name: file.name, exact: true }).click()
  await page.getByRole('button', { name: 'Verify integrity' }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: 'Verify integrity' }).waitFor()
  assert.equal(page.url(), origin + '/files/item')
  assert.equal(await page.getByRole('button', { name: 'Download', exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Share / manage access' }).count(), 0)
  await page.getByRole('link', { name: 'Preview file' }).click()
  const image = page.getByRole('img', { name: 'Rendered page 1' })
  await image.waitFor()
  await page.reload()
  await image.waitFor()
  assert.equal(page.url(), origin + '/files/item/preview')
  const previous = await image.getAttribute('src')
  assert.match(previous, /^blob:/)
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('img', { name: 'Rendered page 2' }).waitFor()
  assert.equal(await page.evaluate(async url => {
    try { await fetch(url); return false } catch { return true }
  }, previous), true)
  expired = true
  await page.getByRole('button', { name: 'Previous' }).click()
  await page.waitForURL('**/login')
  assert.equal(await page.getByRole('img').count(), 0)
  assert.equal(await page.evaluate(() => sessionStorage.length), 0)
})
test('network failure during logout ends local access and reports unconfirmed revocation', async t => {
  let offline = true
  const page = await fixture(browser, t, async (route, path) => {
    if (path !== '/auth/logout' || !offline) return false
    await route.abort()
    return true
  })
  await page.getByText('No uploads yet.').waitFor()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByText(/did not confirm token revocation/).waitFor()
  assert.equal(await page.evaluate(() => sessionStorage.length), 0)
  await page.reload()
  await page.getByRole('button', { name: 'Sign in' }).waitFor()
  await page.goto(origin + '/shared-files')
  await page.waitForURL('**/login')
  offline = false
  await page.getByRole('button', { name: 'Retry sign out' }).click()
  await page.getByText('Signed out. The server revoked this session.').waitFor()
  assert.equal(await hasCookie(page), false)
})

test('partial upload opens the recorded file and pending cleanup can be retried', async t => {
  const id = 'cc4ca8d9-eefd-485c-8485-f78b4484f821'
  const base = '/files/' + id
  const file = { id, owner_id: 'owner', name: 'fixture.txt', size: 12, status: 'CLEANUP_PENDING',
    verification: 'UNCHECKED', created_at: '2026-01-01T00:00:00Z' }
  let deletes = 0
  let submissions = 0
  const upload = Promise.withResolvers()
  // A fulfilled Playwright route skips the browser's native upload progress events.
  const receiver = createServer(async (request, response) => {
    submissions++
    request.resume()
    await upload.promise
    response.writeHead(503, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ detail: { reason: 'Upload incomplete', file_id: id } }))
  })
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve))
  t.after(() => { upload.resolve(); receiver.closeAllConnections(); receiver.close() })
  const page = await fixture(browser, t, async (route, path) => {
    if (path === '/upload-config') await route.fulfill({ json: { max_upload_bytes: 1024 } })
    else if (path === '/files/upload') {
      assert.match(route.request().headers()['idempotency-key'], /^[0-9a-f-]{36}$/)
      await route.continue({ url: 'http://127.0.0.1:' + receiver.address().port + '/upload' })
    } else if (path === base && route.request().method() === 'DELETE') {
      assert.equal(new URL(route.request().url()).searchParams.get('confirm'), id)
      file.status = ++deletes === 1 ? 'DELETE_PENDING' : 'DELETED'
      await route.fulfill({ status: deletes === 1 ? 202 : 200, json: { status: file.status } })
    } else if (path === base) await route.fulfill({ json: file })
    else if (path === base + '/replicas') await route.fulfill({ json: { confirmed_replicas: 0,
      target_per_chunk: 2, fully_replicated_at_last_check: false, chunks: [] } })
    else if (path === base + '/deletion-preview') await route.fulfill({ json: {
      file_id: id, status: file.status, eligible: true, replicas: [] } })
    else return false
    return true
  })
  await page.getByRole('link', { name: 'Upload', exact: true }).click()
  await page.getByText(/Maximum file size:/).waitFor()
  await page.getByLabel('Choose file').setInputFiles({ name: file.name, mimeType: 'text/plain', buffer: Buffer.alloc(1200) })
  await page.getByText(/File exceeds the configured limit/).waitFor()
  await page.getByLabel('Choose file').setInputFiles({ name: file.name, mimeType: 'text/plain', buffer: Buffer.alloc(file.size) })
  await page.getByRole('button', { name: 'Upload file', exact: true }).click()
  const submit = page.getByRole('button', { name: 'Upload file', exact: true })
  await page.getByText(/Transfer complete. The server is processing/).waitFor()
  assert.equal(await page.getByRole('progressbar').getAttribute('value'), '100')
  await page.getByText(file.name, { exact: true }).waitFor()
  assert.equal(await submit.isDisabled(), true)
  await submit.evaluate(button => button.click())
  upload.resolve()
  await page.getByText(/Recorded status: CLEANUP_PENDING/).waitFor()
  assert.equal(submissions, 1)
  await page.getByRole('link', { name: 'View file details' }).click()
  for (const message of [/Cleanup status: DELETE_PENDING/, /Deletion confirmed\./]) {
    await page.getByRole('button', { name: 'Retry cleanup' }).click()
    await page.getByRole('button', { name: 'Confirm deletion' }).click()
    await page.getByText(message).waitFor()
  }
  assert.equal(deletes, 2)
})
