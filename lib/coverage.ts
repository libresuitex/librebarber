import type { Tx } from './db'
import { addDay, midnight } from './model'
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
export async function coverage(t: Tx, day: string, zone: string, roster: Workload[]) {
  const end = new Date(midnight(day, zone)).toISOString()
  const start = new Date(midnight(addDay(day, -28), zone)).toISOString()
  const rows = await t<
    { mins: number }[]
  >`select sum(duration+cleanup)::int mins from bookings where starts_at>=${start} and starts_at<${end} and state='confirmed' and attendance='completed' and extract(dow from starts_at at time zone ${zone})=extract(dow from ${day}::date) group by (starts_at at time zone ${zone})::date`
  return coverageAdvice(
    roster,
    rows.map((r) => r.mins),
  )
}
