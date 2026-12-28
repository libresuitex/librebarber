import { readdir, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { root } from './snapshot.mjs'
import { backup } from './snapshot.mjs'
import { rehearse } from './rehearsal.mjs'
import { monitoredBackup } from './monitored-backup.mjs'
export const backupId = /^\d{13}-[a-f0-9-]{36}$/
export function scheduleOptions(env) {
  const hours = Number(env.BACKUP_HOURS ?? 24)
  const keep = Number(env.BACKUP_KEEP ?? 14)
  if (
    !Number.isInteger(hours) ||
    hours < 1 ||
    hours > 24 ||
    !Number.isInteger(keep) ||
    keep < 2 ||
    keep > 365
  )
    throw Error('Use 1–24 hours and keep 2–365 snapshots.')
  return { hours, keep }
}
export async function listBackups(folder = root) {
  return (await readdir(folder, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && backupId.test(d.name))
    .map((d) => d.name)
    .sort()
    .reverse()
}
export async function prune(folder, group, keep, latest) {
  let retained = 1
  for (const id of await listBackups(folder)) {
    if (id >= latest) continue
    const dir = join(folder, id)
    if ((await readFile(join(dir, 'scheduled'), 'utf8').catch(() => null)) !== group) continue
    if (retained++ >= keep) await rm(dir, { recursive: true })
  }
}
export async function scheduled(sql, url, keep) {
  // Only rotate backups marked by this scheduler for this database.
  const address = new URL(url)
  const group = createHash('sha256')
    .update([address.host, address.pathname, address.username].join('|'))
    .digest('hex')
  const [row] = await sql`select pg_try_advisory_lock(721445) as locked`
  if (!row.locked) return
  try {
    const id = await monitoredBackup(sql, async (source) => {
      const id = await backup(source)
      const checked = await rehearse(id)
      await writeFile(
        join(root, id, 'verified.json'),
        JSON.stringify({ ...checked, at: new Date().toISOString() }),
        { flag: 'wx', mode: 0o600 },
      )
      return id
    })
    await writeFile(join(root, id, 'scheduled'), group, { flag: 'wx', mode: 0o600 })
    await prune(root, group, keep, id)
  } finally {
    await sql`select pg_advisory_unlock(721445)`
  }
}
