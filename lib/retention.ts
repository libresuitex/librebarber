import { addDay, midnight } from './model'
import type { Tx } from './db'
export async function loyaltyTrend(t: Tx, today: string, zone: string) {
  const ago = (n: number) => new Date(midnight(addDay(today, -n), zone)).toISOString()
  const [row] = await t<
    { prior: number; retained: number; declining: number; current: number }[]
  >`with visits as (
 select customer,count(*) filter(where starts_at<${ago(28)}) before_count,
 count(*) filter(where starts_at>=${ago(28)}) recent_count
 from uc.bookings where customer is not null and starts_at>=${ago(56)} and starts_at<${ago(0)} and state='confirmed' and attendance='completed' group by customer)
 select count(*) filter(where before_count>0)::int prior,
 count(*) filter(where recent_count>0)::int as "current",
 count(*) filter(where before_count>0 and recent_count>0)::int retained,
 count(*) filter(where before_count>recent_count and recent_count>0)::int declining from visits`
  return { ...row, rate: row.prior ? Math.round((100 * row.retained) / row.prior) : null }
}
