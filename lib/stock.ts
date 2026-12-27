import { check } from './db'
import type { Tx } from './db'
export async function inventoryReady(t: Tx) {
  return Boolean((await t`select to_regclass('uc.stock_moves') ready`)[0].ready)
}

type Movement = {
  kind: string
  delta: number
  cost?: number
  revenue?: number
  note?: string
  sale?: string
  booking?: string
  purchase?: string
  revision?: number
}
// Called within the same transaction as its source event. Costs are signed minor units.
export async function move(t: Tx, actor: string, id: string, m: Movement) {
  const [row] =
    await t`select name,quantity,worth,unit,revision from products where active and tracked and id=${id} for update`
  check(
    row && (m.revision === undefined || row.revision === m.revision),
    'Stock changed. Refresh inventory before continuing.',
    409,
  )
  const balance = row.quantity + m.delta
  check(
    balance >= 0 && balance <= 1_000_000_000,
    'Check stock for ' + row.name + '. Available: ' + row.quantity + ' ' + row.unit + '.',
    409,
  )
  const cost =
    m.cost ??
    -Number(
      (BigInt(row.worth) * BigInt(-m.delta) + BigInt(Math.floor(row.quantity / 2))) /
        BigInt(row.quantity),
    )
  const worth = Number(row.worth) + cost
  check(Number.isSafeInteger(worth) && worth >= 0, 'Invalid stock value.', 422)
  await t`update products set quantity=${balance},worth=${worth},revision=revision+1 where id=${id}`
  await t`insert into stock_moves(product,actor,kind,delta,balance,cost,revenue,note,sale,booking,purchase)
values(${id},${actor},${m.kind},${m.delta},${balance},${cost},${m.revenue ?? 0},${m.note ?? ''},${m.sale ?? null},${m.booking ?? null},${m.purchase ?? null})`
}
