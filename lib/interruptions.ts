import { choose, inWindow, quote, slots } from './schedule'
import { uuid, visitQuery } from './db'
import type { Visit } from './model'
import { transaction, daySchema, audit, check, type Input } from './db'
import { ownerOnly } from './admin'
import { addDay, dayOf } from './model'

export async function interrupt(uid: string | null, b: Input) {
  return transaction(async (t) => {
    const p = await ownerOnly(t, uid)
    const day = daySchema.parse(b.day),
      today = dayOf(p.now, p.shop.profile.zone)
    check(
      day >= today && day <= addDay(today, 60) && typeof b.pause === 'boolean',
      'Choose a date within 60 days.',
      422,
    )
    const staff = b.staff ? uuid.parse(b.staff) : 'shop'
    const key = day + ' ' + staff
    if (staff !== 'shop')
      check(p.team.some((m) => m.id === staff && m.barber && m.active) || p.pauses?.includes(key))
    if (b.visit) {
      const [v] = await t<Visit[]>`${visitQuery(t)} where b.id=${uuid.parse(b.visit)}`
      check(
        v &&
          v.attendance === 'scheduled' &&
          v.state === 'confirmed' &&
          v.barber === staff &&
          dayOf(v.starts_at, p.shop.profile.zone) === day &&
          p.pauses?.includes(key),
        'Review the updated calendar.',
        409,
      )
      const s = quote(v)
      for (let i = 0; i < 7; i++) {
        const date = addDay(day, i)
        const original = Date.parse(v.starts_at)
        const time =
          i === 0 && inWindow(p, original) && choose(p, s, original, null, v.id)
            ? v.starts_at
            : slots(p, s, date, null, false, v.id, undefined, 1)[0]
        if (!time) continue
        const match = choose(p, s, Date.parse(time), null, v.id)
        if (match)
          return { time, barber: match.barber, name: p.team.find((m) => m.id === match.barber)?.name }
      }
      check(
        false,
        'No available alternative in the next week. Open the visit to review later dates.',
        409,
      )
    }
    check(p.pauses?.includes(key) !== b.pause, 'Schedule changed. Refresh before continuing.', 409)
    await audit(t, uid, 'Pause ' + key, null, b.pause ? 'Paused' : 'Resumed')
    return {}
  })
}
