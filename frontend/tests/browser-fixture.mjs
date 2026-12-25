import assert from 'node:assert/strict'

const origin = 'http://127.0.0.1:5173'
export async function fixture(browser, t, handle, width = 390, setup) {
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  const page = await context.newPage()
  page.setDefaultTimeout(7000)
  t.after(() => context.close())
  const expires = Math.ceil(Date.now()/1000) + 600
  await context.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.slice(7)
    const headers = await route.request().allHeaders()
    assert.equal(headers['x-secureshare-client'], 'web')
    assert.ok(!headers.authorization)
    const cookie = '__Secure-secureshare=fixture; Secure; HttpOnly; SameSite=Strict; Path=/api/v1; Max-Age='
    if (path === '/auth/login') {
      assert.match(route.request().headers()['content-type'], /application\/x-www-form-urlencoded/)
      return route.fulfill({ status: 204, headers: { 'Set-Cookie': cookie + '600' } })
    }
    if (!headers.cookie?.includes('__Secure-secureshare=fixture')) {
      return route.fulfill({ status: 401, headers: { 'Set-Cookie': cookie + '0' }, json: { detail: 'Invalid credentials' } })
    }
    if (await handle(route, path)) return
    if (path === '/auth/logout') return route.fulfill({ status: 204, headers: { 'Set-Cookie': cookie + '0' } })
    if (path === '/auth/me') return route.fulfill({ headers: { 'X-Session-Expires': String(expires) }, json: { username: 'tester', id: 'owner' } })
    return route.fulfill({ json: [] })
  })
  if (setup) await setup(page)
  await page.goto(origin + '/upload')
  await page.waitForURL('**/login')
  await page.getByLabel('Username').fill('tester')
  await page.getByLabel('Password').fill('fixture-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  return page
}
