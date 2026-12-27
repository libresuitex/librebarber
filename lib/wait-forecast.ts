import { minute, type FloorVisit, type Period } from './model'

export function waitForecast(
  now: number,
  active: FloorVisit[],
  waiting: FloorVisit[],
  periods: Period[],
  duration: (v: FloorVisit) => number,
) {
  const barbers = new Map<string, number>(),
    chairs = new Map<number, number>(),
    counts = new Map<string, number>()
  const positions = new Map<string, number>(),
    estimatedWait = new Map<string, number>()
  function reserve(v: FloorVisit, until: number) {
    if (v.barber) barbers.set(v.barber, Math.max(until, barbers.get(v.barber) ?? 0))
    chairs.set(v.chair, Math.max(until, chairs.get(v.chair) ?? 0))
  }
  for (const v of active) {
    const finish = Date.parse(v.service_started_at || v.starts_at) + duration(v) * minute
    // An unfinished overrun still occupies the chair. Allow a short handoff margin.
    reserve(v, Math.max(finish, now + 5 * minute) + v.cleanup * minute)
  }
  const blocks = periods
    .filter((p) => p.kind === 'break' || p.kind === 'leave' || !!p.chair)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  for (const v of waiting) {
    if (!v.barber) continue
    const n = (counts.get(v.barber) ?? 0) + 1
    counts.set(v.barber, n)
    positions.set(v.id, n)
    const length = (duration(v) + v.cleanup) * minute
    let start = Math.max(
      now,
      Date.parse(v.starts_at),
      barbers.get(v.barber) ?? 0,
      chairs.get(v.chair) ?? 0,
    )
    for (const b of blocks)
      if ((b.staff === v.barber || b.chair === v.chair) && Date.parse(b.starts_at) < start + length)
        start = Math.max(start, Date.parse(b.ends_at))
    estimatedWait.set(v.id, Math.ceil((start - now) / minute))
    reserve(v, start + length)
  }
  return { positions, estimatedWait }
}
