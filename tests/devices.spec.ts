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
    expect(file.device).toBe('Emulated browser')
    await page.getByText('Review previous answer').click()
    await expect(page.getByText('Task 8 of 8')).toBeVisible()
  })
}
