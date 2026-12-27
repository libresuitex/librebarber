import { plan, secret, rate } from './db'
import { slots } from './schedule'
import { create } from './reservations'
import { audit, check, db, digest, randomToken, transaction, type Input, type Tx } from './db'
import { addDay, dayOf, midnight } from './model'
import { profile } from './business'
import { z } from 'zod'

export const ticketNumber = (id: string) =>
  digest('queue:' + id)
    .slice(0, 8)
    .toUpperCase()
const modes = z.enum(['screen', 'kiosk'])
export async function pair(uid: string | null, b: Input) {
  return transaction(async (t) => {
    check(uid && (await t`select from staff where id=${uid} and active and owner`).length)
    const mode = modes.parse(b.mode)
    const token = b.stop === true ? '' : randomToken()
    await audit(t, uid, 'Lobby ' + mode, null, token ? digest(token) : 'Stopped')
    return { token }
  })
}
async function connected(t: Tx, mode: z.infer<typeof modes>, token: unknown) {
  const [row] =
    await t`select a.detail,s.active and s.owner as allowed from uc.audit a left join uc.staff s on s.id=a.actor
 where action=${'Lobby ' + mode} and a.at>clock_timestamp()-interval '12 hours' order by a.id desc limit 1`
  check(
    row?.allowed && row.detail === digest(z.string().max(80).parse(token)),
    'Ask the owner for a fresh device link.',
  )
}
export async function screen(b: Input) {
  return db.begin('isolation level repeatable read read only', async (tx) => {
    const t = tx as unknown as Tx
    await connected(t, 'screen', b.token)
    const [shop] = await t`select profile,clock_timestamp() as now from uc.shop`
    const { zone } = profile(shop.profile)
    const day = dayOf(Date.parse(shop.now), zone)
    const visits = await t<
      { id: string; attendance: string; chair: number }[]
    >`select id,attendance,chair from uc.bookings where state='confirmed' and attendance in ('checked-in','in-service')
 and starts_at>=${new Date(midnight(day, zone)).toISOString()} and starts_at<${new Date(midnight(addDay(day, 1), zone)).toISOString()} order by checked_in_at,starts_at,id`
    return {
      now: shop.now,
      tickets: visits.map((v) => ({
        number: ticketNumber(v.id),
        chair: v.attendance === 'in-service' ? v.chair : null,
      })),
    }
  })
}

export async function kiosk(b: Input) {
  return transaction(async (t) => {
    await connected(t, 'kiosk', b.token)
    const p = await plan(t),
      { currency, zone } = p.shop.profile
    const day = dayOf(p.now, zone)
    const offers = p.services
      .filter((s) => s.visible)
      .map((s) => ({
        id: s.id,
        name: s.name,
        price: s.price,
        duration: s.duration,
        time: slots(p, s, day, null, true, undefined, undefined, 1)[0] ?? null,
      }))
    if (b.key === undefined) return { offers, currency, zone }
    const key = z.uuid().parse(b.key)
    // Scope retries to this device. A late retry must return the original ticket even if the slot has passed.
    const name = 'Walk in ' + secret(String(b.token) + key).slice(0, 5)
    const [prior] =
      await t`select id,starts_at from bookings where request_key=${digest(key)} and source='walk-in' and name=${name}`
    if (prior) return { number: ticketNumber(prior.id), time: prior.starts_at, zone }
    const item = offers.find((o) => o.id === b.service)
    check(
      item?.time && item.time === b.time && item.price === b.price && item.duration === b.duration,
      'The offer changed. Refresh and choose again.',
      409,
    )
    await rate(t, 'lobby:' + digest(String(b.token)), 10, 60)
    const { id } = await create(
      t,
      p,
      {
        key,
        time: item.time,
        name,
        service: item.id,
        barber: '',
        currency,
        zone,
        source: 'walk-in',
        arrived: true,
      },
      { uid: null },
      true,
    )
    return { number: ticketNumber(id), time: item.time, zone }
  })
}
