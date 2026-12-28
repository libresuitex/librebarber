import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { provision } from './fixture'
import { addDay, dayOf, midnight, minute, type Catalog } from '../lib/model'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db } = await import('../lib/db')
await fixture.assertIsolated(db)
const { staffSearch } = await import('../lib/staff-search')
const { reserve } = await import('../lib/reservations')
const { shopImage } = await import('../lib/shop-image')
const { portability } = await import('../lib/portability')
const { GET } = await import('../app/shop-image/[id]/route')
test.after(async () => {
  await db.end()
  await fixture.drop()
})
const [{ id: owner }] = await db`select id from uc.staff where owner`
const [{ id: barber }] = await db`select id from uc.staff where name='Luis'`
const [{ id: lead }] = await db`select id from uc.staff where name='Marco'`
const [{ id: customer }] = await db`select id from uc.customers where name='Alex'`
test('staff search follows the active role and does not reveal other barbers’ guests or private fields', async () => {
  for (const uid of [null, customer])
    await assert.rejects(staffSearch({ q: 'Alex' }, uid), /Access denied/)
  await assert.rejects(staffSearch({ q: ' ' }, owner))
  await db`insert into uc.products(name,price) values('Alex Wax',12500)`
  const results = await staffSearch({ q: 'alex' }, owner)
  assert.equal(results.customers.length, 1)
  assert.equal(results.products[0].name, 'Alex Wax')
  assert.equal(results.visits.length, 1)
  assert.deepEqual(await staffSearch({ q: 'alex' }, barber), { visits: [], customers: [], products: [] })
  const record = await staffSearch({ q: 'Rafi' }, barber)
  assert.equal(record.visits.length, 1)
  assert.ok(!('phone' in record.visits[0]))
  const limited = await staffSearch({ q: 'Alex' }, lead)
  assert.equal(limited.visits.length, 1)
  assert.deepEqual(limited.products, [])
  assert.deepEqual(limited.customers, [])
  await db`update uc.staff set active=false where id=${barber}`
  try {
    await assert.rejects(staffSearch({ q: 'Rafi' }, barber), /Access denied/)
  } finally {
    await db`update uc.staff set active=true where id=${barber}`
  }
})
test('owner photos follow visibility, revision and removal rules and stay out of imports', async () => {
  const image =
    'data:image/png;base64,' +
    (
      await sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } })
        .png()
        .toBuffer()
    ).toString('base64')
  const catalog = async () => (await reserve('catalog', {}, { uid: null })) as Catalog
  const request = (id: string) =>
    GET(new Request('http://localhost/shop-image/' + id), { params: Promise.resolve({ id }) })
  for (const [kind, target] of [
    ['portrait', barber],
    ['service', 'regular'],
  ]) {
    const input = { image, kind, target, revision: (await catalog()).shop.revision }
    for (const uid of [customer, barber, lead])
      await assert.rejects(shopImage(input, uid), /Access denied/)
    await assert.rejects(shopImage({ ...input, target: 'unknown' }, owner))
    const { id } = await shopImage(input, owner)
    await assert.rejects(shopImage(input, owner), /changed/)
    const info = await catalog()
    assert.equal(
      (kind === 'portrait' ? info.team : info.services).find((s) => s.id === target)?.photo,
      id,
    )
    assert.equal((await request(id)).headers.get('content-type'), 'image/webp')
    const data = await portability({ operation: 'export' }, owner)
    assert.ok(!JSON.stringify(data).includes(id))
    if (kind === 'service') await db`update uc.services set visible=false where id=${target}`
    else await db`update uc.staff set active=false where id=${target}`
    assert.equal((await request(id)).status, 404)
    if (kind === 'service') await db`update uc.services set visible=true where id=${target}`
    else await db`update uc.staff set active=true where id=${target}`
    await shopImage({ ...input, revision: info.shop.revision, image: null }, owner)
    assert.equal((await request(id)).status, 404)
  }
})
test('stale or concurrent drag proposals cannot replace one another or move the guest', async () => {
  const [v] = await db`select * from uc.bookings where name='Alex'`
  const day = addDay(dayOf(Date.now()), 3)
  const proposal = {
    id: v.id,
    barber,
    expectedStart: v.starts_at,
    expectedBarber: v.barber,
    time: new Date(midnight(day) + 660 * minute).toISOString(),
  }
  await assert.rejects(reserve('propose', proposal, { uid: barber }))
  await assert.rejects(
    reserve('propose', { ...proposal, expectedBarber: barber }, { uid: owner }),
    /changed/,
  )
  await assert.rejects(
    reserve(
      'propose',
      { ...proposal, time: new Date(midnight(day) + 720 * minute).toISOString() },
      { uid: owner },
    ),
    /no longer free/,
  )
  const attempts = await Promise.allSettled(
    [owner, lead].map((uid) => reserve('propose', proposal, { uid })),
  )
  assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
  const [after] = await db`select * from uc.bookings where id=${v.id}`
  assert.equal(after.starts_at, proposal.expectedStart)
  assert.equal(after.barber, v.barber)
  assert.equal(after.proposed_at, proposal.time)
  await reserve('accept', { id: v.id }, { uid: customer })
  const [accepted] = await db`select * from uc.bookings where id=${v.id}`
  assert.equal(accepted.starts_at, proposal.time)
  assert.equal(accepted.barber, barber)
})
