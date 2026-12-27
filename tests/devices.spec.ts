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
