import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { addDay, dayOf, midnight, minute } from '../lib/model'
import { provision } from './fixture'
test('overlapping front desks, an absent barber and a crowded queue preserve single occupancy', async (t) => {
  const fixture = await provision(true)
  Object.assign(process.env, fixture.env)
  const { db } = await import('../lib/db')
  t.after(async () => {
    await db.end()
    await fixture.drop()
  })
  await fixture.assertIsolated(db)
  const { reserve } = await import('../lib/reservations')
  const { interrupt } = await import('../lib/interruptions')
  const [{ owner, barber }] =
    await db`select (select id from uc.staff where owner) owner,(select id from uc.staff where name='Luis') barber`
  const today = dayOf(Date.now()),
    day = addDay(today, 2)
  const walk = (offset: number) =>
    reserve(
      'walk',
      {
        key: randomUUID(),
        name: 'Trial guest',
        barber,
        source: 'walk-in',
        time: new Date(midnight(day) + (780 + offset * 30) * minute).toISOString(),
        service: 'regular',
        price: 12000,
        deposit: 5000,
        duration: 30,
        cleanup: 0,
      },
      { uid: owner },
    )
  const contenders = await Promise.allSettled(Array.from({ length: 12 }, () => walk(0)))
  assert.equal(contenders.filter((r) => r.status === 'fulfilled').length, 1)
  for (const r of contenders) if (r.status === 'rejected') assert.equal(r.reason.status, 409)
  await Promise.all(Array.from({ length: 5 }, (_, i) => walk(i + 1)))
  await interrupt(owner, { day, staff: barber, pause: true })
  await assert.rejects(walk(6), { status: 409 })
  const visits = await db`select id from uc.bookings where barber=${barber} and state='confirmed'`
  assert.equal(visits.length, 6)
  const replacement = (await interrupt(owner, {
    day,
    staff: barber,
    visit: visits[0].id,
    pause: true,
  })) as { barber: string }
  assert.ok(replacement.barber && replacement.barber !== barber)
  // Advance the six confirmed appointments to the fixture's current day.
  await db`update uc.bookings set starts_at=starts_at-interval '2 days',ends_at=ends_at-interval '2 days',blocked_until=blocked_until-interval '2 days' where barber=${barber}`
  const attend = (id: string, status: string) => reserve('attendance', { id, status }, { uid: owner })
  await Promise.all(visits.map((v) => attend(v.id, 'checked-in')))
  const starts = await Promise.allSettled(visits.map((v) => attend(v.id, 'in-service')))
  assert.equal(starts.filter((r) => r.status === 'fulfilled').length, 1)
  for (const r of starts) if (r.status === 'rejected') assert.equal(r.reason.status, 409)
  assert.equal((await db`select id from uc.bookings where attendance='checked-in'`).length, 5)
})
