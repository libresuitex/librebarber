import { test, expect } from '@playwright/test'
for (const [width, height] of [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1440, 900],
]) {
  test('device check, form controls and result export at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/device-check')
    await page.getByLabel('Device being tested').selectOption('Emulated browser')
    const next = page.getByRole('button', { name: 'Skipped' })
    for (let i = 0; i < 8; i++) {
      await expect(page.getByText('Task ' + (i + 1) + ' of 8')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width + 1,
      )
      await next.click()
    }
    await expect(page.getByRole('main').getByRole('status')).toContainText('0 of 8 passed')
    const href = await page.getByText('Save results').getAttribute('href')
    const file = JSON.parse(decodeURIComponent(href!.split(',')[1]))
    expect(file.answers).toHaveLength(8)
    expect(file.simulated).toBe(true)
    expect(file.retest).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(file.device).toBe('Emulated browser')
    await page.getByText('Review previous answer').click()
    await expect(page.getByText('Task 8 of 8')).toBeVisible()
  })
}
test('pick a real slot and reconnect without submitting a reservation', async ({ page }) => {
  await page.goto('/book')
  await page.getByRole('button', { name: 'See available times' }).click()
  const slot = page.locator('.time').first()
  await page
    .getByText(/No times left/)
    .or(slot)
    .first()
    .waitFor({ state: 'visible' })
  if (!(await slot.isVisible())) await page.getByText(/Next free date/).click()
  await slot.click()
  await expect(page.locator('.time[aria-pressed=true]')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.context().setOffline(true)
  await page.getByRole('button', { name: 'Next dates', exact: true }).click()
  await expect(page.getByText(/Offline\. No request sent/)).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByText(/Offline\. No request sent/)).toBeHidden()
})

test('Android install assets, blocked camera and denied notification permission', async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== 'Android emulation')
  await page.setViewportSize({ width: 360, height: 640 })
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true)
  for (const icon of manifest.icons) {
    const image = await request.get(icon.src)
    expect(image.ok()).toBe(true)
    expect(image.headers()['content-type']).toContain('image/png')
    const png = await image.body()
    expect(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20)).toBe(icon.sizes)
  }
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          throw new DOMException('Blocked', 'NotAllowedError')
        },
      },
    })
    Object.defineProperty(navigator.serviceWorker, 'ready', {
      value: Promise.resolve({ pushManager: { getSubscription: async () => null } }),
    })
    Object.defineProperty(Notification, 'requestPermission', { value: async () => 'denied' })
  })
  await page.goto('/staff/login')
  await page.getByLabel('Email address').fill('owner@example.test')
  await page.locator('input[type=password]').fill('LibreBarber!2026')
  await page.getByRole('button', { name: 'Staff sign-in', exact: true }).click()
  await expect(page.getByText('Chairs right now')).toBeVisible()
  await page.goto('/staff/inventory')
  await page.getByRole('button', { name: 'Add item' }).click()
  await page.getByText('Scan with camera').click()
  await expect(page.getByText(/Camera unavailable/)).toBeVisible()
  await page.getByLabel('Barcode', { exact: true }).fill('01234')
  await expect(page.getByLabel('Barcode', { exact: true })).toHaveValue('01234')
  await page.context().clearCookies()
  const commands: string[] = []
  await page.route('**/api/push', (route) => {
    commands.push(route.request().postDataJSON().command)
    return route.fulfill({ json: { key: 'test-only', enabled: false } })
  })
  await page.goto('/account')
  await page.getByLabel('Email address').fill('customer@example.test')
  await page.locator('input[type=password]').fill('LibreBarber!2026')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.getByText('Enable reminders', { exact: true }).click()
  await expect(page.getByText(/Allow notifications in browser settings/)).toBeVisible()
  expect(commands).toEqual(['status'])
})

test('iPhone Safari offers Home Screen guidance, then standalone keeps booking reachable', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'iPhone emulation')
  await page.goto('/book?service=regular')
  const menu = page.getByRole('button', { name: 'Open menu' })
  await menu.click()
  const install = page.getByRole('button', { name: 'Install app' })
  await install.first().click()
  await expect(page.getByRole('dialog')).toContainText('Add to Home Screen')
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  await page.reload()
  await menu.click()
  await expect(install).toHaveCount(0)
  await page.getByRole('button', { name: 'Close menu' }).click()
  await page.getByRole('button', { name: 'See available times' }).click()
  await page.getByRole('button', { name: 'Next dates', exact: true }).click()
  await page.locator('.time').first().click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Your name').fill('Sample')
  await page.getByLabel('Mobile number').fill('09121234567')
  await expect(page.getByLabel('Your name')).toHaveValue('Sample')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
})

test('tablet kiosk has reachable touch targets after rotation without issuing a ticket', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'Tablet emulation')
  let writes = 0
  await page.route('**/api/kiosk', (route) => {
    if (route.request().postDataJSON().key) writes++
    return route.fulfill({
      json: {
        currency: 'PHP',
        zone: 'Asia/Manila',
        offers: Array.from({ length: 8 }, (_, i) => ({
          id: String(i),
          name: 'Haircut and a long style consultation ' + i,
          time: '2030-01-02T04:00:00Z',
          price: 10000,
          duration: 30,
        })),
      },
    })
  })
  await page.goto('/kiosk#sample-device')
  const rows = page.locator('.kiosk-services .lobby-line')
  await expect(rows).toHaveCount(8)
  for (const [width, height] of [
    [768, 1024],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    expect(
      await rows.evaluateAll((nodes) =>
        nodes.every(
          (node) =>
            node.getBoundingClientRect().height >= 48 &&
            node.getBoundingClientRect().right <= innerWidth,
        ),
      ),
    ).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await rows.last().tap()
    await expect(page.getByText('Join the queue')).toBeVisible()
    await page.getByText('Start over').tap()
  }
  expect(writes).toBe(0)
})
