import assert from 'node:assert/strict'
import { test } from 'node:test'
import { provision } from './fixture'
import { dayOf } from '../lib/model'
import info from '../lib/release-info.json'
import { newer, checkRelease, migrationPlan } from '../lib/updates'
import { starters } from '../lib/starters'
import { repair } from '../lib/repair'
import { translate } from '../components/words'

const fixture = await provision(true)
Object.assign(process.env, fixture.env)
const { db, transaction } = await import('../lib/db')
await fixture.assertIsolated(db)
const { installation, providerChecks } = await import('../lib/installation')
const { insights } = await import('../lib/insights')
const { returnPreference, returnDate, deliverReturns } = await import('../lib/returns')
test.after(async () => {
  await db.end()
  await fixture.drop()
})
const [{ id: owner }] = await db`select id from uc.staff where owner`
const [{ id: barber }] = await db`select id from uc.staff where name='Luis'`
const [{ id: customer }] = await db`select id from uc.customers where name='Alex'`

test('only active owners can inspect installation status, with no live probes for demo shops', async () => {
  for (const uid of [null, customer, barber]) await assert.rejects(installation(uid), /Access denied/)
  assert.deepEqual(await installation(owner), { demo: true, issues: [] })
  const probe = async (url: Parameters<typeof fetch>[0]) =>
    Response.json(
      String(url).includes('settings')
        ? { external: { email: true } }
        : String(url).includes('users')
          ? { users: [] }
          : { public: true },
    )
  const issues = await providerChecks(
    {
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'private-value',
    },
    probe,
  )
  assert.deepEqual(issues, ['Private GCash storage could not be verified.'])
  assert.match(repair(issues[0]), /merchant-private/)
  assert.match(repair('Invalid request origin.'), /APP_ORIGIN/)
})
test('stable releases compare numerically and do not mistake outages for updates', async () => {
  assert.equal(newer('v1.10.0', '1.9.1'), true)
  assert.equal(newer('1.0.0', '1.0.0'), false)
  assert.equal(newer('2.0.0-rc.1'), null)
  assert.equal((await checkRelease(async () => new Response(null, { status: 404 }))).status, 'none')
  assert.equal((await checkRelease(async () => new Response(null, { status: 503 }))).status, 'offline')
  assert.equal(
    (
      await checkRelease(async () =>
        Response.json({ tag_name: 'v999.0.0', draft: false, prerelease: false }),
      )
    ).status,
    'available',
  )
})
test('shop template sizes, translated labels and fallback text', () => {
  assert.deepEqual(
    Object.values(starters).map((s) => s.capacity),
    [1, 2, 4],
  )
  assert.equal(translate('Calendar'), 'Kalendaryo')
  assert.equal(translate('Mina’s Studio'), 'Mina’s Studio')
  assert.equal(translate('toString'), 'toString')
})
test('completed visits drive repeat peaks and one opted-in delivery across concurrent workers', async () => {
  await assert.rejects(returnPreference(null, { enabled: true }))
  assert.equal(returnDate([]), null)
  assert.equal((await returnPreference(customer, {})).enabled, false)
  await db`insert into uc.bookings(request_key,customer,name,phone,source,service,title,price,deposit,duration,cleanup,kind,barber,chair,starts_at,ends_at,blocked_until,state,attendance)
 select gen_random_uuid()::text,${customer},'Alex','','website','regular','Cut',12000,0,30,0,'adult',${barber},1,d,d+interval '30 minutes',d+interval '30 minutes','confirmed','completed' from (select now()-n*interval '7 days' as d from generate_series(1,3) n) x`
  const result = await transaction((t) => insights(t, dayOf(Date.now(), 'UTC'), 'UTC'))
  assert.equal(result.peak?.weeks, 3)
  assert.equal(result.peak?.cuts, 3)
  const { date } = await returnPreference(customer, { enabled: true })
  assert.ok(date && Math.abs(Date.parse(date) - Date.now()) < 60000)
  const sent: string[] = []
  const deliver = () =>
    deliverReturns(
      async (m) => {
        sent.push(m.key)
      },
      async () => 'fiction@example.test',
    )
  await deliver()
  assert.equal(sent.length, 0)
  await db`update uc.shop set demo=false`
  const [visit] =
    await db`insert into uc.bookings(request_key,customer,name,phone,source,service,title,price,deposit,duration,cleanup,kind,barber,chair,starts_at,ends_at,blocked_until,state)
 values(gen_random_uuid()::text,${customer},'Alex','','website','regular','Cut',12000,0,30,0,'adult',${barber},1,now()+interval '1 day',now()+interval '24 hours 30 minutes',now()+interval '24 hours 30 minutes','confirmed') returning id`
  assert.equal((await returnPreference(customer, {})).date, null)
  await deliver()
  assert.equal(sent.length, 0)
  await db`update uc.bookings set state='cancelled' where id=${visit.id}`
  await db`update uc.return_reminders set attempted_at=null`
  await Promise.all([deliver(), deliver()])
  assert.equal(sent.length, 1)
  await db`update uc.return_reminders set attempted_at=null`
  await deliver()
  assert.equal(sent.length, 1)
  assert.equal((await returnPreference(customer, { enabled: false })).enabled, false)
  await db`update uc.return_reminders set attempted_at=null`
  await deliver()
  assert.equal((await db`select from uc.return_reminders where attempted_at is not null`).length, 0)
  await returnPreference(customer, { enabled: true })
  await deliver()
  assert.equal(sent.length, 1)
})
test('updates compare immutable release files, reject changed history and never suggest syncing ahead', async () => {
  const tag = 'v999.0.0',
    target = 'a'.repeat(40)
  const extra = { name: '99999999999999_example.sql', checksum: 'b'.repeat(64) }
  const files = { version: '999.0.0', stable: true, migrations: [...info.migrations, extra] }
  assert.deepEqual(migrationPlan({ ...files, migrations: info.migrations }, tag), [])
  for (const invalid of [
    null,
    {},
    { ...files, stable: false },
    { ...files, version: '2.0.0' },
    { ...files, migrations: [...files.migrations, extra] },
    {
      ...files,
      migrations: [{ ...info.migrations[0], checksum: extra.checksum }, ...files.migrations.slice(1)],
    },
  ])
    assert.equal(migrationPlan(invalid, tag), null)
  const run = (main: string, prerelease = false, missing = false, version = '999.0.0') =>
    checkRelease(async (input, init) => {
      assert.equal(init?.cache, 'no-store')
      const url = String(input)
      if (url.endsWith('/latest'))
        return Response.json({ tag_name: 'v' + version, prerelease, draft: false, body: 'New features' })
      if (url.includes('/commits/')) return Response.json({ sha: url.endsWith('/main') ? main : target })
      assert.ok(url.endsWith('/' + target + '/lib/release-info.json'))
      return Response.json(missing ? {} : { ...files, version })
    }, true)
  assert.deepEqual(await run('c'.repeat(40)), {
    status: 'available',
    target,
    tag,
    onMain: false,
    pending: [extra.name],
    notes: 'New features',
  })
  assert.equal((await run(target, true)).status, 'offline')
  const incomplete = await run(target, false, true)
  assert.ok(incomplete.status === 'available' && incomplete.pending === null)
  const same = await run(target, false, false, info.version)
  assert.equal(same.status, info.stable ? 'current' : 'available')
})
