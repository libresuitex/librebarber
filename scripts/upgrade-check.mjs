import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { migrate } from './migrations.mjs'
import { root, tables } from './snapshot.mjs'
import { operatorUrl, withDatabase } from './hosting.mjs'
export async function upgradeCheck(sql, id) {
  if (!/^\d{13}-[a-f0-9-]{36}$/.test(id)) throw Error('snapshot')
  const dir = join(root, id)
  const m = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'))
  const age = Date.now() - Date.parse(m.created)
  if (m.format !== 1 || !(age >= 0 && age <= 86400000)) throw Error('snapshot')
  const pending = await sql.begin('isolation level repeatable read read only', async (t) => {
    const [db] = await t`select current_setting('server_version_num')::int as version`
    if (db.version < 140000) throw Error('version')
    const plan = await migrate(t, { plan: true })
    const history = await t`select name,checksum from librebarber_ops.migrations order by name`
    if (!history.length || JSON.stringify(history) !== JSON.stringify(m.migrations))
      throw Error('history')
    const order = await tables(t)
    if (!order.length || JSON.stringify(order) !== JSON.stringify(Object.keys(m.tables)))
      throw Error('tables')
    const names = await t`select qr from uc.shop union select qr from uc.bookings`
    if (names.some(({ qr }) => qr && qr !== 'simulation' && !m.images?.[qr])) throw Error('images')
    return plan
  })
  for (const [name, sum] of [
    ...Object.entries(m.tables).map(([k, v]) => [k + '.copy', v]),
    ...Object.entries(m.images),
  ]) {
    if (!/^([a-z_0-9]+\.copy|[\w-]{43}\.png)$/.test(name)) throw Error('filename')
    const hash = createHash('sha256')
    await pipeline(createReadStream(join(dir, name)), hash)
    if (hash.digest('hex') !== sum) throw Error('checksum')
  }
  return pending
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const pending = await withDatabase(operatorUrl(), (sql) => upgradeCheck(sql, process.argv[2]))
    console.log(
      'Snapshot files, PostgreSQL and migration history checked. Pending migrations:',
      pending.length,
      ...pending,
    )
    console.log(
      'Confirm the snapshot belongs to this shop and verify the separate Auth backup. Then run npm run migrate, rebuild and run npm run doctor -- --database.',
    )
  } catch {
    console.error(
      'Upgrade check stopped. Use a fresh backup ID from the installed version. Check PostgreSQL 14+, file integrity and migration history. No migrations applied.',
    )
    process.exitCode = 1
  }
}
