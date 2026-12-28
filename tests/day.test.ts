import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { provision } from './fixture'
import { dayOf, midnight, minute, addDay } from '../lib/model'

test('one business day from opening through an interrupted payment, refund and handover', async (t) => {
  const fixture = await provision(true)
  Object.assign(process.env, fixture.env)
  const { db, transaction, plan } = await import('../lib/db')
  t.after(async () => {
    await db.end()
    await fixture.drop()
  })
  await fixture.assertIsolated(db)
  const { dashboard } = await import('../lib/admin')
  const { reserve } = await import('../lib/reservations')
  const { handover } = await import('../lib/day')
  const { pos } = await import('../lib/pos')
  const { finance, recordFinance } = await import('../lib/finance')
  const p = await transaction(plan),
    day = dayOf(p.now)
  const staff = (name: string) => p.team.find((s) => s.name === name)!.id
  const owner = staff('Owner'),
    lead = staff('Marco'),
    barber = staff('Luis')
  const calendar = (uid = owner) => dashboard('calendar', { day }, uid)
  const start = await calendar()
  assert.equal(start.briefing?.booked, 0)
  assert.equal(start.closing?.drawers, 0)
  const { drawer } = await pos(owner, { command: 'open', amount: 5000 })
  assert.equal((await calendar()).closing?.drawers, 1)
  const options = { walk: true, day: addDay(day, 2), service: 'regular', barber: '' }
  const walk = (await reserve('slots', options, { uid: barber })) as {
    suggestion: { barber: string; chair: string; time: string }
    times: string[]
  }
  assert.equal(walk.suggestion.barber, 'Luis')
  assert.ok(walk.suggestion.chair)
  assert.equal(walk.suggestion.time, walk.times[0])
  await assert.rejects(reserve('slots', options, { uid: null }))
  const time = new Date(midnight(addDay(day, 2)) + 600 * minute).toISOString()
  // Reserve a future slot through normal booking rules, then advance the fixture to its service day.
  const book = (phone: string) =>
    reserve(
      'book',
      {
        time,
        service: 'regular',
        barber: lead,
        mode: 'hold',
        price: 12000,
        deposit: 5000,
        duration: 30,
        cleanup: 0,
        key: randomUUID(),
        name: 'Practice',
        phone,
      },
      { uid: null },
    )
  const race = await Promise.allSettled([book('09012345678'), book('09012345679')])
  assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1)
  const { id, token } = race.find((x) => x.status === 'fulfilled')!.value as {
    id: string
    token: string
  }
  await reserve('claim', { id, reference: 'demo 000167' }, { uid: null, guest: token })
  assert.equal((await calendar(lead)).notices?.reviews, 1)
  const details = await reserve('reference', { id }, { uid: owner })
  await reserve('verify', { id, ...details, matched: true }, { uid: owner })
  await db`update uc.bookings set starts_at=starts_at-interval '2 days',ends_at=ends_at-interval '2 days',blocked_until=blocked_until-interval '2 days' where id=${id}`
  assert.equal((await calendar()).briefing?.value, 12000)
  await reserve('attendance', { id, status: 'checked-in' }, { uid: lead })
  const mine = (await reserve('mine', {}, { uid: null, guest: token })) as {
    visits: { estimatedStart?: number }[]
  }
  assert.ok(mine.visits[0].estimatedStart)
  const other = (await reserve('mine', {}, { uid: null, guest: 'unrelated' })) as { visits: unknown[] }
  assert.equal(other.visits.length, 0)
  for (const status of ['in-service', 'completed'])
    await reserve('attendance', { id, status }, { uid: lead })
  assert.equal((await calendar()).closing?.checkout, 1)
  // A manual tender closes the same bill. Reverting it should put the visit back in both queues.
  const tender = (method: string, revision: string | null) =>
    recordFinance(owner, {
      day,
      currency: 'PHP',
      revision,
      value: { kind: 'tender', booking: id, method, amount: 7000 },
    })
  await tender('Cash', null)
  assert.equal((await calendar()).closing?.checkout, 0)
  assert.equal((await pos(owner, { day })).visits.length, 0)
  const revision = (await finance(owner, { day })).balances[0].revision!
  await tender('Unrecorded', revision)
  assert.equal((await calendar()).closing?.checkout, 1)
  assert.deepEqual((await calendar()).closing?.unpaid, [id])
  assert.equal((await pos(owner, { day })).visits[0].id, id)
  const input = { id: randomUUID(), booking: id, currency: 'PHP', due: 7000 }
  const pay = (changes = {}) =>
    pos(owner, { command: 'pay', day, drawer, input: { ...input, ...changes } })
  await assert.rejects(pay({ due: 12000 }))
  await assert.rejects(pay({ gcash: 7000 }))
  const lookup = { command: 'lookup', id: input.id }
  assert.equal((await pos(owner, lookup)).sale, undefined)
  const receipts = await Promise.all([pay(), pay()])
  assert.equal(receipts[0].sale?.receipt.credit, 5000)
  assert.deepEqual(receipts[1].sale, receipts[0].sale)
  assert.equal((await pos(owner, lookup)).sale?.receipt.cash, 7000)
  assert.equal((await pos(lead, lookup)).sale, undefined)
  await assert.rejects(pos(barber, lookup))
  assert.equal((await calendar()).closing?.checkout, 0)
  assert.deepEqual((await calendar()).closing?.unpaid, [])
  const refund = {
    command: 'correct',
    drawer,
    id: input.id,
    kind: 'refund',
    reason: 'Training refund',
    confirm: true,
  }
  await pos(owner, refund)
  await assert.rejects(pos(owner, refund))
  assert.equal((await pos(owner, lookup)).sale?.correction, 'refund')
  await assert.rejects(pay())
  await recordFinance(owner, {
    day,
    currency: 'PHP',
    revision: null,
    value: { kind: 'expense', amount: 2500, category: 'Supplies' },
  })
  const report = await finance(owner, { day })
  assert.equal(report.register.refunds, 7000)
  assert.equal(report.spend, 2500)
  assert.equal(report.count, 1)
  assert.equal(report.commissions[0].missing, 1)
  assert.equal(report.movements?.events, 0)
  await assert.rejects(finance(lead, { day }))
  const note = { command: 'task', text: 'Restock towels' }
  await assert.rejects(handover(barber, note))
  await handover(lead, note)
  const restricted = await calendar(barber)
  for (const key of ['notes', 'closing', 'briefing', 'notices']) assert.equal(key in restricted, false)
  const task = (await calendar()).notes![0]
  assert.equal(task.detail, note.text)
  const close = { command: 'resolve', id: task.id }
  await handover(owner, close)
  await assert.rejects(handover(lead, close))
  assert.equal((await calendar()).notes?.length, 0)
  const closed = await pos(owner, { command: 'close', drawer, amount: 5000 })
  assert.equal(Number(closed.shifts[0].expected), 5000)
  assert.equal((await calendar()).closing?.drawers, 0)
  assert.equal((await calendar()).closing?.discrepancies, 0)
  const extra = await pos(owner, { command: 'open', amount: 100 })
  await pos(owner, { command: 'close', drawer: extra.drawer, amount: 90 })
  assert.equal((await calendar()).closing?.discrepancies, 1)
  assert.equal((await calendar(lead)).closing?.discrepancies, 0)
})
