import { expect, test } from '@playwright/test'
import { addDay, dayOf } from '../lib/model'

test('data saver skips optional photo requests before hydration and supports an explicit override', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'Save-Data': 'on' })
  const downloads: string[] = []
  page.on('request', (req) => {
    if (req.resourceType() === 'image' && /\/_next\/image|shop-image|\.webp/.test(req.url()))
      downloads.push(req.url())
  })
  await page.goto('/')
  const toggle = page.getByRole('button', { name: /Data saver/ })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.editorial-hero-photo')).toHaveCount(0)
  await page.goto('/book')
  await page.getByText('Browse haircut ideas').click()
  await expect(page.locator('.style-examples img')).toHaveCount(0)
  expect(downloads).toEqual([])
  await page.goto('/')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(page.locator('.editorial-hero-photo img')).toBeVisible()
})
test('keyboard focus moves without submitting or silently changing the date', async ({ page }) => {
  await page.goto('/book')
  await page.getByRole('button', { name: 'See available times' }).click()
  const day = addDay(dayOf(Date.now()), 4)
  await page.getByLabel('Calendar date').fill(day)
  const days = page.locator('button.day')
  await days.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(days.nth(1)).toBeFocused()
  await expect(page.getByLabel('Calendar date')).toHaveValue(day)
  const times = page.locator('.times').first().locator('.time')
  await times.first().focus()
  await page.keyboard.press('End')
  await expect(times.last()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(times.last()).toHaveAttribute('aria-pressed', 'true')
})
test('owner can inspect health and demo never calls a live provider', async ({ page: p }) => {
  await p.goto('/staff/login')
  await p.getByLabel('Email address').fill('owner@example.test')
  await p.locator('input[type=password]').fill('LibreBarber!2026')
  await p.getByRole('button', { name: 'Staff sign-in', exact: true }).click()
  await expect(p.getByRole('button', { name: 'Customize overview' })).toBeVisible()
  await p.getByText('Pin tools', { exact: true }).click()
  await p.getByRole('checkbox', { name: 'Reports', exact: true }).check()
  await p.reload()
  await expect(p.locator('.workspace a[href="/staff/reports"]:visible').first()).toBeVisible()
  await p.getByRole('button', { name: /Today’s briefing/ }).click()
  await p.getByText('Seven day demand forecast').click()
  await expect(p.getByText(/reserved · .* available in shifts/)).toHaveCount(7)
  await p.getByText('Last seven full days').click()
  await expect(p.getByText(/Checkout sales ·/)).toBeVisible()
  await p.goto('/staff/settings')
  await p.getByText('System health', { exact: false }).first().click()
  await p.getByText('Installation doctor', { exact: true }).click()
  await expect(p.getByText(/Demo database connected/)).toBeVisible()
  await expect(p.getByText(/Release checks are off/)).toBeVisible()
  await p.getByText(/Release readiness ·/).click()
  await expect(p.getByText('A demo cannot verify hosted settings.')).toBeVisible()
  await p.getByText('Walk through recovery').click()
  await p.getByRole('button', { name: 'Next step', exact: true }).click()
  await expect(p.getByText(/Prepare an empty database/)).toBeVisible()
  await p.setViewportSize({ width: 375, height: 740 })
  const panel = p.getByRole('region', { name: 'Update manager' })
  await panel.getByText('How updates work').click()
  await expect(panel.getByText(/You choose when to publish/)).toBeVisible()
  const click = (name: string) => panel.getByRole('button', { name, exact: true }).click()
  const release = {
    status: 'available',
    tag: 'v999.0.0',
    target: 'a'.repeat(40),
    notes: '<img src=x> Booking improvements',
    onMain: true,
    pending: [] as string[] | null,
  }
  let refresh = false
  await p.route('**/api/updates', (route) => {
    refresh = route.request().postDataJSON().refresh
    return route.fulfill({ json: release })
  })
  await p.reload()
  await p.getByText('System health', { exact: false }).first().click()
  await panel.getByText(/What changed/).click()
  await expect(panel.locator('img')).toHaveCount(0)
  await expect(panel.getByText(/Booking improvements/)).toBeVisible()
  async function backup() {
    await click('Plan my update')
    await expect(panel.getByRole('button', { name: 'Continue' })).toBeDisabled()
    await panel.getByRole('checkbox').check()
    await click('Continue')
  }
  await backup()
  await click('Netlify with an unchanged GitHub fork')
  expect(refresh).toBe(true)
  await expect(panel.getByText(release.target)).toBeVisible()
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await click('I need help')
  await expect(panel.getByText('Download update plan')).toHaveAttribute(
    'download',
    'LibreBarber-v999.0.0.txt',
  )
  await click('Start over')
  release.onMain = false
  await backup()
  await expect(panel.getByText('Ask your hosting helper')).toBeVisible()
  await click('Start over')
  release.onMain = true
  release.pending = ['99999999999999_test.sql']
  await backup()
  await expect(panel.getByText('Download update plan')).toHaveAttribute(
    'href',
    /99999999999999_test.sql/,
  )
  await click('Start over')
  release.target = 'b'.repeat(40)
  await backup()
  await expect(panel.getByText(/Check the release again/)).toBeVisible()
  release.pending = null
  await click('Check again')
  await expect(panel.getByText(/Could not verify/)).toBeVisible()
  await expect(panel.getByText('Plan my update')).toHaveCount(0)
})
