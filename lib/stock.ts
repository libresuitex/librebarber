import type { ticket } from './ticket'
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

// Allocate ticket discounts cumulatively so rounding never loses a cent.
export async function sellStock(t: Tx, actor: string, sale: string, bill: ReturnType<typeof ticket>) {
  if (!bill.items.some((i) => i.kind === 'product' && i.available != null)) return
  check(bill.subtotal > 0, 'Check product prices.', 422)
  const products = new Map<string, { qty: number; revenue: number }>()
  let gross = 0,
    allocated = 0
  for (const line of bill.items) {
    gross += line.price
    const share = Number(
      (BigInt(gross) * BigInt(bill.discount) + BigInt(Math.floor(bill.subtotal / 2))) /
        BigInt(bill.subtotal),
    )
    const net = line.price - (share - allocated)
    allocated = share
    if (line.kind !== 'product' || line.available == null) continue
    const entry = products.get(line.id) ?? { qty: 0, revenue: 0 }
    entry.qty++
    entry.revenue += net
    products.set(line.id, entry)
  }
  for (const [id, v] of products)
    await move(t, actor, id, { kind: 'sold', sale, delta: -v.qty, revenue: v.revenue })
}
export async function reverseStock(t: Tx, actor: string, sale: string, kind: string) {
  for (const row of await t`select product,delta,cost,revenue from stock_moves where sale=${sale} and (kind='sold' or (kind='used' and ${kind}='void'))`) {
    await move(t, actor, row.product, {
      kind,
      sale,
      delta: -row.delta,
      cost: -Number(row.cost),
      revenue: -Number(row.revenue),
    })
  }
}

export async function consumeSupplies(
  t: Tx,
  actor: string,
  services: string[],
  source: { booking: string } | { sale: string },
) {
  if (!services.length || !(await inventoryReady(t))) return
  const rows = await t`select product,service,amount from recipes where service in ${t(services)}`
  const needs = new Map<string, number>()
  for (const row of rows)
    needs.set(
      row.product,
      (needs.get(row.product) ?? 0) + row.amount * services.filter((x) => x === row.service).length,
    )
  for (const [product, qty] of needs)
    await move(t, actor, product, { ...source, kind: 'used', delta: -qty })
}
