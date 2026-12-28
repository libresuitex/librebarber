import { test, expect, type APIRequestContext } from '@playwright/test'
import { TOTP } from 'otpauth'
import { readFile } from 'node:fs/promises'
import { addDay, dayOf } from '../lib/model'
test.use({ serviceWorkers: 'block' })
const post = (ctx: APIRequestContext, action: string, data = {}) =>
  ctx.post('/api/' + action, {
    headers: { origin: 'http://127.0.0.1:3137', 'X-LibreBarber': '1' },
    data,
  })
test('remote sign out and two-step verification cover login and email recovery', async ({
  page,
  browser,
}) => {
  const account = { email: 'pilot-security@example.test', password: 'PracticeOnly!123' }
  const ctx = page.request,
    device = await browser.newContext()
  expect((await post(ctx, 'signup', account)).ok()).toBeTruthy()
  expect((await post(device.request, 'login', account)).ok()).toBeTruthy()
  await page.goto('/account')
  await page.getByText('Account security', { exact: true }).click()
  await page.getByText('Sign out device', { exact: true }).click()
  await expect(page.getByText('Session ended.')).toBeVisible()
  expect((await (await post(device.request, 'catalog')).json()).user).toBe(false)
  await page.getByLabel('Current password').fill(account.password)
  await page.getByText('Set up authenticator').click()
  const key = page.locator('details').filter({ hasText: 'Account security' }).locator('code')
  const otp = new TOTP({ secret: await key.innerText() })
  const code = otp.generate()
  await page.getByLabel('Fresh authenticator code').fill(code)
  await page.getByText('Enable two-step sign-in').click()
  await expect(page.getByText('I saved my key')).toBeVisible()
  const recovery = await key.innerText()
  expect((await (await post(device.request, 'login', account)).json()).challenge).toBe(true)
  expect((await (await post(device.request, 'catalog')).json()).user).toBe(false)
  expect((await post(device.request, 'factor', { mode: 'verify', code })).status()).toBe(401)
  expect(
    (
      await post(device.request, 'factor', {
        mode: 'verify',
        code: otp.generate({ timestamp: Date.now() + 30000 }),
      })
    ).ok(),
  ).toBe(true)
  expect((await (await post(device.request, 'catalog')).json()).user).toBe(true)
  await post(device.request, 'reset', { email: account.email })
  const url = new URL(await readFile('.local/test-inbox/recovery.txt', 'utf8'))
  await page.goto(url.href)
  await expect(page.getByText('Verify sign-in')).toBeVisible()
  expect((await (await post(ctx, 'catalog')).json()).user).toBe(false)
  await page.getByLabel('Authenticator code').fill(recovery)
  await page.getByRole('button', { name: 'Verify code' }).click()
  await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible()
  expect((await (await post(ctx, 'factor', { mode: 'status' })).json()).enabled).toBe(false)
  await device.close()
})
test('recover a dropped response after reload with no second booking submission', async ({ page }) => {
  await page.goto('/book?service=regular')
  await page.getByRole('button', { name: 'See available times' }).click()
  await page.getByLabel('Calendar date').fill(addDay(dayOf(Date.now()), 5))
  await page.locator('.time').first().click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Your name').fill('Sample Booking')
  await page.getByLabel('Mobile number').fill('09121234567')
  let count = 0
  await page.route('**/api/book', async (route) => {
    count++
    const res = await route.fetch()
    expect(res.ok()).toBeTruthy()
    await route.abort()
  })
  await page
    .getByRole('button', { name: /Hold my slot|Send request|Request appointment/ })
    .first()
    .click()
  await expect(page.getByText(/Connection lost/)).toBeVisible()
  await page.context().clearCookies()
  await page.reload()
  await page.getByRole('button', { name: 'Check booking status' }).click()
  await expect(page).toHaveURL(/\/bookings$/)
  await expect(page.locator('.receipt').first()).toBeVisible()
  expect(count).toBe(1)
})
test('practice shift balances digital sales and flags an incorrect cash count', async ({ page }) => {
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/')) writes.push(r.url())
  })
  await page.goto('/pilot')
  await page.getByText('Practice a full shift').click()
  for (const wallet of [false, true]) {
    for (const action of [
      'Open drawer',
      'Book sample guest',
      'Check in guest',
      'Start haircut',
      'Complete haircut',
    ])
      await page.getByRole('button', { name: action, exact: true }).click()
    if (wallet) await page.getByLabel(/Simulate verified digital payment/).check()
    await page.getByText('Record practice payment').click()
    await expect(page.getByText(/2 jars left/)).toBeVisible()
    await page.getByLabel('Practice cash count').fill(wallet ? '0' : '200')
    await page.getByText('Close practice shift').click()
    await expect(page.getByText(wallet ? /Drawer balanced/ : /Difference/)).toBeVisible()
    if (!wallet) await page.getByText('Restart exercise').click()
  }
  expect(writes).toEqual([])
  await page.goto('/help')
  await page.getByLabel('What happened?').selectOption({ label: 'Invalid request origin' })
  await expect(page.getByText(/APP_ORIGIN/)).toBeVisible()
})
test('an owner pauses and resumes intake, previews cleanup and reviews a setup worksheet', async ({
  page,
}) => {
  const response = await post(page.request, 'login', {
    email: 'owner@example.test',
    password: 'LibreBarber!2026',
    staff: true,
  })
  expect(response.ok()).toBeTruthy()
  await page.goto('/staff/calendar')
  await page.getByText('Online booking controls', { exact: true }).click()
  await page.getByText('Pause online bookings', { exact: true }).click()
  await page.getByText('Confirm online pause', { exact: true }).click()
  await expect(page.getByText('Online bookings paused', { exact: true })).toBeVisible()
  await page.getByText('Lift online pause', { exact: true }).click()
  await page.getByText('Confirm resume', { exact: true }).click()
  await expect(page.getByText('Online booking controls', { exact: true })).toBeVisible()
  await page.goto('/staff/settings')
  await page.locator('summary').filter({ hasText: 'System health' }).click()
  await page.getByText('Clean up temporary records').click()
  await page.getByText('Preview cleanup').click()
  await page.getByText('Confirm cleanup').click()
  await expect(page.getByText('Cleanup finished.')).toBeVisible()
  await page.goto('/pilot')
  await page.getByText('Optional installation and setup check').click()
  const panel = page.locator('details').filter({ hasText: 'First day setup' })
  for (const label of ['Needed help', 'Blocked', 'Skipped', 'Skipped', 'Skipped', 'Skipped'])
    await panel.getByRole('button', { name: label, exact: true }).click()
  await expect(panel.getByText('0 of 6 passed')).toBeVisible()
  await expect(panel.getByText(/1 needed help.*1 blocked.*4 skipped/)).toBeVisible()
  await expect(panel.getByText('Save results')).toHaveAttribute('download', 'first-day-setup.json')
})
