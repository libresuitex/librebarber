import { db, check, live } from './db'
import { pushConfigured } from './push'
import { emailConfigured } from './maintenance'
export async function operations(uid: string | null) {
  check(uid)
  const [row] = await db`select clock_timestamp() as checked,
 (select count(*)::int from uc.booking_reminders r join uc.bookings b on b.id=r.booking
 where b.state='confirmed' and b.starts_at>now() and r.last_error is not null and r.last_error<>'' and r.sent_for is distinct from b.starts_at) failed,
 (select max(at) from uc.audit where action='Snapshot saved') saved,
 (select max(at) from uc.audit where action='Snapshot failed') failure
 from uc.staff where id=${uid} and active and owner`
  check(row)
  return {
    incidents: await db<
      { area: string; hits: number; latest: string }[]
    >`select area,sum(hits)::int hits,max(latest) latest from uc.incidents where day>=(now() at time zone 'UTC')::date-6 group by area order by latest desc`,
    checked: row.checked as string,
    failed: row.failed as number,
    email: live() && emailConfigured(),
    push: pushConfigured(),
    warning:
      row.failure && (!row.saved || Date.parse(row.failure) > Date.parse(row.saved))
        ? 'Last backup failed. Check the operator log and run another backup.'
        : !row.saved
          ? 'No backup recorded. Check your backup schedule.'
          : Date.parse(row.checked) - Date.parse(row.saved) > 86400000
            ? 'No successful backup recorded in the last 24 hours. Check the scheduler.'
            : '',
    saved: row.saved as string | null,
  }
}
