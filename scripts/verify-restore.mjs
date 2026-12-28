import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Writable } from 'node:stream'
import { settings, withDatabase } from './hosting.mjs'
import { privateStore, verifyImage } from './private-files.mjs'
import { root, tables, transfer, version } from './snapshot.mjs'

// Run before opening the destination to traffic. COPY into a sink, never write to the shop.
export async function verifyDatabase(sql, id, target) {
  if (!/^\d{13}-[a-f0-9-]{36}$/.test(id)) throw Error('Backup ID')
  const manifest = JSON.parse(await readFile(join(root, id, 'manifest.json'), 'utf8'))
  if (manifest.format !== 1 || JSON.stringify(manifest.migrations) !== JSON.stringify(version()))
    throw Error('Version mismatch')
  const result = await sql.begin('isolation level repeatable read read only', async (t) => {
    const [db] = await t`select current_database() as name`
    if (!target || db.name !== target) throw Error('Wrong destination')
    const order = await tables(t)
    if (JSON.stringify(order) !== JSON.stringify(Object.keys(manifest.tables))) throw Error('Table list')
    await t`set local timezone='UTC'`
    await t`set local datestyle='ISO, YMD'`
    // A fresh, untouched restore retains COPY order. Changes require investigation.
    await t`set local max_parallel_workers_per_gather=0`
    await t`set local synchronize_seqscans=off`
    for (const table of order) {
      const source = await t.unsafe('copy uc.' + table + ' to stdout').readable()
      const checksum = await transfer(
        source,
        new Writable({
          write(_chunk, _encoding, done) {
            done()
          },
        }),
      )
      if (checksum !== manifest.tables[table]) throw Error('Table contents')
    }
    const users =
      await t`select id, bool_or(owner) as owner from (select id,owner and active as owner from uc.staff union all select id,false from uc.customers) u group by id`

    const images = await t`select qr from uc.shop union select qr from uc.bookings`
    const names = images.map((r) => r.qr).filter((n) => n && n !== 'simulation')
    if (
      names.length !== Object.keys(manifest.images).length ||
      names.some((n) => !Object.hasOwn(manifest.images, n))
    )
      throw Error('Image list')
    return { users, names, tables: order.length }
  })
  return { result, manifest }
}
export async function verifyRestore(sql, id, target, auth, store) {
  const { result, manifest } = await verifyDatabase(sql, id, target)
  if (!result.users.some((u) => u.owner)) throw Error('Missing active owner')
  for (const user of result.users) {
    const { data, error } = await auth.getUserById(user.id)
    if (
      error ||
      data?.user?.id !== user.id ||
      data.user.deleted_at ||
      (user.owner && !data.user.email_confirmed_at)
    )
      throw Error('Missing identity')
  }
  for (const name of result.names) await verifyImage(store, name, manifest.images[name])
  return { tables: result.tables, identities: result.users.length, images: result.names.length }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [id, flag, target, to, origin] = process.argv.slice(2)
    const env = settings('.env.restore')
    if (
      !env.RESTORE_DATABASE_URL ||
      flag !== '--into' ||
      !target ||
      to !== '--to' ||
      !origin ||
      origin !== env.SUPABASE_URL
    )
      throw Error()
    const admin = createClient(origin, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    }).auth.admin
    const store = await privateStore(env)
    const result = await withDatabase(env.RESTORE_DATABASE_URL, (sql) =>
      verifyRestore(sql, id, target, admin, store),
    )
    console.log('Matched restored data', result)
    console.log('Test owner sign-in and staff permissions in isolation before switching sites.')
  } catch {
    console.error(
      'Verification stopped. Check the untouched destination, backup version, restored Auth IDs and private files. Keep the original shop in place.',
    )
    process.exitCode = 1
  }
}
