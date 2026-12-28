import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
import { addDay, midnight, minute, dayOf } from '../lib/model'
const fixture = await provision()
Object.assign(process.env, fixture.env)
const { db, transaction, plan } = await import('../lib/db')
await fixture.assertIsolated(db)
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
const at = (d: number, m = 600) => new Date(midnight(addDay(today, d)) + m * minute).toISOString()
let seq = 0
const body = (time: string, barber: string = '', service = 'regular', mode = 'hold') => ({
  time,
  barber,
  service,
  mode,
  price: service === 'regular' ? 12000 : 10000,
  deposit: 5000,
  duration: 30,
  cleanup: 0,
  key: randomUUID(),
  name: 'Fixture ' + seq,
  phone: '090' + String(++seq).padStart(8, '0'),
})
async function book(
  b: ReturnType<typeof body> & { reminderEmail?: string },
  who: { uid: string | null } = anon,
) {
  return (await reserve('book', b, who)) as { id: string; token: string }
}
const guest = (v: { token: string }) => ({ uid: null, guest: v.token })
async function paid(v: { id: string; token: string }, ref: string) {
  await reserve('claim', { id: v.id, reference: ref }, guest(v))
  const details = await reserve('reference', { id: v.id }, owner)
  return { id: v.id, ...details, matched: true }
}
test('owner-only finance', async () => {
  for (const uid of [null, randomUUID(), marco.uid, luis.uid]) await assert.rejects(finance(uid))
  assert.equal((await finance(owner.uid)).currency, 'PHP')
  await assert.rejects(finance(owner.uid, { day: '9999-12-31', period: 'month' }))
  await assert.rejects(finance(owner.uid, { day: '2025-02-29' }))
  await assert.rejects(finance(owner.uid, { period: 'year' }))
})
test('opening through close', async () => {
  const confirmed = await book(body(at(2), marco.uid))
  const data = await paid(confirmed, 'sim 009981')
  await reserve('verify', data, owner)
  await assert.rejects(book(body(at(2), marco.uid)))
  const walk = (await reserve('walk', { ...body(at(2, 690), luis.uid), source: 'walk-in' }, owner)) as {
    id: string
  }
  const missing = await book(body(at(2, 840), marco.uid, 'regular', 'request'))
  const cancel = await book(body(at(2, 990), luis.uid, 'regular', 'request'))
  for (const v of [missing, cancel]) await reserve('approve', { id: v.id }, owner)
  await reserve('cancel', { id: cancel.id }, guest(cancel))
  await db`update uc.bookings set starts_at=starts_at-interval '3 days',ends_at=ends_at-interval '3 days',blocked_until=blocked_until-interval '3 days' where id in ${db([confirmed.id, walk.id, missing.id, cancel.id])}`
  for (const visit of [confirmed, walk])
    for (const status of ['checked-in', 'in-service', 'completed'])
      await reserve('attendance', { id: visit.id, status }, owner)
  await reserve('no-show', { id: missing.id, reason: 'Did not arrive' }, owner)
  const close = await dashboard('admin', { day: addDay(today, -1) }, owner.uid)
  assert.equal(close.visits.length, 4)
  await assert.rejects(dashboard('admin', { day: today }, luis.uid))
  const [totals] =
    await db`select sum(price) filter(where attendance='completed') revenue,sum(amount) deposits,count(*) filter(where state='cancelled') cancelled,count(*) filter(where state='no-show') missed from uc.bookings b left join uc.payments p on p.booking=b.id where b.id in ${db([confirmed.id, walk.id, missing.id, cancel.id])}`
  assert.equal(+totals.cancelled, 1)
  assert.equal(+totals.missed, 1)
  assert.equal(+totals.revenue, 24000)
  const day = addDay(today, -1)
  const report = await finance(owner.uid, { day })
  assert.equal(report.count, 2)
  assert.equal(report.sales, 24000)
  assert.equal(report.deposits, 5000)
  const week = await finance(owner.uid, { day, period: 'week' })
  assert.equal(week.days.length, 7)
  assert.equal(week.sales, 24000)
  const leap = await finance(owner.uid, { day: '2024-02-29', period: 'month' })
  assert.equal(leap.days.length, 29)
  assert.equal(leap.end, '2024-02-29')
  assert.equal(report.barbers.length, 2)
  assert.equal(report.barbers.find((v) => v.id === marco.uid)?.sales, 12000)
  assert.equal(report.retention.guests, 2)
  assert.equal(report.retention.linked, 0)
  assert.equal(report.hours.length, 2)
  assert.ok(report.hours.some((h) => h.id === '10'))
  assert.equal(report.services[0].count, 2)
  assert.equal(report.services[0].sales, 24000)
  assert.deepEqual(
    report.losses.map((v) => v.count),
    [1, 1],
  )
  assert.equal(report.losses[1].value, 12000)
  const record = (value: object, revision: string | null = null, uid = owner.uid) =>
    recordFinance(uid, { day, currency: 'PHP', value, revision })
  const rate = { kind: 'rate', barber: marco.uid, amount: 3250 }
  await assert.rejects(record(rate, null, luis.uid))
  await assert.rejects(record({ ...rate, amount: 10001 }))
  await record(rate)
  await assert.rejects(record(rate))
  const updated = async () => finance(owner.uid, { day })
  assert.equal((await updated()).commissions.find((row) => row.id === marco.uid)?.due, 3900)

  const supplies = { kind: 'expense', category: 'Supplies', amount: 2500 }
  await assert.rejects(record({ ...supplies, amount: -1 }))
  await record(supplies)
  const expense = (await updated()).expenses[0]
  await record({ ...supplies, amount: 3200 }, expense.revision)
  assert.equal((await finance(owner.uid, { day, period: 'week' })).spend, 3200)

  const tender = { kind: 'tender', booking: confirmed.id, method: 'Cash', amount: 7000 }
  await assert.rejects(record({ ...tender, booking: missing.id }))
  await assert.rejects(record({ ...tender, amount: 12000 }))
  await record(tender)
  await record({ kind: 'cash', amount: 6900 })
  const counted = await updated()
  assert.equal(counted.drawer.expected, 7000)
  assert.equal(counted.drawer.difference, -100)
  assert.equal(counted.unrecorded, 12000)

  await record({ ...tender, booking: walk.id, amount: 12000, method: 'GCash' })
  await record({ kind: 'gcash', amount: 12000 })
  const settled = await updated()
  assert.equal(settled.unrecorded, 0)
  assert.equal(settled.gcash.expected, 12000)
  assert.equal(settled.gcash.difference, 0)
  assert.equal((await finance(owner.uid, { day: today })).gcash.verified, 5000)

  await record({ kind: 'target', amount: 30000 })
  const month = await finance(owner.uid, { day, period: 'month' })
  assert.equal(month.target.total, 30000)
  assert.equal(month.target.count, 1)
  await record({ kind: 'target', amount: 0 }, (await updated()).target.revision)
  assert.equal((await updated()).target.total, 0)

  const { reportRows } = await import('../lib/finance-export')
  const rows = reportRows(settled)
  assert.deepEqual(rows[0], ['Sales', 'Completed services', 240, 'PHP'])
  assert.ok(!JSON.stringify(rows).includes(confirmed.id))

  const concurrent = await Promise.allSettled([
    record({ kind: 'expense', category: 'Rent', amount: 100 }),
    record({ kind: 'expense', category: 'Rent', amount: 500 }),
  ])
  assert.equal(concurrent.filter((x) => x.status === 'fulfilled').length, 1)
  assert.ok([3300, 3700].includes((await updated()).spend))
  await assert.rejects(
    recordFinance(owner.uid, { day, currency: 'USD', value: supplies, revision: null }),
  )

  assert.equal(+totals.deposits, 5000)
})
