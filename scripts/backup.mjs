import { operatorUrl, withDatabase } from './hosting.mjs'
import { monitoredBackup } from './monitored-backup.mjs'
try {
  const id = await withDatabase(operatorUrl(), monitoredBackup)
  console.log('Saved a private shop snapshot under .local/backups/' + id)
  console.log('Keep an encrypted off-machine copy. Back up Supabase Auth separately.')
} catch {
  console.error('Backup failed. Check operator access, migration history and free space.')
  process.exitCode = 1
}
