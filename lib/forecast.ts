import type { Tx } from './db'
import { midnight, addDay } from './model'

// Service value only. Exclude walk-ins from the baseline since they are never prebooked.
export async function forecast(t: Tx, today: string, zone: string) {
  const edge = (n: number) => new Date(midnight(addDay(today, n), zone)).toISOString()
  const [row] = await t<{ booked: number; value: number; completed: number; sample: number }[]>`
 select count(*) filter(where starts_at>=${edge(1)} and state='confirmed')::int booked,
 coalesce(sum(price) filter(where starts_at>=${edge(1)} and state='confirmed'),0)::float8 as value,
 count(*) filter(where starts_at<${edge(0)} and state='confirmed' and attendance='completed')::int completed,
 count(*) filter(where starts_at<${edge(0)} and (state in ('cancelled','no-show') or (state='confirmed' and attendance='completed')))::int sample
 from uc.bookings where starts_at>=${edge(-56)} and starts_at<${edge(8)} and source='website'`
  return {
    ...row,
    start: addDay(today, 1),
    end: addDay(today, 7),
    estimate: row.sample >= 10 ? Math.round((row.value * row.completed) / row.sample) : null,
  }
}
