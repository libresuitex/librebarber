import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { settings, withDatabase } from './hosting.mjs'
import { listBackups } from './backup-schedule.mjs'
import { restore } from './recover.mjs'

const prompt = createInterface({ input: stdin, output: stdout })
async function guide() {
  const url = settings('.env.restore').RESTORE_DATABASE_URL
  const address = new URL(url)
  const target = decodeURIComponent(address.pathname.slice(1))
  if (!target || !['postgresql:', 'postgres:'].includes(address.protocol)) throw Error()
  const ids = await listBackups()
  if (!ids.length) throw Error()
  console.log('1. Choose a private snapshot. Keep the original shop offline during recovery.')
  ids.forEach((id, i) => console.log(i + 1, new Date(Number(id.slice(0, 13))).toISOString(), id))
  const id = ids[Number(await prompt.question('Snapshot number? ')) - 1]
  if (!id) throw Error()
  console.log('2. Check your empty recovery destination', address.host, target)
  console.log('You will need the original SESSION_SECRET for authenticator accounts.')
  const answer = await prompt.question(
    'Type RESTORE ' + target + ' to continue, or press Enter to cancel. ',
  )
  if (answer !== 'RESTORE ' + target) return console.log('Cancelled. No changes.')
  await withDatabase(url, async (sql) => {
    await restore(sql, id, target)
    const [r] =
      await sql`select (select count(*) from uc.staff) staff,(select count(*) from uc.bookings) visits,(select count(*) from uc.authenticators) factors`
    console.log(
      '3. Verified restored counts',
      r.staff,
      'staff,',
      r.visits,
      'visits,',
      r.factors,
      'authenticators.',
    )
  })
  console.log(
    'Keep bookings paused. Restore Supabase Auth separately, verify private files, then test sign-in and a sample visit before reopening.',
  )
  console.log('For private images run npm run restore:files --', id, '--to <destination Supabase URL>')
}
try {
  await guide()
} catch {
  console.error(
    'Recovery stopped. Check .env.restore, the snapshot files, matching migration version and empty destination. Verify destination status before retrying.',
  )
  process.exitCode = 1
} finally {
  prompt.close()
}
