import { audit, check, db, demo, type Input } from './db'
export async function cleanup(uid: string | null, b: Input) {
  check(uid)
  return db.begin(async (t) => {
    await t`set local search_path=uc,pg_catalog`
    await t`select pg_advisory_xact_lock(721442)`
    check((await t`select from staff where id=${uid} and active and owner`).length)
    const [counts] = await t`select
    (select count(*)::int from sessions where expires<=now()) as sessions,
    (select count(*)::int from bookings where state='hold' and hold_until<=now()) as holds,
    (select count(*)::int from push_log where visit_time<now()-interval '30 days') as notifications,
    (select count(*)::int from incidents where day<(now() at time zone 'UTC')::date-30) as errors`
    if (b.confirm === true) {
      await t`select expire_visits()`
      await t`delete from push_log where visit_time<now()-interval '30 days'`
      await t`delete from incidents where day<(now() at time zone 'UTC')::date-30`
      if (demo()) await t`delete from demo_recovery where expires<=now()`
      await audit(t, uid, 'Temporary records cleaned')
    }
    return counts
  })
}
