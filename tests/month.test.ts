import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { addDay, dayOf, midnight, minute } from '../lib/model'
import { provision } from './fixture'
import { stockDays } from '../lib/supply-forecast'
import { coverageAdvice } from '../lib/coverage'
import { configurationIssues } from '../lib/configuration'

test('estimates require history and diagnostics never echo private values', () => {
  assert.equal(stockDays(20, 40), 14)
  assert.equal(stockDays(5, 0), null)
  assert.equal(stockDays(0, 0), 0)
  const staff = [{ capacity: 90, reserved: 80 }]
  assert.equal(coverageAdvice(staff, [100, 150]).expected, null)
  assert.equal(coverageAdvice(staff, [100, 110, 120]).gap, 20)

  const errors = configurationIssues({
    APP_DATABASE_PASSWORD: 'private',
    SUPABASE_ANON_KEY: 'sb_secret_private',
    ALLOW_LIVE_GCASH: 'yes',
  })
  assert.equal(errors.length, 4)
  assert.doesNotMatch(errors.join(' '), /private/)
})
test('90 trading days: peak races, cancellations, payment disputes, dropped replies and reconciled drawers', async (t) => {
  const fixture = await provision(true)
  Object.assign(process.env, fixture.env)
  const { db } = await import('../lib/db')
  t.after(async () => {
    await db.end()
    await fixture.drop()
  })
  // A static import of a report can initialize the pool before provision().
  // Verify the live connection before any write, including opening a drawer.
  await fixture.assertIsolated(db)
  const { previousStart } = await import('../lib/compare')
  assert.equal(previousStart('2024-03-01', 'month'), '2024-02-01')
  assert.equal(previousStart('2026-01-01', 'month'), '2025-12-01')
  const { reserve } = await import('../lib/reservations')
  const { pos } = await import('../lib/pos')
  const { finance } = await import('../lib/finance')
  const [{ id: owner }] = await db`select id from uc.staff where owner`
  const [{ id: barber }] = await db`select id from uc.staff where name='Marco'`
  const today = dayOf(Date.now())
  const person = { uid: owner }
  let total = 0,
    visits = 0,
    previous = 0
  // The shop clock is real. Exercise each shift through the app, then date its
  // records in chronological order on this disposable database only.
  for (let i = 0; i < 90; i++) {
    const day = addDay(today, i - 90)
    const { drawer } = await pos(owner, { command: 'open', amount: 5000 })
    const ids: string[] = []
    const payload = (minutes: number, n: number) => ({
      barber,
      service: 'regular',
      price: 12000,
      deposit: 5000,
      duration: 30,
      cleanup: 0,
      name: 'Guest',
      key: randomUUID(),
      phone: '09' + String(100000000 + i * 100 + n),
      time: new Date(midnight(addDay(today, 2)) + minutes * minute).toISOString(),
    })
    const race = await Promise.allSettled(
      Array.from({ length: 6 }, (_, n) =>
        reserve('book', { ...payload(600, n), mode: 'hold' }, { uid: null }),
      ),
    )
    assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1)
    for (const r of race) if (r.status === 'rejected') assert.equal(r.reason.status, 409)
    const visit = race.find((x) => x.status === 'fulfilled')!.value as { id: string; token: string }
    ids.push(visit.id)
    if (i % 5 === 0) {
      await reserve(
        'claim',
        { id: visit.id, reference: 'TEST' + (100000 + i) },
        { uid: null, guest: visit.token },
      )
      await reserve('release', { id: visit.id, reason: 'Disputed transfer' }, person)
      await reserve('resolve', { id: visit.id, reason: 'Reviewed test transfer' }, person)
    } else await reserve('cancel', { id: visit.id }, person)
    const count = i % 6 === 0 ? 4 : 2
    let revenue = 0
    for (let j = 0; j < count; j++) {
      const { id } = (await reserve(
        'walk',
        { ...payload(600 + j * 30, 10 + j), source: 'walk-in' },
        person,
      )) as { id: string }
      ids.push(id)
      await db`update uc.bookings set starts_at=starts_at-interval '2 days',ends_at=ends_at-interval '2 days',blocked_until=blocked_until-interval '2 days' where id=${id}`
      for (const status of ['checked-in', 'in-service', 'completed'])
        await reserve('attendance', { id, status }, person)
      const discount = i % 3 === 0 && j === 0 ? 3000 : 0
      const input = { booking: id, id: randomUUID(), due: 12000 - discount, currency: 'PHP', discount }
      const pay = () => pos(owner, { command: 'pay', day: today, drawer, input })
      if (j === 0) {
        await assert.rejects(
          pay().then(() => {
            throw Error('Dropped reply')
          }),
          /Dropped reply/,
        )
        assert.equal((await pos(owner, { command: 'lookup', id: input.id })).sale?.id, input.id)
      }
      const receipt = await pay()
      assert.equal(receipt.sale?.receipt.cash, input.due)
      revenue += input.due
    }
    const closed = await pos(owner, { command: 'close', drawer, amount: 5000 + revenue })
    assert.equal(Number(closed.shifts.find((x) => x.id === drawer)?.expected), 5000 + revenue)
    const at = (minutes: number) => new Date(midnight(day) + minutes * minute).toISOString()
    await db.begin(async (tx) => {
      // Keep the cancelled or disputed hold at 10:00 and use the same sequence
      // of half-hour cuts that the desk actually sold. Retain all conflict checks.
      for (const [index, id] of ids.entries()) {
        const start = 600 + Math.max(0, index - 1) * 30
        const [updated] =
          await tx`update uc.bookings set starts_at=${at(start)}, ends_at=${at(start + 30)}, blocked_until=${at(start + 30)}
          where id=${id} and duration=30 and cleanup=0 returning state`
        assert.equal(updated.state, index === 0 ? (i % 5 === 0 ? 'declined' : 'cancelled') : 'confirmed')
      }
      await tx`update uc.sales set created=${at(720)} where drawer=${drawer!}`
      await tx`update uc.register_shifts set opened=${at(540)},closed=${at(1020)} where id=${drawer!}`
    })
    const report = await finance(owner, { day })
    assert.equal(report.count, count)
    assert.equal(report.net, revenue)
    assert.equal(report.previous.net, previous)
    assert.equal(report.register.largeDiscounts, i % 3 === 0 ? 1 : 0)
    assert.equal(report.unrecorded, 0)
    assert.equal(report.outstanding, 0)
    total += revenue
    visits += count
    previous = revenue
  }
  const { dashboard } = await import('../lib/admin')
  const summary = (await dashboard('calendar', { day: today }, owner)).briefing!
  assert.equal(summary.week.current.cuts, 16)
  assert.equal(summary.week.previous.cuts, 16)
  assert.equal(summary.week.current.value, 192000)
  assert.equal(summary.insights.sales?.week, 186000)
  assert.equal(summary.week.minutes.flat().length, 28)
  assert.equal(visits, 210)
  assert.equal(total, 2430000)
  assert.equal((await db`select id from uc.sales`).length, 210)
  assert.equal((await db`select from uc.cases where resolution is not null`).length, 18)
  assert.equal((await db`select from uc.bookings where state='cancelled'`).length, 72)
  t.diagnostic(
    '90 balanced shifts · 210 sales · 72 cancellations · 18 resolved disputes · PHP 24,300 net',
  )
})
