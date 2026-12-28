import { z } from 'zod'
import { addDay, dayOf, midnight, minute, type Plan, type Service } from './model'
import { compactOpening, slots } from './schedule'
import type { Input, Tx } from './db'

export async function recommendations(
  t: Tx,
  p: Plan,
  service: Service,
  barber: string | null,
  uid: string | null,
  b: Input,
) {
  const preference = z.enum(['morning', 'afternoon', 'usual']).parse(b.preference)
  if (!p.shop.reservations || p.shop.online_paused) return []
  const zone = p.shop.profile.zone
  const recent =
    preference === 'usual' && uid
      ? await t`select starts_at from bookings where customer=${uid} and service=${service.id} and state='confirmed' and attendance='completed' order by starts_at desc limit 5`
      : []
  const minutes = recent
    .map((v) => (Date.parse(v.starts_at) - midnight(dayOf(v.starts_at, zone), zone)) / minute)
    .sort((a, b) => a - b)
  if (preference === 'usual' && !minutes.length) return []
  const target = minutes[Math.floor(minutes.length / 2)]
  const matches: { time: string; score: number }[] = []
  for (let i = 0; i < Math.min(p.shop.days, 7); i++) {
    const date = addDay(dayOf(p.now, zone), i)
    const start = midnight(date, zone)
    const options = slots(p, service, date, barber)
      .map((time) => {
        const at = (Date.parse(time) - start) / minute
        return { time, at, score: preference === 'usual' ? Math.abs(at - target) : at }
      })
      .filter((item) => preference === 'usual' || item.at < 720 === (preference === 'morning'))
    const ranked = options.sort((a, b) => a.score - b.score)
    // A usual-time request keeps its closest match. Other requests stay in the chosen half day.
    const fit =
      preference === 'usual'
        ? undefined
        : compactOpening(
            p,
            service,
            ranked.map((o) => o.time),
            barber,
          )
    const best = ranked.find((o) => o.time === fit) ?? ranked[0]
    if (best) matches.push(best)
    if (preference !== 'usual' && matches.length === 3) break
  }
  if (preference === 'usual') matches.sort((a, b) => a.score - b.score)
  return matches.slice(0, 3).map((item) => item.time)
}
