// CI-only integration test. Never provision accounts outside the disposable local stack.
import { scratchDatabase } from '../scripts/rehearsal.mjs'
import { restore } from '../scripts/recover.mjs'
import { backup, root } from '../scripts/snapshot.mjs'
import { verifyRestore } from '../scripts/verify-restore.mjs'
import { migrate } from '../scripts/migrations.mjs'
import { rm, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { parseEnv } from 'node:util'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { createClient } from '@supabase/supabase-js'
import { privateStore, saveImages, recoverImages } from '../scripts/private-files.mjs'

const local = parseEnv(
  execFileSync('npx', ['--yes', 'supabase@3.7.0', 'status', '-o', 'env'], { encoding: 'utf8' }),
)
assert.equal(process.env.GITHUB_ACTIONS, 'true')
assert.equal(local.API_URL, 'http://127.0.0.1:54321')
assert.equal(new URL(local.DB_URL).hostname, '127.0.0.1')
const env = {
  APP_MODE: 'production',
  SUPABASE_URL: local.API_URL,
  SUPABASE_ANON_KEY: local.ANON_KEY || local.PUBLISHABLE_KEY,
  SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY || local.SECRET_KEY,
  DATABASE_URL: local.DB_URL,
}
writeFileSync(
  '.env.host',
  Object.entries(env)
    .map((pair) => pair.join('='))
    .join('\n'),
  { mode: 0o600, flag: 'wx' },
)
execFileSync(process.execPath, ['scripts/providers.mjs', '--init-storage', '--probe'], {
  stdio: 'inherit',
})
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
const client = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY)
const email = 'fixture@example.com'
const password = randomBytes(30).toString('hex')
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
assert.ifError(error)
const login = await client.auth.signInWithPassword({ email, password })
assert.ifError(login.error)
assert.equal(login.data.user.id, data.user.id)
const owner = () =>
  execFileSync(process.execPath, ['scripts/owner.mjs', email, 'Owner'], {
    env: { ...process.env, ...env },
    stdio: 'ignore',
  })
owner()
assert.throws(owner)
const name = randomBytes(32).toString('base64url') + '.png'
const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'black' } })
  .png()
  .toBuffer()
const store = await privateStore(env)
assert.ifError((await store.upload(name, image, { contentType: 'image/png' })).error)
assert.ok((await client.storage.from('merchant-private').download(name)).error)
// The fixture identity belongs to this throwaway stack. No real user backup is needed.
const started = performance.now()
const snapshot = await scratchDatabase(async (db) => {
  await db.begin((t) => migrate(t))
  await db`insert into uc.staff(id,name,owner,barber) values(${data.user.id},'Owner',true,false)`
  await db`update uc.shop set address='Recovery rehearsal',qr=${name},reservations=false`
  return backup(db)
})
const dir = mkdtempSync(join(tmpdir(), 'merchant-'))
const files = await saveImages(store, dir, [name])
assert.ifError((await store.remove([name])).error)
await recoverImages(store, dir, files)
await recoverImages(store, dir, files)
assert.ok((await client.storage.from('merchant-private').download(name)).error)
assert.ifError((await store.remove([name])).error)
// Restore only this synthetic identity on the disposable CI stack. The provider backup is separate.
assert.ifError((await client.auth.signOut()).error)
assert.ifError((await admin.auth.admin.deleteUser(data.user.id)).error)
const restored = await admin.auth.admin.createUser({
  id: data.user.id,
  email,
  password,
  email_confirm: true,
})
assert.ifError(restored.error)
const session = await client.auth.signInWithPassword({ email, password })
assert.ifError(session.error)
assert.equal(session.data.user.id, data.user.id)
assert.throws(owner)
const folder = join(root, snapshot)
try {
  await scratchDatabase(async (db) => {
    await restore(db, snapshot, 'postgres')
    const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'))
    await recoverImages(store, folder, manifest.images)
    const check = await verifyRestore(db, snapshot, 'postgres', admin.auth.admin, store)
    assert.equal(check.identities, 1)
    assert.equal(check.images, 1)
    const [shop] =
      await db`select s.address,s.qr,s.reservations from uc.shop s where exists(select from uc.staff where active and owner and id=${session.data.user.id})`
    assert.equal(shop.address, 'Recovery rehearsal')
    assert.equal(shop.reservations, false)
    assert.equal(shop.qr, name)
    assert.ok((await client.storage.from('merchant-private').download(name)).error)
    console.log(
      'Restored shop, verified identity and private image in',
      Math.round(performance.now() - started),
      'ms',
    )
  })
} finally {
  await store.remove([name])
  await rm(folder, { recursive: true, force: true })
  await rm(dir, { recursive: true, force: true })
}
assert.ifError((await admin.auth.admin.deleteUser(session.data.user.id)).error)
console.log('Confirmed login, single owner bootstrap, denied direct access and verified recovery.')
