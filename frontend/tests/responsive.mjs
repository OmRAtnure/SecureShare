import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { fixture } from './browser-fixture.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const evidence = root + 'docs/evidence/responsive-2026-12-19/'
const widths = [320, 360, 390, 430, 768, 1024, 1366, 1440]
const name = 'Quarterly review – ' + 'ResearchNotes'.repeat(8) + '.pdf'
const owner = 'research_team_' + 'a'.repeat(50)
const guest = 'samira.k'
const created_at = '2026-12-15T12:24:00Z'
const file = { id: 'own', owner_id: 'owner', owner_username: 'tester', name, size: 24320,
  effective_permission: 'OWNER', status: 'COMPLETED', verification: 'VERIFIED', created_at }
const shared = { ...file, id: 'shared', owner_id: 'another', owner_username: owner, effective_permission: 'VIEW_ONLY' }
const cid = 'bafybeig' + 'z3dkxjq6'.repeat(6) + 'sm4'
const transaction = '0x' + 'c1'.repeat(32)
const fallback = '2c578137-cf01-4f7d-a209-b8556523fc56'
let browser, png
before(async () => {
  browser = await chromium.launch({ channel: 'msedge' })
  const page = await browser.newPage()
  await page.setContent(`<style>body{font:20px/1.5 sans-serif;color:#234535;margin:60px}
    h1{font-size:42px} hr{border:1px solid #bad2bd}section{margin-top:48px}</style>
    SECURESHARE &nbsp; / &nbsp; RESEARCH NOTES<hr><h1>Quarterly review</h1>
    <p>Team documents · December 2026</p><section><h2>Review checklist</h2>
    <p>01 &nbsp; Confirm the document version.</p><p>02 &nbsp; Review the access list.</p>
    <p>03 &nbsp; Verify the archived copy.</p></section>`)
  const pdf = await page.pdf({ format: 'A4' })
  await page.close()
  png = execFileSync(root + '.venv/Scripts/python.exe',
    ['-I', '-B', root + 'backend/app/services/preview_worker.py', 'pdf', '1', 'tester'], { input: pdf })
})
after(async () => browser?.close())

for (const width of widths) test('responsive workflow ' + width, async t => {
  const mobile = width < 1024
  const meta = Promise.withResolvers()
  const upload = Promise.withResolvers()
  let chain = 11155111, attempts = 0, revoked = false, downloads = 0, uploads = 0
  const receiver = createServer(async (req, res) => {
    req.resume()
    uploads++
    await upload.promise
    res.writeHead(201, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(file))
  })
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve))
  t.after(() => { meta.resolve(); upload.resolve(); receiver.closeAllConnections(); receiver.close() })
  const page = await fixture(browser, t, async (route, path) => {
    const reply = json => route.fulfill({ json })
    const denied = () => route.fulfill({ status: 404, json: { detail: 'File unavailable' } })
    if (path === '/files') await reply([file, { ...file, id: 'notes', name: 'Meeting notes.txt' }, shared])
    else if (path === '/files/own') await reply(file)
    else if (path.endsWith('/download')) { downloads++; await denied() }
    else if (path.startsWith('/files/shared') && revoked) await denied()
    else if (path === '/files/shared') await reply(shared)
    else if (path.endsWith('/integrity')) await reply({ chain_id: chain, transaction, block: 122, contract: transaction.slice(0,44), manifest_sha256: transaction.slice(2) })
    else if (path.endsWith('/replicas')) await reply({ target_per_chunk: 2, confirmed_replicas: 3,
      fully_replicated_at_last_check: false, chunks: [0,1].map(index => ({ index, replicas: ['pinata','filebase'].map(provider =>
        index && provider === 'filebase' ? { provider, cid, status: 'UNCONFIRMED', error: 'CHECK_FAILED' }
          : { provider, cid, status: 'PINNED', verified_at: created_at }) })) })
    else if (path.endsWith('/permissions')) await reply([guest, owner, 'former.reader'].map((recipient_username, i) =>
      ({ recipient_username, recipient_id: String(i), active: i !== 2, permission_level: i ? 'VIEW_ONLY' : 'VIEW_DOWNLOAD' })))
    else if (path === '/users/lookup') await reply({ id: 'new', username: 'alex.reader' })
    else if (path.endsWith('/deletion-preview')) await reply({ file_id: file.id, status: file.status, eligible: true,
      replicas: ['pinata','filebase'].map(provider => ({ provider, index: 0, action: 'remove_recorded_pin' })) })
    else if (path.endsWith('/preview')) { await meta.promise; await reply({ ...shared, pages: 2 }) }
    else if (path.includes('/preview/')) {
      if (!attempts++) await route.fulfill({ status: 503, json: { detail: 'Rendering unavailable' } })
      else await route.fulfill({ contentType: 'image/png', body: png, headers: { 'Cache-Control': 'no-store' } })
    } else if (path === '/upload-config') await reply({ max_upload_bytes: 25 * 1048576 })
    else if (path === '/files/upload') await route.continue({ url: 'http://127.0.0.1:' + receiver.address().port + '/upload' })
    else if (path === '/audit') await reply([
      { created_at, action: 'CHANGE_PERMISSION', outcome: 'VIEW_ONLY', file_id: file.id, file_name: name },
      { created_at, action: 'DOWNLOAD', outcome: 'DENIED_VIEW_ONLY', file_id: fallback, file_name: null },
      { created_at, action: 'LOGIN', outcome: 'SUCCESS', file_id: null, file_name: null },
    ])
    else return false
    return true
  }, width)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const button = name => page.getByRole('button', { name, exact: true })
  const link = name => page.getByRole('link', { name, exact: true })
  const text = value => page.getByText(value, { exact: true })
  const navigate = async destination => {
    if (mobile) await button('Open navigation').click()
    await page.getByRole('navigation').getByRole('link', { name: destination, exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  let checks = 0
  async function check(screen, capture = [360,1440]) {
    await page.evaluate(() => document.fonts.ready)
    const issues = await page.evaluate(() => {
      const root = document.querySelector('dialog[open]') || document.documentElement
      const problems = []
      if (document.documentElement.scrollWidth > innerWidth || root.scrollWidth > root.clientWidth + 1)
        problems.push('page or dialog overflow')
      const controls = [...root.querySelectorAll('button, a, input:not([type=file]), select, summary')]
        .filter(el => el.getBoundingClientRect().width && el.getBoundingClientRect().height)
      controls.forEach((el, i) => {
        const r = el.getBoundingClientRect()
        if (r.x < -1 || r.right > innerWidth + 1 || (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1))
          problems.push('clipped ' + el.outerHTML.slice(0, 90))
        for (const other of controls.slice(i + 1)) {
          const b = other.getBoundingClientRect()
          if (Math.min(r.right,b.right) > Math.max(r.left,b.left)+1 && Math.min(r.bottom,b.bottom) > Math.max(r.top,b.top)+1)
            problems.push('overlap ' + el.textContent + '/' + other.textContent)
        }
      })
      return problems
    })
    assert.deepEqual(issues, [], screen + ' ' + JSON.stringify(issues))
    checks++
    if (capture.includes(width) && process.env.CAPTURE_UI === '1') {
      await page.evaluate(() => scrollTo(0,0))
      await page.screenshot({ path: evidence + screen + '-' + width + '.png', fullPage: !await page.locator('dialog[open]').count(), animations: 'disabled' })
    }
  }
  await link(name).waitFor()
  await check('overview', [768])
  if (mobile) {
    await button('Open navigation').click()
    await page.locator('dialog a[aria-current=page]').waitFor()
    await check('drawer', [320])
    await page.keyboard.press('Escape')
  }
  await navigate('My Files')
  await link(name).waitFor()
  await check('list', [320, 360, 1024])
  if (mobile) {
    const title = link(name).locator('span.font-semibold')
    assert.ok(await title.evaluate(el => el.clientWidth >= 140 && el.clientHeight <= 2 * parseFloat(getComputedStyle(el).lineHeight)))
    await button('Actions for ' + name).click()
    await button('Show full name').click()
    assert.ok(await title.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
    await link('Preview ' + name).waitFor()
    await check('actions', [])
  } else await page.getByRole('columnheader', { name: 'Preview' }).waitFor()
  await link(name).click()
  await text('Ethereum Sepolia commitment').waitFor()
  assert.equal(await link('View transaction on Etherscan ↗').getAttribute('href'), 'https://sepolia.etherscan.io/tx/' + transaction)
  await text('CHECK FAILED').waitFor()
  await check('detail', [320,360,1024,1440])
  await button('Copy CID').first().click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), cid)
  await page.getByLabel('Inspect CID').first().click()
  await text(cid).first().waitFor()
  await check('cid', [])
  await button('Share / manage access').click()
  await text(guest).waitFor()
  await check('share')
  if (width < 640) {
    await page.getByLabel('Recipient username').focus()
    await page.setViewportSize({ width, height: 390 })
    await page.waitForFunction(() => {
      const form = document.querySelector('dialog form').getBoundingClientRect()
      return form.top >= 60 && form.bottom <= innerHeight
    })
    await check('short-height', [])
    await page.setViewportSize({ width, height: 844 })
  }
  await page.getByLabel('Recipient username').fill('ab')
  await button('Find recipient').click()
  await page.getByRole('alert').waitFor()
  await page.getByLabel('Recipient username').fill('  alex.reader  ')
  await button('Find recipient').click()
  await text('alex.reader').waitFor()
  assert.equal(await page.getByLabel('Share permission').inputValue(), 'VIEW_ONLY')
  await check('match', [390])
  await button('Change recipient').click()
  await button('Actions for ' + guest).click()
  await button('Change to View Only').waitFor()
  await check('permissions', [1440])
  await button('Revoke access').click()
  await button('Confirm revocation').waitFor()
  await check('revocation', [390])
  await button('Cancel').click()
  await button('Close').click()
  await button('Delete file').click()
  await page.getByText(/remove recorded pin/).first().waitFor()
  await check('delete', [360])
  await button('Cancel').click()
  chain = 31337
  await navigate('Shared With Me')
  await link(name).waitFor()
  await page.getByText(owner, {exact:true}).filter({visible:true}).waitFor()
  assert.equal(await page.getByRole('columnheader', { name: 'Preview' }).count(), 0)
  await check('shared', [360,390,768,1024,1440])
  await link(name).click()
  await text('Local Hardhat commitment').waitFor()
  assert.equal(await button('Download').count(),0)
  assert.equal(await button('Share / manage access').count(),0)
  await link('Preview file').click()
  await page.getByRole('heading', {name}).waitFor()
  await text('Preparing the file preview…').waitFor()
  const region = page.getByRole('region', { name: 'Document page' })
  const frame = await region.boundingBox()
  await check('loading', [360])
  meta.resolve()
  await button('Retry page').waitFor()
  await check('error', [])
  await button('Retry page').click()
  await page.getByRole('img', { name: 'Rendered page 1' }).waitFor()
  assert.equal((await region.boundingBox()).width,frame.width)
  assert.ok(await region.evaluate(el => el.scrollWidth <= el.clientWidth))
  await check('watermark', [320,360,1440])
  await button('Zoom in').click()
  assert.ok(await region.evaluate(el => el.scrollWidth > el.clientWidth))
  await button('Next').click()
  await page.getByRole('img', { name: 'Rendered page 2' }).waitFor()
  assert.ok(await button('Next').isDisabled())
  await check('zoom', [390])
  await button('Fit to width').click()
  assert.ok(await region.evaluate(el => el.scrollWidth <= el.clientWidth))
  await button('Previous').click()
  await page.getByRole('img', { name: 'Rendered page 1' }).waitFor()
  await page.getByLabel('Page number').selectOption('2')
  await page.getByRole('img', { name: 'Rendered page 2' }).waitFor()
  assert.ok(await button('Next').isDisabled())
  revoked = true
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({hasText:'File unavailable'}).waitFor()
  assert.equal(await page.getByRole('img').count(),0)
  assert.equal(downloads,0)
  chain = 9999
  await navigate('My Files')
  await link(name).click()
  await text('Transaction details').waitFor()
  await text('Blockchain commitment').waitFor()
  assert.equal(await page.locator('a[href*="etherscan"]').count(),0)
  await navigate('Activity')
  const permissionEvent = page.getByRole('cell', { name: 'Permission change' })
  await permissionEvent.waitFor()
  await check('activity')
  await page.getByLabel('action', {exact:true}).selectOption('DOWNLOAD')
  assert.equal(await permissionEvent.count(),0)
  await button('Copy file ID').click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()),fallback)
  await navigate('Upload')
  await page.getByText(/Maximum file size/).waitFor()
  await page.getByLabel('Choose file').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.alloc(file.size) })
  await button('Upload file').click()
  await text('100%').waitFor()
  assert.ok(await button('Upload file').isDisabled())
  await text(name).waitFor()
  await check('processing')
  upload.resolve()
  await text('Upload completed.').waitFor()
  assert.equal(uploads,1)
  await check('complete', [])
  assert.deepEqual(errors, [])
  t.diagnostic(checks + ' layout checks')
})
