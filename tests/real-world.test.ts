import { test } from 'node:test'
import assert from 'node:assert/strict'
import { provision } from './fixture'
import { dayOf, addDay, midnight } from '../lib/model'
import { worksheets } from '../lib/pilot-steps'
import { review } from '../app/pilot/review'
import { recoverDraft } from '../lib/counter-draft'
const fixture = await provision(true)
Object.assign(process.env, fixture.env)
const { db, transaction } = await import('../lib/db')
await fixture.assertIsolated(db)
const { dashboard, staffAccess } = await import('../lib/admin')
const { forecast } = await import('../lib/forecast')
const { finance } = await import('../lib/finance')
const { sendDigests, setDigest } = await import('../lib/digest')
const { accessWarnings } = await import('../lib/installation')
const { readInput } = await import('../lib/request-body')
test.after(async () => {
  await db.end()
  await fixture.drop()
})
const [{ id: owner }] = await db`select id from uc.staff where owner`
const [{ id: barber }] = await db`select id from uc.staff where name='Luis'`
const [{ id: customer }] = await db`select id from uc.customers where name='Alex'`
test('check pilot tasks and require physical device evidence', () => {
  for (const [i, w] of worksheets.entries()) {
    const file = {
      title: w.name,
      simulated: false,
      device: i === 2 ? 'Tablet' : undefined,
      answers: w.steps.map((task) => ({ task, result: 'Passed' })),
    }
    assert.equal(review(file, i), 'Passed')
    file.answers[0].result = 'Needed help'
    assert.equal(review(file, i), 'Repeat tasks 1')
    file.answers[0].task = 'Old worksheet'
    assert.throws(() => review(file, i))
  }
})
test('offline tickets require current price, currency and sufficient units', () => {
  const item = { kind: 'product' as const, id: 'p', name: 'Clay', price: 50, available: 2 }
  const shop = { catalog: [item], visits: [], currency: 'PHP' }
  const draft = {
    id: 'retail',
    currency: 'PHP',
    extras: [item, item],
    price: 0,
    credit: 0,
    expires: Date.now() + 60000,
  }
  const raw = JSON.stringify(draft)
  assert.equal(recoverDraft(raw, shop)?.lines.length, 2)
  assert.equal(recoverDraft(JSON.stringify({ ...draft, expires: 0 }), shop), null)
  assert.equal(recoverDraft(raw, { ...shop, currency: 'USD' }), null)
  item.price++
  assert.equal(recoverDraft(raw, shop), null)
  item.price--
  item.available--
  assert.equal(recoverDraft(raw, shop), null)
})
test('check actual bytes, UTF-8 validity, shop permissions and minimal role response', async () => {
  const post = (body: BodyInit) => new Request('http://localhost', { method: 'POST', body })
  assert.equal(await readInput(post('"₱"'), 5), '₱')
  await assert.rejects(readInput(post('"₱"'), 4), /too large/)
  await assert.rejects(readInput(post(new Uint8Array([34, 255, 34])), 4), SyntaxError)
  assert.deepEqual(await accessWarnings(), [])
  for (const uid of [null, customer, barber])
    await assert.rejects(staffAccess(uid, { section: 'reports' }))
  assert.deepEqual(Object.keys(await staffAccess(owner, { section: 'reports' })).sort(), [
    'role',
    'today',
    'uid',
  ])
})
test('owner forecast, measured barber visits and restricted follow-up use settled history', async () => {
  const today = dayOf(Date.now()),
    tomorrow = addDay(today, 1)
  assert.equal((await transaction((t) => forecast(t, today, 'Asia/Manila'))).estimate, null)
  const base = new Date(midnight(today) + 10 * 3600000).toISOString()
  await db`insert into uc.bookings(request_key,customer,name,phone,source,service,title,price,deposit,duration,cleanup,kind,barber,chair,starts_at,ends_at,blocked_until,state,attendance,service_started_at,completed_at)
select gen_random_uuid()::text,${customer},'Alex','','website','regular','Cut',12000,0,30,0,'adult',${barber},1,d,d+interval '30 minutes',d+interval '30 minutes',
case when n<-8 then 'no-show' else 'confirmed' end,case when n between -8 and -1 then 'completed' else 'scheduled' end,
case when n between -8 and -1 then d end,case when n between -8 and -1 then d+interval '26 minutes' end
from (select n,${base}::timestamptz+n*interval '1 day' d from generate_series(-12,1) n where n<>0) x`
  await db`insert into uc.visit_feedback(booking,customer,stars,body) select id,customer,4,'' from uc.bookings where attendance='completed'`
  const report = await transaction((t) => forecast(t, today, 'Asia/Manila'))
  assert.equal(report.sample, 12)
  assert.equal(report.estimate, 8000)
  const history = await finance(owner, { day: addDay(today, -4), period: 'week' })
  const row = history.performance.find((p) => p.id === barber)
  assert.equal(row?.minutes, 26)
  assert.equal(row?.stars, 4)
  assert.equal(row?.returning, 1)
  assert.equal(history.loyalty.rate, null)
  await db`update uc.bookings set starts_at=starts_at-interval '28 days',ends_at=ends_at-interval '28 days',blocked_until=blocked_until-interval '28 days' where id in (select id from uc.bookings where attendance='completed' order by starts_at limit 5)`
  assert.deepEqual((await finance(owner)).loyalty, {
    prior: 1,
    current: 1,
    retained: 1,
    declining: 1,
    rate: 100,
  })
  assert.equal((await dashboard('calendar', { day: tomorrow }, owner)).followUp?.[0]?.missed, 4)
  assert.equal((await dashboard('calendar', { day: tomorrow }, barber)).followUp, undefined)
})
test('owner-only summary skips demo, deduplicates concurrent workers and respects opt-out', async () => {
  for (const uid of [null, customer, barber]) await assert.rejects(setDigest(uid, true))
  const out: string[] = []
  const send = () =>
    sendDigests(
      async (m) => {
        out.push(m.text)
      },
      async (uid) => (uid === owner ? 'owner@example.test' : undefined),
    )
  await setDigest(owner, true)
  assert.equal((await send()).sent, 0)
  await db`update uc.shop set demo=false`
  await Promise.all([send(), send()])
  assert.equal(out.length, 1)
  assert.doesNotMatch(out[0], /Alex/)
  await setDigest(owner, false)
  await db`update uc.daily_digest set last_day=null,attempted_at=null`
  assert.equal((await send()).sent, 0)
})
