import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scratchDatabase } from '../scripts/rehearsal.mjs'
import { withDatabase } from '../scripts/hosting.mjs'
import { freshShop } from '../scripts/fresh-shop.mjs'
import { migrations } from '../scripts/migrations.mjs'

test('first install from the owner download gives one working login and protects an existing shop', async () => {
  await scratchDatabase(async (db) => {
    // Minimal hosted interfaces. Never run the installer against a configured shop.
    await db
      .unsafe(
        'create schema auth;create table auth.users(id uuid);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create schema extensions;create extension pgcrypto with schema extensions;create role authenticator;create role anon;create role authenticated;',
      )
      .simple()
    const result = await db.unsafe(freshShop()).simple()
    const keys = result.flatMap((row) => (row[0]?.app_password ? [row[0].app_password] : []))
    assert.equal(keys.length, 1)
    assert.ok(/^[a-f0-9]{64}$/i.test(keys[0]))
    await assert.rejects(db.unsafe(freshShop()).simple(), /Existing installation/)
    await db`rollback`
    assert.equal((await db`select name from librebarber_ops.migrations`).length, migrations().length)
    assert.deepEqual(
      Array.from(await db`select tablename from pg_tables where schemaname='uc' and not rowsecurity`),
      [],
    )
    const [{ port }] = await db`select inet_server_port() as port`
    await withDatabase(
      'postgresql://urban_runtime:' + keys[0] + '@127.0.0.1:' + port + '/postgres',
      async (app) => {
        assert.equal((await app`select reservations from uc.shop`)[0].reservations, false)
        await assert.rejects(app`select * from auth.users`, /permission denied/)
      },
    )
  })
})
