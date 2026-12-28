import type { Tx } from './db'
import { addDay, midnight, weekday } from './model'
type Workload = { capacity: number; reserved: number }
export function coverageAdvice(roster: Workload[], history: number[]) {
  const capacity = roster.reduce((sum, r) => sum + r.capacity, 0)
  const reserved = roster.reduce((sum, r) => sum + r.reserved, 0)
  const expected =
    history.length >= 3 ? Math.ceil(history.reduce((a, b) => a + b, 0) / history.length) : null
  const demand = Math.max(reserved, expected ?? 0)
  return {
    capacity,
    reserved,
    expected,
    gap: Math.max(0, demand - capacity),
    busy: roster.filter((r) => r.reserved > r.capacity).length,
  }
}
export async function outlook(t: Tx, day: string, zone: string) {
  const start = new Date(midnight(addDay(day, -28), zone)).toISOString()
  const end = new Date(midnight(day, zone)).toISOString()
  const week = new Date(midnight(addDay(day, -7), zone)).toISOString()
  const rows = await t<{ date: string; minutes: number; cuts: number; value: number }[]>`
 select (starts_at at time zone ${zone})::date::text as date,sum(duration+cleanup)::int as minutes,count(*)::int as cuts,sum(price)::float8 as value
 from bookings where state='confirmed' and attendance='completed' and starts_at>=${start} and starts_at<${end}
 group by 1`
  const totals = (offset: number) =>
    rows
      .filter((r) => r.date >= addDay(day, offset - 7) && r.date < addDay(day, offset))
      .reduce((a, r) => ({ cuts: a.cuts + r.cuts, value: a.value + r.value }), { cuts: 0, value: 0 })
  const [clients] = await t<
    { guests: number }[]
  >`select count(distinct customer)::int guests from bookings where state='confirmed' and attendance='completed' and starts_at>=${week} and starts_at<${end}`
  return {
    current: totals(0),
    previous: totals(-7),
    guests: clients.guests,
    minutes: Array.from({ length: 7 }, (_, i) =>
      rows.filter((r) => weekday(r.date) === i).map((r) => r.minutes),
    ),
  }
}
