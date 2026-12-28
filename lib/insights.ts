import type { Tx } from './db'
import { installed } from './register-report'
import { midnight, addDay } from './model'

// Use complete local days so a half-finished day cannot skew the comparison.
export async function insights(t: Tx, day: string, zone: string) {
  const from = new Date(midnight(addDay(day, -28), zone)).toISOString()
  const until = new Date(midnight(day, zone)).toISOString()
  const [peak] = await t<
    { weekday: number; hour: number; cuts: number; weeks: number; staff: number }[]
  >`
 with shifts as (select starts_at at time zone ${zone} as local_time,barber from bookings
 where starts_at>=${from} and starts_at<${until} and state='confirmed' and attendance='completed'),
 peak as (select extract(dow from local_time)::int weekday,extract(hour from local_time)::int as "hour",
 local_time::date as day,count(*) n,count(distinct barber) staff from shifts group by 1,2,3)
 select weekday,"hour",sum(n)::int cuts,count(*)::int weeks,max(staff)::int staff from peak
 group by weekday,"hour" having count(*)>=3 order by sum(n) desc,weekday,"hour" limit 1`
  const week = new Date(midnight(addDay(day, -7), zone)).toISOString()
  const previous = new Date(midnight(addDay(day, -14), zone)).toISOString()
  const [sales] = (await installed(t))
    ? await t<{ net: number; count: number; week: number; prior: number }[]>`
 select coalesce(sum(amount),0)::float8 net,count(*)::int count,
 coalesce(sum(amount) filter(where created>=${week}),0)::float8 week,
 coalesce(sum(amount) filter(where created>=${previous} and created<${week}),0)::float8 prior
 from (select created,(s.receipt->>'due')::numeric-(s.receipt->>'tip')::numeric as amount
 from sales s where s.created>=${from} and s.created<${until} and not exists(select from sale_corrections c where c.sale=s.id)) totals`
    : []
  return { peak: peak ?? null, sales: sales ?? null }
}
