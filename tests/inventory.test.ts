import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db } = await import('../lib/db')
const { inventory } = await import('../lib/inventory')
const { pos } = await import('../lib/pos')
const [admin] = await db`select id from uc.staff where owner`
const owner = admin.id as string
after(async () => {
  await db.end()
  await fixture.drop()
})
const run = (b: Record<string, unknown> = {}) => inventory(owner, b)
test('owner inventory preserves existing untracked checkout products', async () => {
  await assert.rejects(inventory(null, {}))
  await assert.rejects(inventory(randomUUID(), {}))
  await pos(owner, { command: 'product', name: 'Comb', price: 10000 })
  const item = (await run()).items.find((i) => i.name === 'Comb')!
  assert.equal(item.tracked, false)
  assert.equal(item.quantity, 0)
})
