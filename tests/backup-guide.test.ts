import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, writeFile, rm, readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import postgres from 'postgres'
import { provision } from './fixture'

test('scheduled backup and guided recovery into an empty shop', async (t) => {
  const f = await provision(true)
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
})
