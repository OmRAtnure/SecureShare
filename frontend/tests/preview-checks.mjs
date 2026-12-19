import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export function inspectFixture(id) {
  const python = fileURLToPath(new URL('../../.venv/Scripts/python.exe', import.meta.url))
  const script = fileURLToPath(new URL('../../backend/tests/inspect_preview_fixture.py', import.meta.url))
  return JSON.parse(execFileSync(python, [script, id], { encoding: 'utf8' }))
}

export async function makePdf(browser) {
  const page = await browser.newPage()
  try {
    await page.setContent('<main style="break-after:page">SecureShare fixture, first page</main><main>Second page</main>')
    return await page.pdf({ format: 'A4' })
  } finally { await page.close() }
}

export async function checkPreview(page, marked) {
  const png = page.waitForResponse(r => r.url().endsWith('/preview/1'))
  await page.getByRole('link', { name: 'Preview file', exact: true }).click()
  const response = await png
  assert.equal(response.status(), 200)
  assert.equal(response.headers()['content-type'], 'image/png')
  assert.equal(response.headers()['cache-control'], 'no-store')
  assert.equal((await response.body()).subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const raster = page.getByRole('img', { name: 'Rendered page 1' })
  await raster.waitFor()
  // Only the restricted rendition has dark footer glyphs in this blank region.
  const ink = await raster.evaluate(async image => {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = 30
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, -(image.naturalHeight - 38))
    const pixels = ctx.getImageData(0, 0, canvas.width, 27).data
    let count = 0
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 100) count++
    return count
  })
  assert.equal(ink > 50, marked)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('img', { name: 'Rendered page 2' }).waitFor()
  const pages = page.getByLabel('Page number')
  assert.equal(await pages.inputValue(), '2')
  assert.equal(await pages.locator('option:checked').innerText(), '2 / 2')
  await page.getByRole('link', { name: 'Back to file details' }).click()
  await page.getByRole('link', { name: 'Preview file', exact: true }).waitFor()
}

export async function previewExamples(browser, origin, owner, guest) {
  const page = await browser.newPage({ viewport: { width: 180, height: 100 } })
  await page.setContent('<strong>Preview example</strong>')
  const image = await page.screenshot()
  await page.close()
  const base = origin + '/api/v1'
  const call = (actor, path, opts = {}) => fetch(base + path, { ...opts,
    headers: { Authorization: 'Bearer ' + actor.token, ...opts.headers } })
  const uid = (await (await call(guest, '/auth/me')).json()).id
  for (const [name, bytes] of [['sample.png', image], ['sample.txt', 'a line of text'], ['sample.csv', 'day,count\nMon,4']]) {
    const data = new FormData()
    data.append('file', new Blob([bytes]), name)
    const uploaded = await call(owner, '/files/upload', { method: 'POST', body: data })
    const result = await uploaded.json()
    const id = result.id || result.detail?.file_id
    try {
      assert.equal(result.status, 'COMPLETED')
      const grant = await call(owner, '/files/' + id + '/share', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: uid, permission_level: 'VIEW_ONLY' }) })
      assert.equal(grant.status, 200)
      const reply = await call(guest, '/files/' + id + '/preview/1')
      assert.equal(reply.status, 200)
      const png = Buffer.from(await reply.arrayBuffer())
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.ok(!png.equals(Buffer.from(bytes)))
    } finally {
      if (id) {
        const preview = await call(owner, '/files/' + id + '/deletion-preview')
        assert.equal((await preview.json()).eligible, true)
        const removed = await call(owner, '/files/' + id + '?confirm=' + id, { method: 'DELETE' })
        assert.equal((await removed.json()).status, 'DELETED')
      }
    }
  }
}
