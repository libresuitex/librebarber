import { rehearse } from '../scripts/rehearsal.mjs'
import { verifyRestore } from '../scripts/verify-restore.mjs'
import { upgradeCheck } from '../scripts/upgrade-check.mjs'
import assert from 'node:assert/strict'
import { appendFile, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { withDatabase } from '../scripts/hosting.mjs'
import { migrate } from '../scripts/migrations.mjs'
import { backup, root } from '../scripts/snapshot.mjs'
import { restore } from '../scripts/recover.mjs'

// Only called with randomly named disposable databases from provision().
export async function recoveryFixture(control, url, name) {
  const target = name + '_restore'
  const id = await withDatabase(url.href, async (db) => {
    await db.begin(async (tx) => assert.deepEqual(await migrate(tx), []))
    return backup(db)
  })
  const directory = join(root, id)
  try {
    const proof = await rehearse(id)
    assert.ok(proof.tables > 0)
    const identities = await withDatabase(url.href, async (sql) => {
      assert.deepEqual(await upgradeCheck(sql, id), [])
      return new Set(
        (await sql`select id from uc.staff union select id from uc.customers`).map((row) => row.id),
      )
    })
    await control.unsafe('create database ' + target)
    url.pathname = '/' + target
    await withDatabase(url.href, async (db) => {
      await assert.rejects(restore(db, id, name), /destination/)
      const path = join(directory, 'audit.copy')
      const original = await readFile(path)
      await appendFile(path, 'corrupt')
      await assert.rejects(restore(db, id, target), /Damaged/)
      assert.equal((await db`select to_regnamespace('uc') as schema`)[0].schema, null)
      await writeFile(path, original)
      await restore(db, id, target)
      await assert.rejects(restore(db, id, target), /empty destination/)
      const auth = {
        getUserById: async (id) => ({
          data: { user: identities.has(id) ? { id, email_confirmed_at: 'verified' } : null },
        }),
      }
      const verify = () => verifyRestore(db, id, target, auth, null)
      assert.equal((await verify()).identities, identities.size)
      identities.clear()
      await assert.rejects(verify(), /Missing identity/)
      assert.equal((await db`select count(*)::int n from uc.staff`)[0].n, 4)
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
