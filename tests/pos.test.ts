import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
import { addDay, midnight, minute, dayOf } from '../lib/model'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db, transaction, plan } = await import('../lib/db')
const { reserve } = await import('../lib/reservations')
const { dashboard } = await import('../lib/admin')
const { finance, recordFinance } = await import('../lib/finance')
after(async () => {
  await db.end()
  await fixture.drop()
})
const p = await transaction(plan),
  today = dayOf(p.now)
const id = (name: string) => p.team.find((m) => m.name === name)!.id
const owner = { uid: id('Owner') },
  marco = { uid: id('Marco') },
  luis = { uid: id('Luis') },
  anon = { uid: null }
const { pos } = await import('../lib/pos')
const run = (b: Record<string, unknown> = {}) => pos(owner.uid, b)
test('register permissions', async () => {
  await assert.rejects(pos(null, {}))
  await assert.rejects(pos(luis.uid, {}))
  assert.equal((await run()).owner, true)
})
