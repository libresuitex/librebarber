import { addDay, midnight } from './model'
import { registerReport } from './register-report'
import type { Tx } from './db'
export function previousStart(start: string, period: 'month' | 'week' | 'day') {
  return period === 'month'
    ? addDay(start, -1).slice(0, 7) + '-01'
    : addDay(start, period === 'day' ? -1 : -7)
}
export async function previousPeriod(
  t: Tx,
  start: string,
  period: 'month' | 'week' | 'day',
  zone: string,
) {
  const first = previousStart(start, period)
  const from = new Date(midnight(first, zone)).toISOString(),
    to = new Date(midnight(start, zone)).toISOString()
  const [row] = await t<
    { count: number; sales: number }[]
  >`select count(*)::int as count,coalesce(sum(price),0)::float8 sales from uc.bookings where state='confirmed' and attendance='completed' and starts_at>=${from} and starts_at<${to}`
  // Reuse the same refunds, voids and discounts as the main report.
  const changes = new Map<string, number>()
  await registerReport(t, from, to, zone, changes)
  return {
    start: first,
    end: addDay(start, -1),
    count: row.count,
    net: [...changes.values()].reduce((a, b) => a + b, row.sales),
  }
}
