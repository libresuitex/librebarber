import { db } from './db'
// Only fixed categories are stored. Request content and raw exceptions stay out of the dashboard.
export async function incident(action: string) {
  const area = ['book', 'slots', 'claim', 'move', 'walk', 'approve'].includes(action)
    ? 'Reservations'
    : ['login', 'recover', 'factor', 'reset', 'password'].includes(action)
      ? 'Sign-in'
      : ['pos', 'inventory', 'finance-record'].includes(action)
        ? 'Checkout and stock'
        : ['maintenance-job', 'reminder-retry', 'push'].includes(action)
          ? 'Reminders'
          : 'Other shop requests'
  try {
    await db`insert into uc.incidents as i(day,area) values((now() at time zone 'UTC')::date,${area})
 on conflict(day,area) do update set hits=i.hits+1,latest=now()`
  } catch {
    /* A database outage must not hide the original response. */
  }
}
