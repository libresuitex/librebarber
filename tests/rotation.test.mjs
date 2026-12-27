import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prune, scheduleOptions, listBackups } from '../scripts/backup-schedule.mjs'
test('rotation keeps manual, other shop and latest scheduled copies', async (t) => {
  assert.throws(() => scheduleOptions({ BACKUP_KEEP: '0' }))
  assert.throws(() => scheduleOptions({ BACKUP_HOURS: '-1' }))
  const folder = await mkdtemp(join(tmpdir(), 'rotation-'))
  t.after(() => rm(folder, { recursive: true }))
  for (const [i, tag] of ['a', 'b', '', 'a', 'a'].entries()) {
    const d = join(folder, String(1700000000000 + i) + '-' + 'a'.repeat(36))
    await mkdir(d)
    if (tag) await writeFile(join(d, 'scheduled'), tag)
  }
  const ids = await listBackups(folder)
  await prune(folder, 'a', 2, ids[0])
  assert.deepEqual(await listBackups(folder), ids.slice(0, 4))
})
