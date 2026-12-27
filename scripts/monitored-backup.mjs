import { backup } from './snapshot.mjs'

// A failed status write must not remove a valid snapshot or mask the original error.
export async function monitoredBackup(sql, save = backup) {
  let id
  try {
    id = await save(sql)
  } catch (error) {
    try {
      await sql`insert into uc.audit(action) values('Snapshot failed')`
    } catch {
      /* unreachable database */
    }
    throw error
  }
  try {
    await sql`insert into uc.audit(action) values('Snapshot saved')`
  } catch {
    console.warn('Snapshot saved but the health panel could not be updated. Check operator permissions.')
  }
  return id
}
