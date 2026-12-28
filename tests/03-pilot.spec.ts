import { worksheets } from '../lib/pilot-steps'
import { expect, test } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'
import { databaseUrl } from '../lib/database-url'
import { problems } from '../scripts/hosting.mjs'
import { migrations } from '../scripts/migrations.mjs'

test('new shop downloads match the build and generate private settings offline', async ({
  page,
  request,
}, info) => {
  await page.goto('/help')
  await page.getByRole('link', { name: 'Installation guide' }).click()
  await expect(page).toHaveURL(/\/install$/)
  const sql = await request.get('/install/database')
  expect(sql.ok()).toBeTruthy()
  const body = await sql.text()
  expect(body.trim()).toMatch(/select \* from pg_temp\.prepare_shop\(\);$/)
  for (const { checksum } of migrations()) expect(body).toContain(checksum)
  const saved = info.outputPath('settings.html')
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download offline settings helper' }).click()
  await (await download).saveAs(saved)
  await page.goto(pathToFileURL(saved).href)
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const input = (name: string) => page.locator('input[name="' + name + '"]')
  await input('origin').fill('https://shop.example.org/')
  await input('pool').fill(
    'postgresql://postgres.abcdefghijklmnopqrst:[YOUR-PASSWORD]@aws-0-example.pooler.supabase.com:5432/postgres',
  )
  await input('password').fill('a'.repeat(64))
  await input('publicKey').fill('sb_publishable_' + 'b'.repeat(32))
  await input('secretKey').fill('sb_secret_' + 'c'.repeat(32))
  await page.getByText('Create private settings').click()
  await expect(page.getByRole('alert')).toContainText('6543')
  await input('pool').fill((await input('pool').inputValue()).replace('5432', '6543'))
  await page.getByText('Create private settings').click()
  const output = page.getByLabel('Private settings', { exact: true })
  await expect(output).toBeVisible()
  const env = parseEnv(await output.inputValue())
  expect(problems({ ...env, DATABASE_URL: databaseUrl(env) })).toEqual([])
  expect(new Set([env.SESSION_SECRET, env.MAINTENANCE_JOB_SECRET, env.OWNER_SETUP_CODE]).size).toBe(3)
  expect(env.ALLOW_LIVE_GCASH).toBe('false')
  expect(env.ALLOW_LIVE_RESERVATIONS).toBe('false')
  await page.getByText('Clear everything').click()
  await expect(output).toHaveValue('')
  expect(requests).toEqual([])
})
test('search help, review suggestions and refuse simulated device evidence', async ({ page }) => {
  await page.goto('/help')
  await page.getByRole('searchbox').fill('barber absent')
  await page.getByRole('button', { name: 'A barber is absent' }).click()
  await expect(page.getByText(/Offer a replacement/)).toBeVisible()
  await page.goto('/book')
  await page.getByText('Suggest times this week').click()
  const panel = page.locator('details').filter({ hasText: 'Suggest times this week' })
  await panel.getByLabel('Preferred time').selectOption('afternoon')
  await panel.getByRole('button').first().click()
  await expect(page.getByRole('heading', { name: 'Pick a time' })).toBeVisible()
  await expect(page.locator('button.time[aria-pressed=true]').first()).toBeVisible()
  await page.goto('/pilot')
  await page.getByText('Review pilot results').click()
  await page.getByLabel('Device check · JSON').setInputFiles({
    name: 'sample.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        title: 'Device check',
        simulated: true,
        device: 'Emulated browser',
        answers: Array.from({ length: 8 }, (_, i) => ({ task: 'Check ' + i, result: 'Passed' })),
      }),
    ),
  })
  await expect(page.getByText('Use a physical phone or tablet.')).toBeVisible()
})

test('a keyboard user resumes setup at large text without saving a password', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/install')
  await page.getByLabel('I saved the app password').check()
  await page.reload()
  const resume = page.getByRole('link', { name: 'Continue with step 2' })
  await resume.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#install-1')).toBeFocused()
  await page.addStyleTag({ content: 'html {font-size: 200% !important}' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361)
  expect(await page.evaluate(() => localStorage.getItem('librebarber:install:1'))).toBe('1')
  await page.getByRole('button', { name: 'Reset checklist only' }).click()
  await expect(page.getByLabel('I saved the app password')).not.toBeChecked()
})
test('installation observer can report a timed blocker and unfinished setup without entering personal details', async ({
  page,
}) => {
  await page.goto('/pilot')
  await page.getByText('Optional installation and setup check').click()
  const sheet = page.locator('section').filter({ hasText: 'First day setup' }).last()
  await sheet.getByText('Time this task').click()
  await sheet.getByText('Pause timer').click()
  await sheet.getByLabel('What got in the way?').selectOption('Unclear wording')
  await sheet.getByRole('button', { name: 'Blocked' }).click()
  await sheet.getByText(/Stop here/).click()
  const url = await sheet.getByText('Save results').getAttribute('href')
  const report = JSON.parse(decodeURIComponent(url!.split(',')[1]))
  expect(report.answers[0]).toMatchObject({
    result: 'Blocked',
    reason: 'Unclear wording',
    seconds: expect.any(Number),
  })
  expect(report.answers.slice(1).every((a: { result: string }) => a.result === 'Skipped')).toBe(true)
  expect(report.retest).toHaveLength(6)
})
test('practice gives feedback, resets and makes no shop writes', async ({ page }) => {
  await page.goto('/pilot')
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET') writes.push(r.url())
  })
  await page.getByText('Practice difficult situations').click()
  await page.getByText('Mark paid', { exact: true }).click()
  await expect(page.getByText('Try again.', { exact: true })).toBeVisible()
  for (const choice of [
    'Keep the payment pending',
    'Check the guest in and keep them waiting',
    'Look up the receipt first',
    'Record 800 and investigate the difference',
  ]) {
    await page.getByText(choice).click()
    await page.getByRole('button', { name: /Next situation|Finish practice/ }).click()
  }
  await page.getByText('Practice again').click()
  await expect(page.getByText(/Front desk · 1/)).toBeVisible()
  expect(writes).toEqual([])
})

test('pilot feedback prioritizes blockers and only clears a task with a passing repeat', async ({
  page,
}) => {
  await page.goto('/pilot')
  await page.getByText('Review pilot results').click()
  const sheet = worksheets[0]
  const upload = (results: string[]) =>
    page.getByLabel('First day setup · JSON').setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          title: sheet.name,
          simulated: false,
          answers: sheet.steps.map((task, i) => ({ task, result: results[i] || 'Passed' })),
        }),
      ),
    })
  await upload(['Skipped', 'Blocked'])
  await expect(page.getByText('Pilot feedback · 2 open')).toBeVisible()
  await expect(page.locator('article').first()).toContainText('Blocked')
  await page.getByLabel('Follow up').first().selectOption('Retest')
  await expect(page.getByText(/Pilot pending/)).toBeVisible()
  await upload([])
  await expect(page.getByText('Pilot feedback · 0 open')).toBeVisible()
  await expect(page.getByText('Passed retest')).toHaveCount(2)
  await expect(page.getByText(/Pilot pending/)).toBeVisible()
})
