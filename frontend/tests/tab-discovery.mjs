// Opt-in. Run against Vite and FastAPI with a disposable test database.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright-core'

const origin = 'http://127.0.0.1:5173'
const cookieName = '__Secure-secureshare'
const signOut = page => page.getByRole('button', { name: 'Sign out' })
const session = async context => (await context.cookies()).find(c => c.name === cookieName)

async function independentTab(context) {
  const page = await context.newPage()
  assert.equal(await page.opener(), null)
  await page.goto(origin + '/my-files')
  await signOut(page).waitFor()
  assert.equal(page.url(), origin + '/my-files')
  return page
}

test('a first-party session survives closing all tabs and restarting Edge, then revokes across tabs', async t => {
  const profile = await mkdtemp(join(tmpdir(), 'secureshare-profile-'))
  const launch = () => chromium.launchPersistentContext(profile, { channel: 'msedge', headless: true })
  let context
  t.after(async () => {
    await context?.close()
    await rm(profile, { recursive: true, force: true, maxRetries: 4 })
  })
  context = await launch()
  const username = 'ui-' + randomUUID()
  const password = randomUUID()
  const registration = await context.request.post(origin + '/api/v1/auth/register', { data: { username, password } })
  assert.equal(registration.status(), 201)
  const first = await context.newPage()
  await first.goto(origin + '/login')
  await first.getByLabel('Username').fill(username)
  await first.getByLabel('Password').fill(password)
  await first.getByRole('button', { name: 'Sign in' }).click()
  await first.getByText('No uploads yet.').waitFor()
  const cookie = await session(context)
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === 'Strict')
  assert.equal(cookie.path, '/api/v1')
  const ttl = cookie.expires - Date.now() / 1000
  assert.ok(ttl > 1700 && ttl <= 1801)
  assert.ok(await first.evaluate(() => !sessionStorage.getItem('secureshare.access_token')
    && !localStorage.getItem('secureshare.access_token')))
  assert.equal(await first.evaluate(async () => (await fetch('/api/v1/auth/me')).status), 403)
  assert.equal(await first.evaluate(async () => (await fetch('/api/v1/auth/logout', { method: 'POST' })).status), 403)
  await first.reload()
  await signOut(first).waitFor()
  const second = await independentTab(context)
  await first.close()
  await second.close()
  assert.ok(context.pages().every(p => !p.url().startsWith(origin)))
  await independentTab(context)
  await context.close()

  context = await launch()
  const restored = await independentTab(context)
  const peer = await independentTab(context)
  assert.ok((await session(context))?.value === cookie.value)
  await signOut(restored).click()
  await restored.getByText('Signed out. The server revoked this session.').waitFor()
  await peer.getByLabel('Password').waitFor()
  assert.ok(!await session(context))
  await peer.reload()
  await peer.getByLabel('Password').waitFor()
  // The test driver alone can reinsert a revoked or malformed credential.
  for (const value of [cookie.value, 'invalid']) {
    await context.addCookies([{ ...cookie, value }])
    const validation = peer.waitForResponse(r => r.url().endsWith('/auth/me'))
    await peer.goto(origin + '/my-files')
    assert.equal((await validation).status(), 401)
    await peer.getByLabel('Password').waitFor()
    assert.ok(!await session(context))
  }
})
