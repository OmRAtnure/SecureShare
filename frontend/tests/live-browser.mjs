// Opt-in live test. Requires the configured services and Microsoft Edge.
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const origin = 'http://127.0.0.1:5173'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const filename = 'browser-' + randomUUID() + '.bin'
const payload = Buffer.alloc(5 * 1048576 + 1024, 83)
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
  const token = (await (await login).json()).access_token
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
  const body = await reply.json()
  fileId = body.id || body.detail?.file_id
  console.log('Upload response:', reply.status(), body.status || 'incomplete')
  assert.equal(body.status, 'COMPLETED', 'Backend did not confirm upload')
  await page.getByText('Upload completed.').waitFor()
  await page.getByRole('link', { name: 'My Files', exact: true }).click()
  await page.getByRole('link', { name: filename }).click()
  step = 'replica and chain details'
  await page.getByText('4 confirmed replicas · Target 2 per chunk').waitFor()
  await page.getByText('Transaction hash', { exact: true }).waitFor()
  assert.equal(await page.getByRole('cell', { name: 'PINNED', exact: true }).count(), 4)
  step = 'owner verification and download'
  await page.getByRole('button', { name: 'Verify integrity' }).click()
  await page.getByText(/Verification result:/).waitFor()
  await download(page)
  const base = '/files/' + fileId
  assert.equal((await api(recipient, base + '/download')).status, 404)
  step = 'username sharing and recipient download'
  await page.getByRole('button', { name: 'Share / manage access' }).click()
  await page.getByLabel('Recipient username').fill(recipient.username)
  await page.getByRole('button', { name: 'Find recipient' }).click()
  await page.getByRole('button', { name: 'Confirm share' }).click()
  await page.getByText('Active', { exact: true }).waitFor()
  await recipient.page.getByRole('link', { name: 'Shared With Me' }).click()
  await recipient.page.getByRole('link', { name: filename }).click()
  await recipient.page.getByText('Chain ID', { exact: true }).waitFor()
  assert.equal(await recipient.page.getByRole('button', { name: 'Delete file' }).count(), 0)
  assert.equal((await api(recipient, base + '/replicas')).status, 404)
  await download(recipient.page)
  step = 'access revocation'
  await page.getByRole('button', { name: 'Revoke access' }).click()
  await page.getByRole('button', { name: 'Confirm revocation' }).click()
  await page.getByText('Revoked', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Close' }).click()
  await recipient.page.getByRole('button', { name: 'Download', exact: true }).click()
  await recipient.page.getByText('File unavailable', { exact: true }).first().waitFor()
  await recipient.page.getByRole('link', { name: 'Shared With Me' }).click()
  await recipient.page.getByText('No files are currently shared with you.').waitFor()
  step = 'deletion preview and confirmation'
  await page.getByRole('button', { name: 'Delete file' }).click()
  await page.getByText(/Chunk 0 .*remove recorded pin/).first().waitFor()
  await page.getByRole('button', { name: 'Confirm deletion' }).click()
  await page.getByText('Deletion confirmed.').waitFor()
  deleted = true
  step = 'audit history and logout'
  await page.getByRole('link', { name: 'Activity' }).click()
  await page.getByRole('cell', { name: 'DELETE', exact: true }).waitFor()
  await signOut(owner)
  await signOut(recipient)
  console.log('PASS: two Edge sessions, protected routes, registration, login, empty states, two-chunk upload, four pins, local receipt, verification, matching owner and recipient SHA-256, sharing, denial, revocation, deletion, audit and logout replay.')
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
