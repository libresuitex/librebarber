import type { Tx } from './db'
import { inventoryReady } from './stock'
import type { Plan } from './model'
import { barberWorkload } from './staff-ops'

export async function morning(t: Tx, p: Plan, day: string, from: string, to: string) {
  const [counts] = await t<{ booked: number; value: number; requests: number; reviews: number }[]>`
 select count(*) filter(where state='confirmed')::int booked,
 coalesce(sum(price) filter(where state='confirmed'),0)::float8 value,
 count(*) filter(where state='request')::int requests,
 count(*) filter(where state='review')::int reviews
 from bookings where starts_at>=${from} and starts_at<${to}`
  const low = (await inventoryReady(t))
    ? ((
        await t`select count(*)::int n from products where active and tracked and quantity<=threshold`
      )[0].n as number)
    : null
  const roster = barberWorkload(p, day)
    .filter((m) => m.capacity > 0)
    .map((m) => m.name)
  return { ...counts, low, roster }
}

export async function notices(t: Tx) {
  const [row] = await t<{ requests: number; reviews: number; cases: number }[]>`
 select count(*) filter(where state='request')::int requests,
 count(*) filter(where state='review')::int reviews,
 (select count(*)::int from cases where resolution is null) cases
 from bookings where state in ('request','review')`
  return row
}
