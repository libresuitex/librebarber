import { addDay, midnight } from './model'
import type { Tx } from './db'
export function stockDays(onHand: number, used: number) {
  return onHand <= 0 ? 0 : used > 0 ? Math.floor((onHand * 28) / used) : null
}
export async function stockOutlook(t: Tx, today: string, zone: string) {
  const from = new Date(midnight(addDay(today, -28), zone)).toISOString()
  const to = new Date(midnight(today, zone)).toISOString()
  const rows = await t<{ id: string; quantity: number; used: number }[]>`
 select p.id,p.quantity,coalesce(-sum(m.delta) filter(where c.kind is distinct from 'void'),0)::float8 used
 from uc.products p left join uc.stock_moves m on m.product=p.id and m.kind in ('sold','used') and m.created>=${from} and m.created<${to}
 left join uc.sale_corrections c on c.sale=m.sale where p.active and p.tracked group by p.id`
  return rows
    .map((r) => ({ id: r.id, used: r.used, days: stockDays(r.quantity, r.used) }))
    .sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity))
}
