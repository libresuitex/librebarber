import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { test, expect } from '@playwright/test'
test('owner closes a day and downloads reports on mobile', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/staff/reports')
  await expect(p.getByText('Access denied.')).toBeVisible()
  await p.goto('/staff/login')
  await p.getByLabel('Email address').fill('owner@example.test')
  await p.locator('input[type=password]').fill('LibreBarber!2026')
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  await button('Staff sign-in').click()
  await expect(p.getByText('Chairs right now')).toBeVisible()
  await p.goto('/staff/reports')
  await p.getByLabel('Report date').fill('2024-02-29')
  await expect(p.getByText(/2024-02-29 ·/)).toBeVisible()
  for (const label of [
    'Compare with previous period',
    'Payments to review',
    'Customer retention · last 28 full days',
  ]) {
    const panel = p
      .locator('details')
      .filter({ has: p.locator('summary').filter({ hasText: label }) })
      .last()
    await panel.locator('summary').first().click()
    await expect(panel.locator('p').first()).toBeVisible()
    await panel.locator('summary').first().click()
  }
  const expense = p.getByRole('spinbutton', { name: 'Supplies' })
  await expense.fill('42.75')
  await button('Save Supplies').click()
  await expect(p.getByText(/Expenses · .*42.75/)).toBeVisible()
  await p.getByRole('combobox', { name: 'Period' }).selectOption('month')
  await expect(p.getByText(/2024-02-01 to 2024-02-29/)).toBeVisible()
  await expect(p.getByText(/Expenses · .*42.75/)).toBeVisible()
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  for (const [label, ext] of [
    ['Excel', 'xlsx'],
    ['PDF', 'pdf'],
  ]) {
    const event = p.waitForEvent('download')
    await button('Download ' + label).click()
    const file = await event
    expect(file.suggestedFilename()).toBe('LibreBarber-2024-02-01_2024-02-29.' + ext)
    const path = info.outputPath('owner.' + ext)
    await file.saveAs(path)
    const bytes = await readFile(path)
    if (ext === 'pdf') expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1)
    else expect(bytes.subarray(0, 2).toString()).toBe('PK')
  }
})
