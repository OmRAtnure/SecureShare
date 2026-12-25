// Run against the production build. No API interception, tokens or accounts needed.
import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { fileURLToPath } from 'node:url'

test('an independent tab retries discovery, then stops when nobody is signed in', async t => {
  const server = await preview({
    root: fileURLToPath(new URL('../', import.meta.url)),
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  })
  t.after(() => server.close())
  const browser = await chromium.launch({ channel: 'msedge' })
  t.after(() => browser.close())
  const context = await browser.newContext()
  const observer = await context.newPage()
  const origin = 'http://127.0.0.1:4173'
  await observer.goto(origin + '/login')
  await observer.getByLabel('Password').waitFor({ timeout: 8000 })
  await observer.evaluate(() => {
    window.probes = []
    window.monitor = new BroadcastChannel('secureshare.session')
    window.monitor.onmessage = ({ data }) => {
      if (data.type === 'request') window.probes.push({ id: data.request, time: performance.now() })
    }
  })

  const page = await context.newPage()
  assert.equal(await page.opener(), null)
  await page.goto(origin + '/my-files', { waitUntil: 'domcontentloaded' })
  await observer.waitForFunction(() => window.probes.length >= 3, null, { timeout: 5000 })
  assert.equal(page.url(), origin + '/my-files')
  assert.equal(await page.getByLabel('Password').count(), 0)
  await page.getByText('Checking your session…').waitFor({ timeout: 2000 })
  await page.getByLabel('Password').waitFor({ timeout: 5000 })
  assert.equal(page.url(), origin + '/login')
  const probes = await observer.evaluate(() => window.probes)
  assert.equal(probes.length, 4)
  assert.equal(new Set(probes.map(p => p.id)).size, 1)
  assert.ok(probes.at(-1).time - probes[0].time > 1000)
})
