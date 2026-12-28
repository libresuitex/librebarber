import { dayOf, midnight, minute, type Plan, type Visit, type FloorVisit } from './model'
import type { Tx } from './db'
import { waitForecast } from './wait-forecast'
import { delayRisks } from './staff-ops'

// Return only an estimate for the guest's own tickets. Queue rows never leave the server.
export async function ticketEstimates(t: Tx, p: Plan, rows: Visit[]) {
  const zone = p.shop.profile.zone
  const day = dayOf(p.now, zone)
  const tickets = rows.filter(
    (v) =>
      v.state === 'confirmed' &&
      ['checked-in', 'scheduled'].includes(v.attendance) &&
      dayOf(v.starts_at, zone) === day,
  )
  const times = new Map<string, number>()
  if (!tickets.length) return times
  const start = midnight(day, zone)
  const floor = await t<
    FloorVisit[]
  >`select id,barber,chair,attendance,starts_at,service_started_at,duration,cleanup from bookings
 where starts_at>=${new Date(start).toISOString()} and starts_at<${new Date(start + 86400000).toISOString()}
 and state='confirmed' and attendance in ('in-service','checked-in')
 order by checked_in_at nulls last,starts_at,id`
  const active = floor.filter((v) => v.attendance === 'in-service')
  const waiting = floor.filter((v) => v.attendance === 'checked-in')
  const { estimatedWait } = waitForecast(p.now, active, waiting, p.periods, (v) => v.duration)
  for (const v of tickets) {
    const wait = estimatedWait.get(v.id)
    if (wait !== undefined) times.set(v.id, p.now + wait * minute)
  }
  for (const risk of delayRisks(
    [
      ...active,
      ...tickets.filter((x) => x.attendance === 'scheduled' && Date.parse(x.starts_at) >= p.now),
    ],
    p.now,
  )) {
    times.set(risk.visit.id, Date.parse(risk.visit.starts_at) + risk.minutes * minute)
  }
  return times
}
