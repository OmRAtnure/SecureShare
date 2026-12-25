// Opt-in live test. Requires the configured services and Microsoft Edge.
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { makePdf, checkPreview, previewExamples, inspectFixture } from './preview-checks.mjs'

const origin = 'http://127.0.0.1:5173'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const previews = process.argv.includes('--previews')
const filename = 'browser-' + randomUUID() + (previews ? '.pdf' : '.bin')
const size = process.argv.includes('--large') ? 25 * 1048576 : 5 * 1048576 + 1024
const payload = previews ? await makePdf(browser) : Buffer.alloc(size, 83)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
let step = 'registration'
let owner, recipient, fileId, deleted = false
async function account() {
  const page = await browser.newPage()
  page.setDefaultTimeout(90000)
  const username = 'ui-' + randomUUID()
  const password = randomUUID()
  await page.goto(origin + '/my-files')
  await page.waitForURL('**/login')
  await page.getByRole('link', { name: 'Create an account' }).click()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByText('Account created. Sign in to continue.').waitFor()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  const login = page.waitForResponse(r => r.url().endsWith('/auth/login'))
  await page.getByRole('button', { name: 'Sign in' }).click()
  const reply = await login
  assert.equal(reply.status(), 204)
  // Only the test driver can inspect the HttpOnly token for API replay checks.
  const cookie = (await page.context().cookies()).find(c => c.name === '__Secure-secureshare')
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === 'Strict')
  const token = cookie.value
  await page.getByText('No uploads yet.').waitFor()
  return { page, username, token }
}
function api(user, route, method = 'GET') {
  return fetch(origin + '/api/v1' + route, {
    method, redirect: 'error', headers: { Authorization: 'Bearer ' + user.token },
  })
}
async function download(page) {
  const pending = page.waitForEvent('download', { timeout: 180000 })
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const item = await pending
  assert.equal(item.suggestedFilename(), filename)
  assert.equal(digest(await readFile(await item.path())), digest(payload))
  await page.getByText('Download started.').waitFor()
}
async function signOut(user) {
  await user.page.getByRole('button', { name: 'Sign out' }).click()
  await user.page.getByText('Signed out. The server revoked this session.').waitFor()
  assert.equal((await api(user, '/auth/me')).status, 401)
}
try {
  owner = await account()
  recipient = await account()
  const page = owner.page
  step = 'multi-chunk browser upload'
  await page.getByRole('link', { name: 'Upload a file' }).click()
  await page.getByText(/Maximum file size:/).waitFor()
  await page.getByLabel('Choose file').setInputFiles({ name: filename, mimeType: 'application/octet-stream', buffer: payload })
  await page.getByText(filename, { exact: true }).waitFor()
  const [reply] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/files/upload'), { timeout: 600000 }),
    page.getByRole('button', { name: 'Upload file', exact: true }).click(),
  ])
  // Edge can evict the response body from its inspector cache on large requests.
  // Verify the persisted record through the authenticated API in that case.
  const body = process.argv.includes('--large') && reply.ok()
    ? (await (await api(owner, '/files')).json()).find(row => row.name === filename)
    : await reply.json()
  assert.ok(body, 'The uploaded file must appear in the owner listing')
  fileId = body.id || body.detail?.file_id
  console.log('Upload response:', reply.status(), body.status || 'incomplete')
  assert.equal(body.status, 'COMPLETED', 'Backend did not confirm upload')
  assert.equal(body.owner_username, owner.username)
  await page.getByText('Upload completed.').waitFor()
  await page.getByRole('link', { name: 'My Files', exact: true }).click()
  await page.getByRole('link', { name: filename, exact: true }).click()
  step = 'replica and chain details'
  // The stored ciphertext includes a 16-byte tag, even on an exact chunk boundary.
  const pins = Math.ceil((payload.length + 16) / (5 * 1048576)) * 2
  await page.getByText(pins + ' confirmed replicas · Target 2 per chunk').waitFor()
  await page.getByText('Transaction details').click()
  await page.getByText('Transaction hash', { exact: true }).waitFor()
  assert.equal(await page.locator('article').getByText('PINNED', { exact: true }).count(), pins)
  step = 'owner verification and download'
  await page.getByRole('button', { name: 'Verify integrity' }).click()
  await page.getByText(/Verification result:/).waitFor()
  await download(page)
  const base = '/files/' + fileId
  if (previews) {
    await checkPreview(page, false)
    assert.equal((await api(recipient, base + '/preview/1')).status, 404)
  }
  assert.equal((await api(recipient, base + '/download')).status, 404)
  step = 'username sharing and recipient download'
  await page.getByRole('button', { name: 'Share / manage access' }).click()
  await page.getByLabel('Recipient username').fill(recipient.username)
  await page.getByRole('button', { name: 'Find recipient' }).click()
  assert.equal(await page.getByLabel('Share permission').inputValue(), 'VIEW_ONLY')
  if (!previews) await page.getByLabel('Share permission').selectOption('VIEW_DOWNLOAD')
  await page.getByRole('button', { name: 'Confirm share' }).click()
  await page.getByText('Active', { exact: true }).waitFor()
  await page.getByText(recipient.username, { exact: true }).waitFor()
  await recipient.page.getByRole('main').getByRole('link', { name: /Shared With Me/ }).click()
  await recipient.page.getByRole('cell', { name: owner.username, exact: true }).waitFor()
  assert.equal(await recipient.page.getByRole('columnheader', { name: 'Preview' }).count(), 0)
  await recipient.page.getByRole('link', { name: filename, exact: true }).click()
  await recipient.page.getByText('Transaction details').click()
  await recipient.page.getByText('Chain ID', { exact: true }).waitFor()
  assert.equal(await recipient.page.getByRole('button', { name: 'Delete file' }).count(), 0)
  assert.equal((await api(recipient, base + '/replicas')).status, 404)
  let initial
  if (previews) {
    initial = inspectFixture(fileId)
    assert.equal(initial.envelopes, 2)
    assert.equal((await api(recipient, base + '/download')).status, 403)
    assert.equal(await recipient.page.getByRole('button', { name: 'Download', exact: true }).count(), 0)
    await checkPreview(recipient.page, true)
    await page.getByRole('button', { name: 'Actions for ' + recipient.username }).click()
    await page.getByRole('button', { name: 'Change to View & Download' }).click()
    await page.getByText(/now has View & Download access/).waitFor()
    await recipient.page.getByRole('link', { name: 'Shared With Me' }).click()
    await recipient.page.getByRole('cell', { name: 'View & Download', exact: true }).waitFor()
    await recipient.page.getByRole('link', { name: filename, exact: true }).click()
    await checkPreview(recipient.page, false)
  }
  await download(recipient.page)
  if (previews) {
    await page.getByRole('button', { name: 'Actions for ' + recipient.username }).click()
    await page.getByRole('button', { name: 'Change to View Only' }).click()
    await page.getByText(/now has View Only access/).waitFor()
    assert.equal((await api(recipient, base + '/download')).status, 403)
    assert.equal((await api(recipient, base + '/preview/1')).status, 200)
    assert.equal(inspectFixture(fileId).fingerprint, initial.fingerprint)
  }
  step = 'access revocation'
  await page.getByRole('button', { name: 'Actions for ' + recipient.username }).click()
  await page.getByRole('button', { name: 'Revoke access' }).click()
  await page.getByRole('button', { name: 'Confirm revocation' }).click()
  await page.getByText('Revoked', { exact: true }).waitFor()
  const history = await api(recipient, '/audit')
  assert.equal(history.status, 200)
  const revokedEvents = (await history.json()).filter(event => event.file_id === fileId)
  assert.ok(revokedEvents.length && revokedEvents.every(event => event.file_name === null))
  if (previews) {
    assert.equal(inspectFixture(fileId).envelopes, 1)
    for (const path of ['/preview', '/preview/1', '/download']) assert.equal((await api(recipient, base + path)).status, 404)
  }
  await page.getByRole('button', { name: 'Close' }).click()
  if (previews) await recipient.page.getByRole('link', { name: 'Preview file', exact: true }).click()
  else await recipient.page.getByRole('button', { name: 'Download', exact: true }).click()
  await recipient.page.getByRole('alert').filter({ hasText: 'File unavailable' }).first().waitFor()
  await recipient.page.getByRole('link', { name: 'Shared With Me' }).click()
  await recipient.page.getByText('No files are currently shared with you.').waitFor()
  if (previews) {
    await page.getByRole('button', { name: 'Share / manage access' }).click()
    await page.getByLabel('Recipient username').fill(recipient.username)
    await page.getByRole('button', { name: 'Find recipient' }).click()
    await page.getByRole('button', { name: 'Confirm share' }).click()
    await page.getByText('Active', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Close' }).click()
    assert.equal((await api(recipient, base + '/preview/1')).status, 200)
    const restored = inspectFixture(fileId)
    assert.equal(restored.envelopes, 2)
    assert.notEqual(restored.fingerprint, initial.fingerprint)
    for (const action of ['PREVIEW', 'CHANGE_PERMISSION', 'REVOKE', 'SHARE']) assert.ok(restored.actions.includes(action))
    step = 'PNG, TXT and CSV live API previews'
    await previewExamples(browser, origin, owner, recipient)
  }
  step = 'deletion preview and confirmation'
  await page.getByRole('button', { name: 'Delete file' }).click()
  await page.getByText(/Chunk 0 .*remove recorded pin/).first().waitFor()
  await page.getByRole('button', { name: 'Confirm deletion' }).click()
  await page.getByText('Deletion confirmed.').waitFor()
  deleted = true
  step = 'audit history and logout'
  await page.getByRole('link', { name: 'Activity' }).click()
  await page.getByRole('cell', { name: 'File deletion', exact: true }).first().waitFor()
  await page.getByRole('row').filter({ hasText: 'File deletion' }).getByRole('cell', { name: filename, exact: true }).waitFor()
  await signOut(owner)
  await signOut(recipient)
  console.log('PASS: two Edge sessions, local receipt, verified downloads, sharing, revocation, cleanup, audit and logout replay.')
  if (previews) console.log('PASS: PDF preview, raster watermark, page navigation, upgrade/downgrade, 403/404, envelope checks, re-share and image/text/CSV API previews.')
  console.log('Payload bytes:', payload.length, 'SHA-256:', digest(payload))
} catch (error) {
  console.error('Live browser check failed during ' + step + ' (' + error.name + ').')
  if (step !== 'registration') console.error(error.message.split('\n')[0])
  process.exitCode = 1
} finally {
  try {
    if (owner && !deleted) {
      // Limit recovery to this new owner and this run's random fixture.
      if (!fileId) {
        const list = await api(owner, '/files')
        if (list.ok) fileId = (await list.json()).find(f => f.name === filename)?.id
      }
      if (fileId) {
        const path = '/files/' + fileId
        const preview = await api(owner, path + '/deletion-preview')
        if (preview.ok && (await preview.json()).eligible) {
          const response = await api(owner, path + '?confirm=' + fileId, 'DELETE')
          console.log('Fixture cleanup:', response.status, fileId)
        } else console.log('Inspect fixture cleanup:', fileId)
      }
    }
  } finally { await browser.close() }
}
