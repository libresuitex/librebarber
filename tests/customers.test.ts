import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db } = await import('../lib/db')
const { directory } = await import('../lib/customers')
const [admin] = await db`select id from uc.staff where owner`
const owner = admin.id as string,
  client = randomUUID(),
  other = randomUUID()
after(async () => {
  await db.end()
  await fixture.drop()
})
await db`insert into uc.customers(id,name,phone) values(${client},'Casey','09000000001'),(${other},'Lee','09000000001')`
test('owner directory keeps shared phone numbers separate', async () => {
  await assert.rejects(directory(other, {}))
  assert.equal((await directory(owner, { q: '09000000001' })).rows.length, 2)
  assert.equal((await directory(owner, { q: 'CASEY' })).rows[0].id, client)
})
