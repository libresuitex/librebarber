import sharp from 'sharp'
import zxing from '@zxing/library'
import { test, expect, type Page } from '@playwright/test'
test.use({ serviceWorkers: 'block' })
async function login(page: Page) {
  await page.goto('/staff/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.locator('input[type=password]').fill('LibreBarber!2026')
  await page.getByRole('button', { name: 'Staff sign-in', exact: true }).click()
  await expect(page.getByText('Chairs right now')).toBeVisible()
}
test('owner pairs a display, scans are private, and revocation reaches the lobby', async ({
  page,
  browser,
}) => {
  await login(page)
  await page.getByText('Lobby devices', { exact: true }).click()
  await page.getByText('Create screen link').click()
  const link = page.getByLabel('Private device link')
  await expect(link).toHaveValue(/screen#/)
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await tv.goto(await link.inputValue())
  await expect(tv.getByRole('img', { name: 'Scan to check in' })).toBeVisible()
  if (process.env.PILOT_SHOTS) await tv.screenshot({ path: '.local/p11/queue.png' })
  const bitmap = await sharp(await tv.getByRole('img', { name: 'Scan to check in' }).screenshot())
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const source = new zxing.RGBLuminanceSource(
    new Uint8ClampedArray(bitmap.data),
    bitmap.info.width,
    bitmap.info.height,
  )
  const qr = new zxing.QRCodeReader()
    .decode(new zxing.BinaryBitmap(new zxing.HybridBinarizer(source)))
    .getText()
  expect(qr).toMatch(/^http:\/\/127\.0\.0\.1:3137\/arrive#.+$/)
  const guest = await browser.newPage()
  await guest.goto(qr)
  await expect(guest.getByText(/No matching visit/)).toBeVisible()
  await guest.close()
  expect(tv.url()).not.toContain('#')
  await tv.reload()
  await expect(tv.getByRole('img', { name: 'Scan to check in' })).toBeVisible()
  await page.getByText('Stop screen').click()
  await expect(tv.getByText(/Ask the owner for a fresh/)).toBeVisible({ timeout: 15000 })
  await tv.close()
  await page.getByText('Create kiosk link').click()
  await expect(link).toHaveValue(/kiosk#/)
  const kiosk = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await kiosk.goto(await link.inputValue())
  await expect(kiosk.getByRole('heading', { name: 'Choose a service' })).toBeVisible()
  expect(await kiosk.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
  if (process.env.PILOT_SHOTS) await kiosk.screenshot({ path: '.local/p11/kiosk.png' })
  await kiosk.close()
  await page.getByText('Stop kiosk').click()
  await expect(page.getByText(/Device disconnected/)).toBeVisible()
})
test('desk shows health, resyncs and locks when idle', async ({ page }) => {
  await login(page)
  await page.context().setOffline(true)
  await expect(page.getByText(/Schedule updates interrupted/)).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByText(/Schedule updates interrupted/)).toBeHidden({ timeout: 14000 })
  await page.goto('/staff/settings')
  await page.locator('summary').filter({ hasText: 'System health' }).click()
  await expect(page.getByText(/Database connected/)).toBeVisible()
  await page.evaluate(() => {
    localStorage.setItem('librebarber:desk', String(Date.now() - 601000))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page).toHaveURL(/staff\/login/)
  await page.goto('/staff/calendar')
  await expect(page.getByText('Access denied.')).toBeVisible()
})
test('owner practice is isolated and records help separately from a pass', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/')) writes.push(r.url())
  })
  await page.goto('/pilot')
  await page.getByText('Practice a full shift').click()
  if (process.env.PILOT_SHOTS) await page.screenshot({ path: '.local/p11/pilot.png' })
  for (const label of [
    'Open drawer',
    'Book sample guest',
    'Check in guest',
    'Start haircut',
    'Complete haircut',
    'Record practice payment',
  ])
    await page.getByRole('button', { name: label, exact: true }).click()
  await page.getByLabel('Practice cash count').fill('220')
  await page.getByText('Close practice shift').click()
  await expect(page.getByText('Drawer balanced')).toBeVisible()
  await page.getByRole('button', { name: 'Needed help' }).click()
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Skipped' }).click()
  await expect(page.getByText('0 of 7 passed')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
  expect(writes).toEqual([])
})

test('another desk receives a closure and reopening without a manual refresh', async ({ page }) => {
  await login(page)
  const second = await page.context().newPage()
  await second.goto('/staff/calendar')
  await expect(second.getByText('Chairs right now')).toBeVisible()
  const notice = second.getByText(/Closed for new bookings on/)
  for (const label of ['Close date', 'Reopen date']) {
    await page
      .locator('summary')
      .filter({ hasText: /Emergency closure|Closed for new bookings/ })
      .click()
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('button', { name: /Confirm pause|Resume bookings/ }).click()
    if (label === 'Close date') await expect(notice).toBeVisible({ timeout: 12000 })
    else await expect(notice).toBeHidden({ timeout: 12000 })
  }
  await second.close()
})
