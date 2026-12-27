import type { Tx } from './db'
import type { Receipt } from './ticket'
import { dayOf } from './model'

// Older installations can keep reporting before the optional register migration.
export async function installed(t: Tx) {
  return Boolean((await t`select to_regclass('uc.settlements') ready`)[0].ready)
}
export async function registerReport(
  t: Tx,
  from: string,
  to: string,
  zone: string,
  daily: Map<string, number>,
) {
  const settled = new Set<string>()
  const totals = {
    cash: 0,
    gcash: 0,
    tips: 0,
    products: 0,
    extras: 0,
    discounts: 0,
    refunds: 0,
    transactions: 0,
  }
  const tips = new Map<string, { name: string; amount: number }>()
  if (await installed(t)) {
    const rows =
      await t`select b.id from uc.settlements s join uc.bookings b on b.id=s.booking where b.starts_at>=${from} and b.starts_at<${to}`
    for (const row of rows) settled.add(row.id)
    // A void removes an erroneous entry. Refunds are cash flows on their own dates.
    const events = await t<{ receipt: Receipt; at: string; refund: boolean; booking: string | null }[]>`
select s.receipt,s.created as at,false as refund,s.booking from uc.sales s where s.created>=${from} and s.created<${to}
and not exists(select from uc.sale_corrections c where c.sale=s.id and c.kind='void')
union all
select s.receipt,c.created,true,s.booking from uc.sale_corrections c join uc.sales s on s.id=c.sale
where c.kind='refund' and c.created>=${from} and c.created<${to}`
    for (const { receipt: r, at, refund, booking } of events) {
      const sign = refund ? -1 : 1
      totals.cash += sign * r.cash
      totals.gcash += sign * r.gcash
      totals.tips += sign * r.tip
      if (r.tip) {
        const barber = tips.get(r.barber) ?? { name: r.assigned, amount: 0 }
        barber.amount += sign * r.tip
        tips.set(r.barber, barber)
      }
      const day = dayOf(at, zone)
      let adjustment = 0
      if (refund) {
        totals.refunds += r.due - r.tip
        adjustment = -(r.due - r.tip)
      } else {
        totals.transactions++
        totals.discounts += r.discount
        adjustment -= r.discount
        // The original service is already recognized on the appointment day.
        for (const item of r.items.slice(booking ? 1 : 0)) {
          if (item.kind === 'product') totals.products += item.price
          else totals.extras += item.price
          adjustment += item.price
        }
      }
      daily.set(day, (daily.get(day) ?? 0) + adjustment)
    }
  }
  return { settled, register: { ...totals, barbers: [...tips.values()] } }
}
