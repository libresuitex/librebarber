import { audit, check, db, digest, randomToken, transaction, type Input, type Tx } from './db'
import { addDay, dayOf, midnight } from './model'
import { profile } from './business'
import { z } from 'zod'

export const ticketNumber = (id: string) =>
  digest('queue:' + id)
    .slice(0, 8)
    .toUpperCase()
const modes = z.enum(['screen'])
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
