import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, writeFile, rm, readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import postgres from 'postgres'
import { provision } from './fixture'

test('guided restore and upgrade preserve custom settings, prices and bookings', async (t) => {
  const f = await provision()
  const src = postgres(f.env.DATABASE_URL, { max: 1 })
  const url = new URL(f.env.DATABASE_URL)
  const target = url.pathname.slice(1) + '_guide'
  let created = false
  t.after(async () => {
    try {
      if (created) await src.unsafe('drop database ' + target + ' with (force)')
    } finally {
      await src.end()
      await f.drop()
    }
  })
  await f.assertIsolated(src)
  await src`update uc.shop set address='Custom Street'`
  await src`update uc.services set price=25000`
  const folder = await mkdtemp(join(tmpdir(), 'shop-guide-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  await cp('supabase/migrations', join(folder, 'supabase/migrations'), { recursive: true })
  await src.unsafe('create database ' + target)
  created = true
  await writeFile(join(folder, '.env.install'), 'MIGRATION_DATABASE_URL=' + url.href, { mode: 0o600 })
  execFileSync(process.execPath, [resolve('scripts/run-backups.mjs'), '--once'], {
    cwd: folder,
    timeout: 90000,
  })
  const root = join(folder, '.local', 'backups')
  const [snapshot] = await readdir(root)
  const verified = JSON.parse(await readFile(join(root, snapshot, 'verified.json'), 'utf8'))
  assert.ok(verified.tables > 0)
  assert.equal(verified.images, 0)
  url.pathname = '/' + target
  await writeFile(join(folder, '.env.restore'), 'RESTORE_DATABASE_URL=' + url.href, { mode: 0o600 })
  const child = spawn(process.execPath, [resolve('scripts/restore-guide.mjs')], {
    cwd: folder,
    timeout: 30000,
  })
  let result = '',
    phase = 0
  child.stdout.on('data', (chunk) => {
    result += chunk
    if (phase === 0 && result.includes('Snapshot number?')) {
      phase++
      child.stdin.write('1\n')
    }
    if (phase === 1 && result.includes('to cancel.')) {
      phase++
      child.stdin.end('RESTORE ' + target + '\n')
    }
  })
  const [status] = await once(child, 'exit')
  assert.equal(status, 0)
  assert.match(result, /Verified restored counts 4 staff/)
  assert.equal(result.includes(url.password), false)
  // Rehearse the next release only on the recovered copy.
  await writeFile(join(folder, '.env.install'), 'MIGRATION_DATABASE_URL=' + url.href, { mode: 0o600 })
  const run = (script: string, ...args: string[]) =>
    execFileSync(process.execPath, [resolve('scripts/' + script + '.mjs'), ...args], {
      cwd: folder,
      timeout: 30000,
      encoding: 'utf8',
      stdio: 'pipe',
    })
  const change = join(folder, 'supabase/migrations/99999999999999_practice.sql')
  await writeFile(change, 'alter table uc.shop add column practice boolean default false;')
  assert.match(run('upgrade-check', snapshot), /Pending migrations: 1/)
  assert.match(run('migrate'), /Applied migrations 1/)
  assert.match(run('migrate'), /Applied migrations 0/)
  await writeFile(change, "update uc.shop set address='changed';")
  assert.throws(() => run('migrate'), /Changed or missing migration/)
  const restored = postgres(url.href, { max: 1 })
  try {
    const bookings = await src`select id,starts_at,price,state from uc.bookings order by id`
    assert.ok(bookings.length > 0)
    assert.deepEqual(
      await restored`select id,starts_at,price,state from uc.bookings order by id`,
      bookings,
    )
    assert.equal((await restored`select address from uc.shop`)[0].address, 'Custom Street')
    assert.equal((await restored`select min(price) as price from uc.services`)[0].price, 25000)
  } finally {
    await restored.end()
  }
})
