import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

let browser
const origin = 'http://127.0.0.1:5173'
before(async () => { browser = await chromium.launch({ channel: 'msedge' }) })
after(async () => { await browser?.close() })

async function fixture(t, handle) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  t.after(() => page.close())
  const token = 'test.' + Buffer.from(JSON.stringify({ exp: Math.ceil(Date.now()/1000) + 600 })).toString('base64url') + '.test'
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.slice(7)
    if (path === '/auth/login') {
      assert.match(route.request().headers()['content-type'], /application\/x-www-form-urlencoded/)
      return route.fulfill({ json: { access_token: token } })
    }
    assert.ok(route.request().headers().authorization === 'Bearer ' + token)
    if (await handle(route, path)) return
    if (path === '/auth/me') return route.fulfill({ json: { username: 'tester', id: 'owner' } })
    return route.fulfill({ json: [] })
  })
  await page.goto(origin + '/upload')
  await page.waitForURL('**/login')
  await page.getByLabel('Username').fill('tester')
  await page.getByLabel('Password').fill('fixture-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  return page
}

test('mobile workspace shows loading, retries a failed list and clears memory on reload', async t => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  let first = true
  const page = await fixture(t, async (route, path) => {
    if (path !== '/files' || !first) return false
    first = false
    await gate
    await route.fulfill({ status: 503, json: { detail: 'Storage temporarily unavailable' } })
    return true
  })
  await page.getByRole('heading', { name: 'Workspace overview' }).waitFor()
  await page.getByText('Loading…').waitFor()
  release()
  await page.getByText('Storage temporarily unavailable').waitFor()
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByText('No uploads yet.').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await page.reload()
  await page.waitForURL('**/login')
})
test('revoked bearer returned by route check clears the private workspace', async t => {
  let revoked = false
  const page = await fixture(t, async (route, path) => {
    if (path !== '/auth/me' || !revoked) return false
    await route.fulfill({ status: 401, json: { detail: 'Invalid credentials' } })
    return true
  })
  await page.getByText('No uploads yet.').waitFor()
  revoked = true
  await page.getByRole('link', { name: 'My Files' }).click()
  await page.waitForURL('**/login')
  await page.getByText('Your session has ended. Sign in again.').waitFor()
  assert.equal(await page.getByRole('navigation').count(), 0)
})

test('a view-only recipient navigates raster pages and loses the image on a rejected session', async t => {
  const file = { id: 'item', owner_id: 'another', name: 'manual.pdf', status: 'COMPLETED', size: 20,
    effective_permission: 'VIEW_ONLY', verification: 'VERIFIED', created_at: '2026-01-01T00:00:00Z' }
  let expired = false
  const page = await fixture(t, async (route, path) => {
    if (path === '/files') await route.fulfill({ json: [file] })
    else if (path === '/files/item') await route.fulfill({ json: file })
    else if (path === '/files/item/integrity') await route.fulfill({ json: { chain_id: 31337 } })
    else if (path === '/files/item/preview') await route.fulfill({ json: { ...file, pages: 2 } })
    else if (path.startsWith('/files/item/preview/')) {
      if (expired) await route.fulfill({ status: 401, json: { detail: 'Invalid credentials' } })
      else await route.fulfill({ contentType: 'image/png', body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9p8AAAAASUVORK5CYII=', 'base64') })
    } else return false
    return true
  })
  await page.getByRole('link', { name: 'Shared With Me' }).click()
  await page.getByRole('cell', { name: 'View Only' }).waitFor()
  await page.getByRole('link', { name: file.name, exact: true }).click()
  await page.getByRole('button', { name: 'Verify integrity' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Download', exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Share / manage access' }).count(), 0)
  await page.getByRole('link', { name: 'Preview file' }).click()
  const image = page.getByRole('img', { name: 'Rendered page 1' })
  await image.waitFor()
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
})
test('network failure during logout ends local access and reports unconfirmed revocation', async t => {
  const page = await fixture(t, async (route, path) => {
    if (path !== '/auth/logout') return false
    await route.abort()
    return true
  })
  await page.getByText('No uploads yet.').waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByText('Signed out on this device. The server did not confirm token revocation.').waitFor()
  await page.goto(origin + '/shared-files')
  await page.waitForURL('**/login')
})

test('partial upload opens the recorded file and pending cleanup can be retried', async t => {
  const id = 'cc4ca8d9-eefd-485c-8485-f78b4484f821'
  const base = '/files/' + id
  const file = { id, owner_id: 'owner', name: 'fixture.txt', size: 12, status: 'CLEANUP_PENDING',
    verification: 'UNCHECKED', created_at: '2026-01-01T00:00:00Z' }
  let deletes = 0
  const page = await fixture(t, async (route, path) => {
    if (path === '/upload-config') await route.fulfill({ json: { max_upload_bytes: 1024 } })
    else if (path === '/files/upload') {
      assert.match(route.request().headers()['idempotency-key'], /^[0-9a-f-]{36}$/)
      await route.fulfill({ status: 503, json: { detail: { reason: 'Upload incomplete', file_id: id } } })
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
  await page.getByRole('link', { name: 'Upload a file' }).click()
  await page.getByText(/Maximum file size:/).waitFor()
  await page.getByLabel('Choose file').setInputFiles({ name: file.name, mimeType: 'text/plain', buffer: Buffer.alloc(1200) })
  await page.getByText(/File exceeds the configured limit/).waitFor()
  await page.getByLabel('Choose file').setInputFiles({ name: file.name, mimeType: 'text/plain', buffer: Buffer.alloc(file.size) })
  await page.getByRole('button', { name: 'Upload file', exact: true }).click()
  await page.getByText(/Recorded status: CLEANUP_PENDING/).waitFor()
  await page.getByRole('link', { name: 'View file details' }).click()
  for (const message of [/Cleanup status: DELETE_PENDING/, /Deletion confirmed\./]) {
    await page.getByRole('button', { name: 'Retry cleanup' }).click()
    await page.getByRole('button', { name: 'Confirm deletion' }).click()
    await page.getByText(message).waitFor()
  }
  assert.equal(deletes, 2)
})
