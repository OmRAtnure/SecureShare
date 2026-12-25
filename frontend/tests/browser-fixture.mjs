import assert from 'node:assert/strict'

const origin = 'http://127.0.0.1:5173'
export async function fixture(browser, t, handle, width = 390, setup) {
  const page = await browser.newPage({ viewport: { width, height: 844 } })
  page.setDefaultTimeout(7000)
  t.after(() => page.close())
  if (setup) await setup(page)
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
