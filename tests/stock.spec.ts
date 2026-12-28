import { readFile } from 'node:fs/promises'
import zxing from '@zxing/library'
import { test, expect } from '@playwright/test'
test('inventory on mobile, scanner input and private workbook', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/staff/inventory')
  await expect(p.getByText('Access denied.')).toBeVisible()
  await p.goto('/staff/login')
  await p.getByLabel('Email address').fill('owner@example.test')
  await p.locator('input[type=password]').fill('LibreBarber!2026')
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  await button('Staff sign-in').click()
  await expect(p.getByText('Chairs right now')).toBeVisible()
  await p.goto('/staff/inventory')
  await button('Add item').click()
  await p.getByLabel('Item name', { exact: true }).fill('Tonic')
  await p.getByLabel('Selling price').fill('150')
  await p.getByLabel('Barcode', { exact: true }).fill('001234567')
  await p.getByLabel('Low stock alert at').fill('1')
  await button('Save item').click()
  await p.getByText(/low or empty/).click()
  await button('Restock').first().click()
  await p.getByText('Receive stock or record a loss').click()
  await p.getByLabel('Quantity (pcs)').fill('3')
  await p.getByLabel('Total cost for this batch').fill('270')
  let writes = 0
  await p.route('**/api/inventory', async (route) => {
    if (route.request().postDataJSON().command !== 'receive') return route.continue()
    writes++
    const result = await route.fetch()
    expect(result.ok()).toBe(true)
    await route.abort('failed')
  })
  await button('Add stock').click()
  await expect(button('Add stock')).toHaveCount(0)
  await button('Check latest stock').click()
  await expect(p.getByText('3 pcs', { exact: true })).toBeVisible()
  expect(writes).toBe(1)
  await p.unroute('**/api/inventory')
  await expect(p.getByText('3 pcs', { exact: true })).toBeVisible()
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await button('Reports').click()
  const event = p.waitForEvent('download')
  await button('Download inventory Excel').click()
  const file = info.outputPath('inventory.xlsx')
  await (await event).saveAs(file)
  expect((await readFile(file)).subarray(0, 2).toString()).toBe('PK')
  const response = await p.goto('/staff/pos')
  expect(response?.headers()['permissions-policy']).toContain('camera=(self)')
  await p.getByLabel('Opening cash').fill('10')
  await button('Open shift').click()
  await p.getByRole('combobox', { name: 'Booking' }).selectOption('retail')
  const input = p.getByLabel('Scan or type barcode')
  await input.fill('001234567')
  await input.press('Enter')
  await expect(p.getByText('Added Tonic')).toBeVisible()
  const { QRCodeWriter, BarcodeFormat } = zxing
  const matrix = new QRCodeWriter().encode('001234567', BarcodeFormat.QR_CODE, 33, 33, new Map())
  const cells = Array.from({ length: 33 }, (_, y) =>
    Array.from({ length: 33 }, (_, x) => matrix.get(x, y)),
  )
  await p.evaluate((data) => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 330
        const ctx = canvas.getContext('2d')!
        const stream = canvas.captureStream(10)
        function draw() {
          ctx.fillStyle = 'white'
          ctx.fillRect(0, 0, 330, 330)
          ctx.fillStyle = 'black'
          data.forEach((row, y) =>
            row.forEach((v, x) => {
              if (v) ctx.fillRect(x * 10, y * 10, 10, 10)
            }),
          )
          if (stream.active) requestAnimationFrame(draw)
        }
        draw()
        return stream
      },
    })
  }, cells)
  await button('Scan with camera').click()
  await expect(button('Remove')).toHaveCount(2)
  await button('Complete payment').click()
  await expect(p.getByText('Payment recorded', { exact: true })).toBeVisible()
  await p.getByText('Shift open · Close or review').click()
  await p.getByLabel('Cash counted including float').fill('310')
  await button('Close shift').click()
  await expect(p.getByLabel('Opening cash')).toBeVisible()
  await p.goto('/staff/inventory')
  await expect(p.getByText('1 pcs', { exact: true })).toBeVisible()
})
