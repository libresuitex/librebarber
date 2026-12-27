import { setTimeout as wait } from 'node:timers/promises'
import { operatorUrl, withDatabase } from './hosting.mjs'
import { scheduleOptions, scheduled } from './backup-schedule.mjs'

const { hours, keep } = scheduleOptions(process.env)
const once = process.argv.includes('--once')
do {
  try {
    const url = operatorUrl()
    await withDatabase(url, (sql) => scheduled(sql, url, keep))
    console.log(new Date().toISOString(), 'Backup cycle finished.')
  } catch {
    console.error('Backup cycle failed. Check access, migrations and disk space.')
    if (once) process.exitCode = 1
  }
  if (!once) await wait(hours * 3600000)
} while (!once)
