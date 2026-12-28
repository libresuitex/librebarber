import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
import { addDay, dayOf, midnight, minute } from '../lib/model'

test('large shop, simultaneous requests for a single resource', async (t) => {
  const fixture = await provision(true)
  Object.assign(process.env, fixture.env)
  const { db, transaction, plan } = await import('../lib/db')
  await fixture.assertIsolated(db)
  t.after(async () => {
    await db.end()
    await fixture.drop()
  })
  const { reserve } = await import('../lib/reservations')
  const { dashboard } = await import('../lib/admin')
  const p = await transaction(plan),
    owner = p.team.find((s) => s.owner)!,
    barber = p.team.find((s) => s.name === 'Marco')!
  const day = addDay(dayOf(p.now), 2)
  const when = new Date(midnight(day) + 600 * minute).toISOString()
  await db`insert into uc.bookings(request_key,code,name,phone,source,service,title,price,deposit,duration,cleanup,kind,barber,chair,starts_at,ends_at,blocked_until,state,attendance)
 select 'archive'||i,'LOAD'||i,'Sample','','walk-in','regular','Regular',12000,5000,30,0,'adult',${barber.id},1,d,d+interval '30 minutes',d+interval '30 minutes','confirmed','completed'
 from (select i,now()-interval '10 days'-i*interval '1 hour' d from generate_series(1,150000) i) history`
  const start = performance.now()
  const desks = Array.from({ length: 12 }, (_, index) => async () => {
    const info = await dashboard('calendar', { day }, index % 2 ? owner.id : barber.id)
    assert.ok(info.visits.length <= 1)
    if (index % 2 === 0) assert.equal(info.briefing, undefined)
    return info.visits.length
  })
  const [attempts, reads] = await Promise.all([
    Promise.allSettled(
      Array.from({ length: 100 }, (_, i) =>
        reserve(
          'book',
          {
            mode: 'hold',
            key: randomUUID(),
            name: 'Sample',
            phone: '090' + String(i).padStart(8, '0'),
            time: when,
            service: 'regular',
            price: 12000,
            deposit: 5000,
            duration: 30,
            cleanup: 0,
            barber: barber.id,
          },
          { uid: null },
        ),
      ),
    ),
    Promise.all(desks.map((read) => read())),
  ])
  assert.equal(reads.length, 12)
  assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
  for (const r of attempts) if (r.status === 'rejected') assert.equal(r.reason.status, 409)
  const calendar = await dashboard('calendar', { day }, owner.id)
  assert.equal(calendar.visits.length, 1)
  assert.equal(calendar.visits[0].state, 'hold')
  const asOwner = await Promise.all(
    Array.from({ length: 6 }, () => dashboard('calendar', { day }, owner.id)),
  )
  assert.ok(
    asOwner.every(
      (result) => result.visits.length === 1 && result.visits[0].id === calendar.visits[0].id,
    ),
  )
  const previews = await Promise.all(
    Array.from({ length: 12 }, () =>
      reserve(
        'suggest',
        { service: 'regular', preference: 'morning', barber: barber.id },
        { uid: null },
      ),
    ),
  )
  for (const result of previews)
    assert.ok('matches' in result && result.matches && !result.matches.includes(when))
  t.diagnostic(
    '150,000 historical visits, 100 concurrent holds, 12 desks, readback and 12 guest previews in ' +
      Math.round(performance.now() - start) +
      ' ms',
  )
})
