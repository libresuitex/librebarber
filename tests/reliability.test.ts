import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
import { addDay, dayOf, midnight, minute } from '../lib/model'
import { bookingProof } from '../lib/booking-proof'
const f = await provision(true)
Object.assign(process.env, f.env)
const { db, digest } = await import('../lib/db')
await f.assertIsolated(db)
const { incident } = await import('../lib/incidents')
const { operations } = await import('../lib/operations')
const { privacy } = await import('../lib/privacy')
const { cleanup } = await import('../lib/cleanup')
const { onlinePause } = await import('../lib/online-pause')
const { reserve } = await import('../lib/reservations')
test.after(async () => {
  await db.end()
  await f.drop()
})
const [{ id: owner }] = await db`select id from uc.staff where owner`
const [{ id: customer }] = await db`select id from uc.customers`
const [{ id: barber }] = await db`select id from uc.staff where name='Luis'`
test('privacy requests are scoped, deduplicated and reviewed only once', async () => {
  await assert.rejects(privacy(null, {}))
  await assert.rejects(privacy(barber, { owner: true }))
  const [r] = await privacy(customer, { kind: 'delete' })
  assert.equal((await privacy(customer, { kind: 'delete' })).length, 1)
  assert.equal((await privacy(barber, {})).length, 0)
  assert.equal((await privacy(owner, { owner: true }))[0].requester, customer)
  assert.equal((await privacy(owner, { owner: true, complete: r.id })).length, 0)
  await assert.rejects(privacy(owner, { owner: true, complete: r.id }))
  assert.ok((await privacy(customer, {}))[0].reviewed)
})
test('incident counters hide input and safe cleanup keeps live sessions', async () => {
  await incident('private-address@example.test')
  await incident('unknown')
  const d = await operations(owner)
  assert.equal(d.incidents[0].hits, 2)
  assert.doesNotMatch(JSON.stringify(d), /private-address/)
  await db`insert into uc.sessions(digest,user_id,expires) values('active',${owner},now()+interval '1 hour'),('expired',${owner},now()-interval '1 hour')`
  await assert.rejects(cleanup(barber, { confirm: true }))
  assert.equal((await cleanup(owner, {})).sessions, 1)
  assert.equal((await cleanup(owner, { confirm: true })).sessions, 1)
  assert.equal((await db`select digest from uc.sessions`)[0].digest, 'active')
})
test('online pause protects normal switches and walk-ins, recovery never inserts a visit', async () => {
  const day = addDay(dayOf(Date.now()), 3)
  const input = {
    key: randomUUID(),
    name: 'Sample',
    phone: '09123456789',
    service: 'regular',
    mode: 'request',
    price: 12000,
    deposit: 5000,
    duration: 30,
    cleanup: 0,
    barber,
    time: new Date(midnight(day) + 600 * minute).toISOString(),
  }
  const guest = { uid: null }
  await assert.rejects(onlinePause(barber, { pause: true }))
  await onlinePause(owner, { pause: true })
  assert.equal(
    ((await reserve('catalog', {}, guest)) as { shop: { reservations: boolean } }).shop.reservations,
    false,
  )
  await assert.rejects(reserve('book', input, guest), /paused/)
  await reserve('walk', { ...input, key: randomUUID(), source: 'walk-in' }, { uid: owner })
  await onlinePause(owner, { pause: false })
  input.time = new Date(midnight(day) + 840 * minute).toISOString()
  const saved = (await reserve('book', input, guest)) as { token: string }
  const check = { key: input.key, proof: digest(bookingProof(input.key, null, input.mode, input, '')) }
  assert.deepEqual(await reserve('check-booking', check, guest), { found: true, token: saved.token })
  assert.deepEqual(await reserve('check-booking', check, { uid: customer }), { found: false })
  assert.deepEqual(await reserve('check-booking', { ...check, proof: '0'.repeat(64) }, guest), {
    found: false,
  })
  assert.equal((await db`select id from uc.bookings`).length, 2)
})
