import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db } = await import('../lib/db')
await fixture.assertIsolated(db)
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
const { details } = await import('../lib/customers')
const { pos } = await import('../lib/pos')
const drawer = (await pos(owner, { command: 'open', amount: 0 })).drawer
async function cut(customer = client, days = 1) {
  const [b] =
    await db`insert into uc.bookings(request_key,customer,name,phone,source,service,title,price,deposit,duration,cleanup,kind,barber,chair,starts_at,ends_at,blocked_until,state,attendance)
select ${randomUUID()},${customer},'Fixture','09000000001','website','regular','Cut',12000,5000,30,0,'adult',s.id,(select min(id) from uc.chairs),d,d+interval '30 minutes',d+interval '30 minutes','confirmed','completed'
from uc.staff s cross join (select now()-${days}*interval '1 day' d) times where s.name='Marco' returning id,starts_at,barber`
  return b
}
const { dayOf } = await import('../lib/model')
const pay = (b: Awaited<ReturnType<typeof cut>>, options = {}) =>
  pos(owner, {
    command: 'pay',
    drawer,
    day: dayOf(b.starts_at),
    input: { id: randomUUID(), booking: b.id, currency: 'PHP', due: 12000, ...options },
  })
const first = await cut()
test('owner directory keeps shared phone numbers separate', async () => {
  await assert.rejects(directory(other, {}))
  assert.equal((await directory(owner, { q: '09000000001' })).rows.length, 2)
  assert.equal((await directory(owner, { q: 'CASEY' })).rows[0].id, client)
})

test('account history and contact changes stay scoped', async () => {
  await assert.rejects(details(other, { client }))
  await pay(first)
  assert.equal((await details(client, {})).spent, 12000)
  assert.equal((await details(other, {})).spent, 0)
  await details(owner, {
    command: 'contact',
    client,
    name: 'Casey',
    phone: '09000000001',
    preference: 'Phone',
  })
})

const passport = {
  command: 'passport',
  booking: first.id,
  style: 'Low taper',
  guard: '1',
  length: '2 in',
  instructions: 'Matte',
  shared: false,
}
test('haircut passport is private by default', async () => {
  await assert.rejects(details(other, passport))
  await details(client, passport)
  assert.equal((await details(owner, { client })).cuts.length, 0)
  await details(client, { ...passport, revision: 0, shared: true })
  assert.equal((await details(owner, { client })).cuts[0].style, 'Low taper')
  await assert.rejects(details(client, passport))
})

test('photo consent, sharing revocation and deletion', async () => {
  const { cutPhoto } = await import('../lib/customers')
  const { default: sharp } = await import('sharp')
  const bytes = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'red' } })
    .jpeg()
    .toBuffer()
  const b = {
    command: 'photo',
    booking: first.id,
    photo: 'data:image/jpeg;base64,' + bytes.toString('base64'),
    revision: 1,
  }
  await assert.rejects(details(client, b))
  await details(client, { ...b, consent: true })
  assert.ok((await cutPhoto(owner, { client, booking: first.id })).photo.startsWith('data:image/webp;'))
  await assert.rejects(cutPhoto(other, { booking: first.id }))
  await details(client, { ...passport, revision: 2 })
  await assert.rejects(cutPhoto(owner, { client, booking: first.id }))
  await details(client, { ...b, revision: 3, photo: null })
  await assert.rejects(cutPhoto(client, { booking: first.id }))
})

test('private service notes stay with the assigned barber and owner', async () => {
  await details(owner, { client, command: 'note', body: 'Keep crown longer' })
  assert.equal((await details(client, {})).note, undefined)
  await assert.rejects(details(other, { client }))
  await db`update uc.bookings set attendance='in-service' where id=${first.id}`
  try {
    assert.equal((await details(first.barber, { visit: first.id })).note?.body, 'Keep crown longer')
    await assert.rejects(details(other, { visit: first.id }))
  } finally {
    await db`update uc.bookings set attendance='completed' where id=${first.id}`
  }
  await assert.rejects(details(first.barber, { visit: first.id }))
})

test('one private rating per completed linked visit', async () => {
  const b = { command: 'feedback', booking: first.id, stars: 5, body: 'Perfect' }
  await assert.rejects(details(other, b))
  await details(client, b)
  await assert.rejects(details(client, b))
  assert.equal((await details(owner, { client })).feedback[0].stars, 5)
})

async function rules(fields: object) {
  const { configureClub } = await import('../lib/customers')
  const d = await directory(owner, {})
  await configureClub(owner, { revision: d.revision, rules: { ...d.rules, enabled: true, ...fields } })
}
const correct = (id: string, kind = 'refund') =>
  pos(owner, { drawer, command: 'correct', kind, id, reason: 'Test', confirm: true })
test('reward points earn on paid visits and redeem at checkout', async () => {
  await rules({ threshold: 10 })
  await details(client, { command: 'join', joined: true })
  const b = await cut(client, 3)
  await pay(b)
  assert.equal((await details(client, {})).wallet?.points, 10)
  const next = await cut(client, 4)
  const result = await pay(next, { perk: 'points', due: 7000 })
  assert.equal(result.sale?.receipt.discount, 5000)
  assert.equal((await details(client, {})).wallet?.points, 0)
  await correct(result.sale!.id)
  assert.equal((await details(client, {})).wallet?.points, 10)
})

test('stamp covers service once', async () => {
  await rules({ stampsNeeded: 1 })
  await pay(await cut(client, 5))
  await pay(await cut(client, 6), { perk: 'stamp', due: 0 })
  assert.equal((await details(client, {})).wallet?.stamps, 0)
})

test('tiers follow uncorrected member checkouts', async () => {
  const tiers = ['Starter', 'Bronze', 'Silver', 'Gold'].map((name, min) => ({ name, min }))
  await rules({ tiersEnabled: true, tiers })
  assert.equal((await details(client, {})).tier, 'Gold')
  await assert.rejects(rules({ tiers: tiers.reverse() }))
})

test('birthday is private and only redeemable once per shop year', async () => {
  await rules({ birthdayValue: 20 })
  await assert.rejects(details(client, { command: 'birthday', date: '02-30' }))
  await details(client, { command: 'birthday', date: dayOf(Date.now()).slice(5, 7) + '-01' })
  assert.equal((await details(owner, { client })).birthday, undefined)
  const offer = { perk: 'birthday', due: 10000 }
  await pay(await cut(client, 7), offer)
  await assert.rejects(pay(await cut(client, 8), offer))
  await details(client, { command: 'birthday', date: '' })
})

test('referral awards once and reverses with the source sale', async () => {
  await rules({ referral: 30 })
  const w = await details(client, {})
  const b = { command: 'refer', code: w.invite!.code }
  await assert.rejects(details(client, b))
  await details(other, { command: 'join', joined: true })
  await details(other, b)
  await assert.rejects(details(other, b))
  const sale = await pay(await cut(other, 10))
  await pay(await cut(other, 11))
  assert.equal((await details(client, {})).wallet!.points, w.wallet!.points + 30)
  await correct(sale.sale!.id)
  assert.equal((await details(client, {})).wallet!.points, w.wallet!.points)
})

test('personal reminder follows visit frequency and opt out', async () => {
  assert.equal((await details(other, {})).reminder, null)
  const d = await details(other, { command: 'remind', on: true })
  assert.ok(d.reminder?.due)
  assert.equal((await details(owner, { client: other })).reminder, null)
  assert.equal((await details(other, { command: 'remind', on: false })).reminder, null)
})

test('inactive list excludes recent and upcoming visits', async () => {
  const id = randomUUID()
  await db`insert into uc.customers(id,name,phone) values(${id},'Inactive','09000000002')`
  await cut(id, 100)
  await cut(id, 140)
  const inactive = async () => (await directory(owner, { inactive: true })).rows.map((x) => x.id)
  assert.deepEqual(await inactive(), [id])
  const future = await cut(id, -10)
  await db`update uc.bookings set attendance='scheduled' where id=${future.id}`
  assert.deepEqual(await inactive(), [])
})

test('owner insights include all linked customers regardless of filter', async () => {
  const { stats } = await directory(owner, { q: 'not found' })
  assert.equal(stats.members, 2)
  assert.equal(stats.redemptions, 2)
  assert.equal(stats.rating, '5.0')
  assert.equal(stats.paid, (await details(client, {})).spent + (await details(other, {})).spent)
  assert.ok(stats.repeat >= 3)
})

test('concurrent rewards cannot spend the same points twice, and void restores credit', async () => {
  const balance = (await details(other, {})).wallet!.points
  assert.ok(balance > 0)
  await rules({ threshold: balance })
  const a = await cut(other, 14),
    b = await cut(other, 15)
  const redeem = { perk: 'points', due: 7000 }
  const attempts = await Promise.allSettled([pay(a, redeem), pay(b, redeem)])
  const success = attempts.filter((x) => x.status === 'fulfilled')
  assert.equal(success.length, 1)
  assert.equal((await details(other, {})).wallet!.points, 0)
  await correct(success[0].value.sale!.id, 'void')
  assert.equal((await details(other, {})).wallet!.points, balance)
})
test('reject unauthorized edits, discount stacking and invalid consent', async () => {
  const { configureClub } = await import('../lib/customers')
  await assert.rejects(
    configureClub(other, { revision: (await directory(owner, {})).revision, rules: {} }),
  )
  await assert.rejects(details(null, {}))
  await assert.rejects(details(owner, { client, command: 'join', joined: false }))
  await assert.rejects(details(other, { command: 'note', body: 'private' }))
  await assert.rejects(pay(await cut(other, 16), { perk: 'points', discount: 5000, due: 7000 }))
  await details(owner, {
    client,
    command: 'contact',
    name: 'Casey',
    phone: '+14155550123',
    preference: 'Phone',
  })
  assert.equal((await directory(owner, { q: '14155550123' })).rows[0].id, client)
})

test('runtime cannot rewrite reward history and every customer table uses RLS', async () => {
  await db.begin(async (t) => {
    await t`set local role urban_runtime`
    const [tables] =
      await t`select count(*)::int as protected from pg_class where relnamespace='uc'::regnamespace and relname in ('club_settings','members','reward_events','passports','client_notes','visit_feedback') and relrowsecurity`
    assert.equal(tables.protected, 6)
    assert.ok((await t`select sale from uc.reward_events limit 1`).length)
  })
  await assert.rejects(
    db.begin(async (t) => {
      await t`set local role urban_runtime`
      await t`update uc.reward_events set points=1000 where false`
    }),
    { code: '42501' },
  )
  await assert.rejects(
    db.begin(async (t) => {
      await t`set local role urban_runtime`
      await t`delete from uc.reward_events where false`
    }),
    { code: '42501' },
  )
})
