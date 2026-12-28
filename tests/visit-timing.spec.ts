import { test, expect } from '@playwright/test'
import { addDay, dayOf } from '../lib/model'
test('first-time guest reaches a saved booking once, with machine timing reported separately', async ({
  page,
}, info) => {
  let count = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/book')) count++
  })
  const start = performance.now()
  await page.goto('/book')
  await page.getByRole('button', { name: 'See available times' }).click()
  await page.getByLabel('Calendar date').fill(addDay(dayOf(Date.now()), 6))
  const slot = page.locator('.time').first()
  const next = page.getByRole('button', { name: /Next free date/ })
  await expect(slot.or(next).first()).toBeVisible()
  if (await next.isVisible()) await next.click()
  await slot.click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Your name').fill('Timing trial')
  await page.getByLabel('Mobile number').fill('09123456278')
  await page
    .getByRole('button', { name: /Hold my slot|Send request|Request appointment/ })
    .first()
    .click()
  await expect(page.locator('.receipt').first()).toBeVisible()
  const elapsed = Math.round(performance.now() - start)
  await info.attach('Automated booking time', {
    body: String(elapsed) + ' ms',
    contentType: 'text/plain',
  })
  expect(count).toBe(1)
  expect(elapsed).toBeLessThan(60000)
})
test('observer keeps assisted attempts separate from independent finishes', async ({ page }) => {
  await page.goto('/pilot')
  await page.getByText('Time a first visit').click()
  for (const outcome of ['With help', 'Finished alone']) {
    await page.getByRole('button', { name: 'Start timer', exact: true }).click()
    await page.getByRole('button', { name: outcome }).click()
  }
  await expect(page.getByText(/1 of 2 finished independently/)).toContainText('50%')
  await page.getByText('Clear timings').click()
  await expect(page.getByText('Download anonymous timings')).toHaveCount(0)
})
