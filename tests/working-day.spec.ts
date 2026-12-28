import { test, expect, type Page } from '@playwright/test'
test.use({ serviceWorkers: 'block' })
async function signIn(p: Page) {
  await p.goto('/staff/login')
  await p.getByLabel('Email address').fill('owner@example.test')
  await p.locator('input[type=password]').fill('LibreBarber!2026')
  await p.getByRole('button', { name: 'Staff sign-in', exact: true }).click()
  await expect(p.getByText('Chairs right now')).toBeVisible()
}
test('day tools, resumable tips and a mobile rehearsal without live transactions', async ({
  page: p,
}) => {
  await signIn(p)
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const summary = (name: string) => p.locator('.shift-tools > button').filter({ hasText: name })
  await summary('Today’s briefing').click()
  await expect(p.getByText(/Scheduled barbers/)).toBeVisible()
  if (process.env.PHASE_SHOTS) {
    await p.mouse.move(0, 0)
    await p.screenshot({ animations: 'disabled', path: '.local/p10/briefing.png' })
  }
  await summary('Today’s briefing').click()
  await summary('First day guide').click()
  await button('Mark tip done').click()
  await p.reload()
  await expect(summary('First day guide')).toContainText('1 of 5')
  await summary('First day guide').click()
  await button('Start guided tour').click()
  await expect(p.getByText(/First day tour · 1/)).toBeVisible()
  await button('Next stop').click()
  await expect(p.getByText(/First day tour · 2/)).toBeVisible()
  await button('End tour').click()
  await p.goto('/staff/calendar')
  await summary('Shift handover').click()
  await p.getByLabel('For the next shift').selectOption('task')
  await p.getByLabel('Message', { exact: true }).fill('Check towels')
  await button('Add to handover').click()
  await expect(p.getByText('Check towels')).toBeVisible()
  await button('Mark task done').click()
  await expect(p.getByText('Check towels')).toHaveCount(0)
  await summary('Closing checklist').click()
  await expect(p.getByText('Review daily totals')).toBeVisible()
  await p.setViewportSize({ width: 390, height: 844 })
  const fits = async () =>
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391)
  await fits()
  await p.goto('/staff/setup')
  await button('Get started').click()
  const step = p.getByLabel('Go to setup step')
  await step.selectOption('8')
  const starter = p.getByLabel('Start with a schedule')
  for (const name of ['solo', 'small', 'large']) {
    await starter.selectOption(name)
    await expect(p.getByText(/Review before saving/)).toBeVisible()
    await fits()
  }
  await step.selectOption('13')
  const practice = p.locator('summary').filter({ hasText: 'Practice a full shift' })
  await practice.click()
  const writes: string[] = []
  p.on('request', (r) => {
    if (/\/api\/(attendance|book|pos|walk|inventory)$/.test(r.url())) writes.push(r.url())
  })
  for (const name of [
    'Open drawer',
    'Book sample guest',
    'Check in guest',
    'Start haircut',
    'Complete haircut',
  ])
    await button(name).click()
  await p.getByLabel(/Simulate verified/).check()
  await fits()
  if (process.env.PHASE_SHOTS)
    await practice.locator('..').screenshot({ animations: 'disabled', path: '.local/p10/practice.png' })
  await button('Record practice payment').click()
  await expect(p.getByText(/2 jars left/)).toBeVisible()
  await p.getByLabel('Practice cash count').fill('0')
  await button('Close practice shift').click()
  await expect(p.getByText('Drawer balanced')).toBeVisible()
  await button('Restart exercise').click()
  await expect(button('Open drawer')).toBeVisible()
  expect(writes).toEqual([])
})

test('recover a lost checkout response across refresh and retry only a missing sale', async ({
  page: p,
}) => {
  await signIn(p)
  await p.goto('/staff/pos')
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  await p.getByLabel('Opening cash').fill('0')
  await button('Open shift').click()
  const select = p.getByRole('combobox', { name: 'Booking' })
  await select.selectOption('retail')
  await p.getByText('Manage products', { exact: true }).click()
  await p.getByLabel('Product name').fill('Training balm')
  await p.getByLabel('Unit price').fill('50')
  await button('Add product').click()
  const ids: string[] = []
  await p.route('**/api/pos', async (route) => {
    const b = route.request().postDataJSON()
    if (b.command === 'pay') {
      ids.push(b.input.id)
      if (ids.length === 1) expect((await route.fetch()).ok()).toBe(true)
      if (ids.length <= 2) return route.abort('failed')
    }
    await route.continue()
  })
  const pay = async () => {
    await p.getByRole('button', { name: /\+ Training balm/ }).click()
    await button('Complete payment').click()
    await expect(button('Check payment')).toBeVisible()
  }
  await pay()
  await p.reload()
  await button('Check payment').click()
  await expect(p.locator('.sale-slip')).toContainText('Training balm')
  expect(ids).toHaveLength(1)
  await button('Return to checkout').click()
  await select.selectOption('retail')
  await pay()
  await button('Check payment').click()
  await button('Retry saving payment').click()
  await expect(p.locator('.sale-slip')).toContainText('Training balm')
  expect(ids).toHaveLength(3)
  expect(ids[1]).toBe(ids[2])
  await button('Return to checkout').click()
  await p.getByText('Shift open · Close or review').click()
  await p.getByLabel('Cash counted including float').fill('100')
  await button('Close shift').click()
  await expect(p.getByText(/Difference .*0$/).first()).toBeVisible()
})
