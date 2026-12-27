import { check, plan, transaction, type Input } from './db'
import { role } from './schedule'
import { profile } from './business'
import { dayOf, midnight, addDay } from './model'
import { z } from 'zod'

export type Register = Awaited<ReturnType<typeof pos>>
export async function pos(uid: string | null, b: Input) {
  return transaction(async (t) => {
    const p = await plan(t),
      access = role(p, uid),
      owner = access === 'owner'
    check(uid && (owner || access === 'lead'))
    check(
      (await t`select to_regclass('uc.sales') ready`)[0].ready,
      'Apply the register migration to use checkout.',
      409,
    )
    const shop = profile(p.shop.profile)
    const day = z.iso.date().parse(b.day || dayOf(p.now, shop.zone))
    const from = new Date(midnight(day, shop.zone)).toISOString(),
      to = new Date(midnight(addDay(day, 1), shop.zone)).toISOString()
    const visits = await t<
      {
        id: string
        code: string
        title: string
        price: number
        credit: number
        barber: string
        assigned: string
      }[]
    >`select b.id,b.code,b.title,b.price,coalesce(p.amount,0) credit,b.barber,s.name assigned from bookings b join staff s on s.id=b.barber left join payments p on p.booking=b.id
where b.state='confirmed' and b.attendance='completed' and b.starts_at>=${from} and b.starts_at<${to}
and not exists(select from settlements where booking=b.id) order by b.starts_at`
    return { visits, owner, day, currency: shop.currency }
  })
}
