import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { provision } from './fixture'
import { dayOf, midnight, addDay, minute } from '../lib/model'
import { monitoredBackup } from '../scripts/monitored-backup.mjs'

const fixture = await provision(true)
Object.assign(process.env, fixture.env)
const { db, plan, transaction, digest } = await import('../lib/db')
await fixture.assertIsolated(db)
const { arrival, screen, pair, kiosk, ticketNumber } = await import('../lib/lobby')
const { interrupt } = await import('../lib/interruptions')
const { operations } = await import('../lib/operations')
const { reserve } = await import('../lib/reservations')
const { dashboard } = await import('../lib/admin')
const { changes } = await import('../lib/changes')
const p = await transaction(plan),
  today = dayOf(p.now)
const member = (name: string) => p.team.find((m) => m.name === name)!.id
const owner = member('Owner'),
  barber = member('Luis'),
  lead = member('Marco')
test.after(async () => {
  await db.end()
  await fixture.drop()
})
test('restrict health data, detect missing, failed, current and stale snapshots', async () => {
  await assert.rejects(operations(lead))
  assert.match((await operations(owner)).warning, /No backup/)
  await assert.rejects(
    monitoredBackup(db, async () => {
      throw Error('interrupted')
    }),
  )
  assert.match((await operations(owner)).warning, /failed/)
  await monitoredBackup(db, async () => 'sample')
  assert.equal((await operations(owner)).warning, '')
  await db`update uc.audit set at=now()-interval '2 days' where action in ('Snapshot saved','Snapshot failed')`
  await db`delete from uc.audit where action='Snapshot failed'`
  assert.match((await operations(owner)).warning, /24 hours/)
})
test('pause a date or barber, preserve bookings and suggest a qualified alternative', async () => {
  const day = addDay(today, 2),
    time = new Date(midnight(day) + 660 * minute).toISOString()
  const input = {
    key: randomUUID(),
    name: 'Sample',
    service: 'regular',
    time,
    barber,
    source: 'phone',
    price: 12000,
    deposit: 5000,
    duration: 30,
    cleanup: 0,
  }
  const { id } = (await reserve('walk', input, { uid: owner })) as { id: string }
  const stop = { day, pause: true }
  await assert.rejects(interrupt(lead, stop))
  const first = await changes(owner)
  await interrupt(owner, stop)
  assert.notEqual(await changes(owner), first)
  const closed = await dashboard('calendar', { day }, owner)
  assert.equal(closed.paused, true)
  assert.equal(closed.visits[0].id, id)
  await assert.rejects(reserve('walk', { ...input, key: randomUUID(), barber: lead }, { uid: owner }))
  await interrupt(owner, { ...stop, pause: false })
  await interrupt(owner, { ...stop, staff: barber })
  const alt = (await interrupt(owner, { ...stop, staff: barber, visit: id })) as {
    barber: string
    time: string
  }
  assert.equal(alt.time, time)
  assert.notEqual(alt.barber, barber)
  await reserve('propose', { ...alt, id }, { uid: owner })
  const [v] = await db`select barber,proposed_barber from uc.bookings where id=${id}`
  assert.equal(v.barber, barber)
  assert.equal(v.proposed_barber, alt.barber)
  await interrupt(owner, { ...stop, staff: barber, pause: false })
})
test('screen hides identities, arrival checks ownership, expired screens stop working', async () => {
  await assert.rejects(pair(lead, { mode: 'screen' }))
  const tv = await pair(owner, { mode: 'screen' })
  const guest = randomUUID()
  const [v] =
    await db`insert into uc.bookings(request_key,guest_digest,guest_expires,name,phone,source,service,title,price,deposit,duration,cleanup,kind,barber,chair,starts_at,ends_at,blocked_until,state)
 select gen_random_uuid()::text,${digest(guest)},now()+interval '1 day','Secret Name','','website','regular','Regular',12000,5000,30,0,'adult',${barber},2,now(),now()+interval '30 minutes',now()+interval '30 minutes','confirmed' returning id`
  const code = (await screen(tv)).arrival
  await assert.rejects(arrival({ code, id: v.id }, { uid: owner }))
  await assert.rejects(arrival({ code: 'old', id: v.id }, { uid: null, guest }))
  const who = { uid: null, guest }
  const tickets = await Promise.all([arrival({ code, id: v.id }, who), arrival({ code, id: v.id }, who)])
  assert.deepEqual(tickets[0], tickets[1])
  const out = await screen(tv)
  assert.deepEqual(out.tickets, [{ number: ticketNumber(v.id), chair: null }])
  assert.ok(!JSON.stringify(out).includes('Secret Name'))
  await pair(owner, { mode: 'screen', stop: true })
  await assert.rejects(screen(tv))
  await assert.rejects(arrival({ code, id: v.id }, who))
})
test('tablet accepts one walk in per retry key and rejects a replaced device', async () => {
  const k = await pair(owner, { mode: 'kiosk' })
  await assert.rejects(screen(k))
  // Give the fixture an open shop day including evenings in any test environment.
  const zone = new Date().getUTCHours() >= 18 ? 'Asia/Manila' : 'UTC'
  await db`update uc.shop set profile=jsonb_set(profile,'{zone}',to_jsonb(${zone}::text))`
  await db`update uc.hours set opens=0,closes=1440,closed=false`
  await db`update uc.shifts set starts=0,ends=1440`
  // The kiosk quotes a minute boundary. Leave time for both concurrent retries.
  const [{ remaining }] =
    await db`select ceil((60-extract(second from clock_timestamp()))*1000)::int as remaining`
  if (remaining < 1500) await new Promise((resolve) => setTimeout(resolve, remaining + 50))
  const menu = await kiosk(k)
  const offer = menu.offers!.find((o) => o.id === 'regular')!
  assert.ok(offer.time)
  const body = { ...k, ...offer, service: offer.id, key: randomUUID() }
  await assert.rejects(
    kiosk({ ...body, time: new Date(Date.parse(offer.time) - 60000).toISOString() }),
    /offer changed/,
  )
  await assert.rejects(kiosk({ ...body, price: 1 }))
  const results = await Promise.all([kiosk(body), kiosk(body)])
  assert.equal(results[0].number, results[1].number)
  assert.ok(results[0].number)
  assert.equal((await db`select id from uc.bookings where source='walk-in'`).length, 1)
  await pair(owner, { mode: 'kiosk' })
  await assert.rejects(kiosk(k))
})

test('only the owner receives forecasts and installation diagnostics', async () => {
  const { installation } = await import('../lib/installation')
  for (const uid of [lead, barber]) {
    const agenda = await dashboard('calendar', { day: today }, uid)
    assert.equal('briefing' in agenda, false)
    await assert.rejects(installation(uid))
    await assert.rejects(operations(uid))
  }
  assert.equal((await installation(owner)).demo, true)
  assert.equal((await dashboard('calendar', { day: today }, owner)).briefing?.week.minutes.length, 7)
})
