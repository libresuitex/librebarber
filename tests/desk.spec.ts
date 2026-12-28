import { expect, test, type Page } from '@playwright/test'
async function login(page: Page, email = 'owner@example.test') {
  await page.goto('/staff/login')
  await page.getByLabel('Email address').fill(email)
  await page.locator('input[type=password]').fill('LibreBarber!2026')
  await page.getByRole('button', { name: 'Staff sign-in', exact: true }).click()
  await expect(page.getByText('Daily agenda', { exact: true })).toBeVisible()
}
test('owner can focus on service without losing access to the closing checklist', async ({ page }) => {
  await login(page)
  const button = page.getByRole('button', { name: 'Essentials only' })
  await button.click()
  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.day-overview')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Closing checklist/ })).toBeVisible()
  await button.click()
  await expect(page.locator('.day-overview')).toBeVisible()
})
test('express mode prepares an editable ticket and never saves on open', async ({ page }) => {
  await login(page)
  const desk = page.getByRole('button', { name: 'Express desk' })
  await desk.click()
  await page.getByRole('button', { name: 'Add a walk-in' }).click()
  const name = page.getByLabel('First name or nickname')
  await expect(name).toHaveValue(/^Walk-in [A-F0-9]{4}$/)
  await page.getByRole('combobox', { name: 'Source', exact: true }).selectOption('phone')
  await expect(name).toHaveValue('')
})
