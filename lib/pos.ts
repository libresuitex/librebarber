import { award, rewards } from './rewards'
import { consumeSupplies, inventoryReady, sellStock, reverseStock } from './stock'
import { records } from './finance'
import { audit, digest } from './db'
import { ticket, type Sale, type Line } from './ticket'
import { check, catalogSnapshot, plan, transaction, type Tx, type Input } from './db'
import { role } from './schedule'
import { profile } from './business'
import { type Plan, dayOf, midnight, addDay } from './model'
import { z } from 'zod'

const cents = z.number().int().min(0).max(1_000_000_000)
const checkout = z
  .object({
    id: z.uuid(),
    booking: z.uuid().optional(),
    perk: z.string().max(32).default(''),
    currency: z.string(),
    due: cents,
    tip: cents.default(0),
    discount: cents.default(0),
    percent: z.boolean().default(false),
    gcash: cents.default(0),
    verified: z.boolean().default(false),
    received: cents.optional(),
    extras: z
      .array(
        z.object({ kind: z.enum(['service', 'product']), id: z.string().min(1).max(120), price: cents }),
      )
      .max(40)
      .default([]),
  })
  .strict()
export type Register = Awaited<ReturnType<typeof pos>>
export async function pos(uid: string | null, b: Input) {
  if (b.command === undefined) return catalogSnapshot((t, p) => register(t, p, uid, b))
  z.enum(['pay', 'lookup', 'open', 'close', 'correct', 'product', 'retire']).parse(b.command)
  return transaction(async (t) => register(t, await plan(t), uid, b))
}
async function register(t: Tx, p: Plan, uid: string | null, b: Input) {
  const access = role(p, uid),
    owner = access === 'owner'
  check(uid && (owner || access === 'lead'))
  check(
    (await t`select to_regclass('uc.sales') ready`)[0].ready,
    'Apply the register migration to use checkout.',
    409,
  )
  const shop = profile(p.shop.profile)
  const day = z.iso
    .date()
    .refine((d) => d >= '1001-01-01' && d <= '9998-12-31')
    .parse(b.day || dayOf(p.now, shop.zone))
  const from = new Date(midnight(day, shop.zone)).toISOString(),
    to = new Date(midnight(addDay(day, 1), shop.zone)).toISOString()
  if (b.command === 'open') {
    const [opened] =
      await t`insert into register_shifts(cashier,opening) values(${uid},${cents.parse(b.amount)}) on conflict do nothing returning id`
    check(opened, 'You already have an open shift.', 409)
    await audit(t, uid, 'Register opened', null, opened.id)
  }
  if (b.command === 'close') {
    const id = z.uuid().parse(b.drawer),
      counted = cents.parse(b.amount)
    const [closed] =
      await t`update register_shifts set closed=clock_timestamp(),counted=${counted},expected=opening+
(select coalesce(sum((receipt->>'cash')::bigint),0) from sales where drawer=${id})-
(select coalesce(sum((s.receipt->>'cash')::bigint),0) from sale_corrections c join sales s on s.id=c.sale where c.drawer=${id})
where id=${id} and closed is null and (cashier=${uid} or ${owner}) returning id,expected`
    check(closed, 'Shift unavailable. Refresh the register.', 409)
    await audit(
      t,
      uid,
      'Register closed',
      null,
      id + ' · variance ' + (counted - Number(closed.expected)),
    )
  }
  const shifts = await t<
    {
      id: string
      name: string
      mine: boolean
      opened: string
      opening: number
      closed: string | null
      expected: string | null
      counted: string | null
    }[]
  >`
select r.id,s.name,r.cashier=${uid} mine,opened,opening,closed,expected,counted from register_shifts r join staff s on s.id=r.cashier
where (cashier=${uid} or ${owner}) and (closed is null or (closed>=${from} and closed<${to})) order by closed desc nulls first`
  const drawer = shifts.find((s) => s.mine && !s.closed)?.id

  const completed = await t<
    {
      id: string
      customer: string | null
      code: string
      title: string
      price: number
      credit: number
      barber: string
      assigned: string
    }[]
  >`select b.customer,b.id,b.code,b.title,b.price,coalesce(p.amount,0) credit,b.barber,s.name assigned from bookings b join staff s on s.id=b.barber left join payments p on p.booking=b.id
where b.state='confirmed' and b.attendance='completed' and b.starts_at>=${from} and b.starts_at<${to}
and not exists(select from settlements where booking=b.id) order by b.starts_at`
  const manual = new Set(
    (await records(t, day, addDay(day, 1), shop.currency)).flatMap((e) =>
      e.value.kind === 'tender' && !['Unrecorded', 'Unpaid'].includes(e.value.method)
        ? [e.value.booking]
        : [],
    ),
  )
  const queue = completed.filter((v) => !manual.has(v.id))
  const benefits = await rewards(t, queue, dayOf(p.now, shop.zone))
  const visits = queue.map((v) => ({
    id: v.id,
    title: v.title,
    price: v.price,
    credit: v.credit,
    barber: v.barber,
    assigned: v.assigned,
    code: v.code,
    offers: benefits.get(v.id)?.options ?? [],
  }))
  const catalog: Line[] = p.services
    .filter((s) => s.visible)
    .map(({ id, name, price }) => ({ kind: 'service', id, name, price }))
  const hasStock = await inventoryReady(t)
  if (b.command === 'product') {
    check(owner)
    const { name, price } = z
      .object({ name: z.string().trim().min(1).max(80), price: cents.min(1) })
      .parse(b)
    const [product] =
      await t`insert into products(name,price) values(${name},${price}) on conflict do nothing returning id`
    check(product, 'This product already exists.', 409)
    await audit(t, uid, 'Product added', null, name)
  }
  if (b.command === 'retire') {
    check(owner)
    if (hasStock)
      check(
        !(await t`select 1 from products where id=${z.uuid().parse(b.id)} and tracked`).length,
        'Keep tracked items in Inventory.',
        409,
      )
    const [retired] =
      await t`update products set active=false where id=${z.uuid().parse(b.id)} and active returning name`
    check(retired, 'Product already retired.', 409)
    await audit(t, uid, 'Product retired', null, retired.name)
  }
  const products = hasStock
    ? await t<
        Line[]
      >`select 'product' kind,id,name,price,barcode,case when tracked then quantity end available from products where active and not supply order by name`
    : await t<Line[]>`select 'product' kind,id,name,price from products where active order by name`
  catalog.push(...products)
  let sale: Sale | undefined
  if (b.command === 'lookup') {
    ;[sale] = await t<
      Sale[]
    >`select s.id,s.created,s.receipt,c.kind correction,c.reason,c.created corrected
    from sales s left join sale_corrections c on c.sale=s.id
    where s.id=${z.uuid().parse(b.id)} and s.cashier=${uid}`
  }
  if (b.command === 'pay') {
    const input = checkout.parse(b.input)
    const fingerprint = digest(JSON.stringify(input))
    const [prior] = await t<
      (Sale & { fingerprint: string; cashier: string; reversed: boolean })[]
    >`select id,created,receipt,fingerprint,cashier,exists(select from sale_corrections c where c.sale=sales.id) reversed from sales where id=${input.id}`
    if (prior) {
      check(
        !prior.reversed && prior.cashier === uid && prior.fingerprint === fingerprint,
        'Payment already recorded. Check the receipt.',
        409,
      )
      sale = { id: prior.id, created: prior.created, receipt: prior.receipt }
    } else {
      check(drawer && drawer === b.drawer, 'Open a shift before taking payment.', 409)
      const visit = visits.find((v) => v.id === input.booking)
      check(
        input.booking ? visit : input.extras.length && input.extras.every((e) => e.kind === 'product'),
        'This visit is no longer available for checkout.',
        409,
      )
      const items: Line[] = visit
        ? [{ kind: 'service', id: visit.id, name: visit.title, price: visit.price }]
        : []
      for (const extra of input.extras) {
        const line = catalog.find(
          (row) => row.kind === extra.kind && row.id === extra.id && row.price === extra.price,
        )
        check(line, 'An item has changed. Remove it and refresh the list.', 409)
        items.push(line)
      }
      check(!input.discount || owner)
      check(!input.percent || input.discount <= 10000, 'Discount cannot exceed 100%.', 422)
      const member = visit && benefits.get(visit.id)
      const offer = member?.options.find((x) => x.key === input.perk)
      check(
        !input.perk || (offer && !input.discount && !input.percent),
        'Reward unavailable. Refresh checkout.',
        409,
      )
      const bill = ticket(
        items,
        visit?.credit ?? 0,
        offer ? { ...input, discount: offer.amount } : input,
      )
      check(
        input.currency === shop.currency && bill.due === input.due && bill.change >= 0,
        'Check the total and cash received. Refresh the ticket if prices changed.',
        409,
      )
      check(
        bill.cash >= 0 && (!bill.gcash || input.verified),
        'Verify the GCash amount in your wallet first.',
        422,
      )
      check(
        (!input.tip || visit) && bill.discount <= bill.subtotal - bill.credit,
        'Check the tip and discount for this ticket.',
        422,
      )
      check(!bill.gcash || shop.currency === 'PHP', 'GCash requires Philippine pesos.', 422)
      const receipt = {
        reward: offer?.label ?? '',
        ...bill,
        shop: shop.name,
        currency: shop.currency,
        zone: shop.zone,
        code: visit?.code ?? '',
        barber: visit?.barber ?? '',
        assigned: visit?.assigned ?? '',
      }
      const [saved] = await t<
        Sale[]
      >`insert into sales(drawer,id,cashier,booking,receipt,fingerprint) values(${drawer},${input.id},${uid},${visit?.id ?? null},${t.json(receipt)},${fingerprint}) returning id,created,receipt`
      if (member) await award(t, input.id, member, input.perk, bill.subtotal - bill.discount)
      if (hasStock) await sellStock(t, uid, input.id, bill)
      await consumeSupplies(
        t,
        uid,
        input.extras.filter((x) => x.kind === 'service').map((x) => x.id),
        { sale: input.id },
      )
      if (visit) await t`insert into settlements(booking,sale) values(${visit.id},${input.id})`
      await audit(t, uid, 'Checkout recorded', visit?.id ?? null, input.id)
      sale = saved
    }
  }
  if (b.command === 'correct') {
    check(drawer && b.drawer === drawer, 'Open your shift before correcting a payment.', 409)
    check(owner)
    const { id, kind, reason } = z
      .object({
        id: z.uuid(),
        kind: z.enum(['refund', 'void']),
        reason: z.string().trim().min(1).max(200),
        confirm: z.literal(true),
      })
      .parse(b)
    const [original] = await t<
      { drawer: string; booking: string | null; receipt: Sale['receipt'] }[]
    >`select drawer,booking,receipt from sales where id=${id}`
    check(
      original && (kind === 'void' || original.receipt.due > 0),
      'Choose a paid sale for a refund.',
      409,
    )
    const [change] =
      await t`insert into sale_corrections(drawer,sale,actor,kind,reason) values(${kind === 'void' ? original.drawer : drawer},${id},${uid},${kind},${reason}) on conflict do nothing returning sale`
    check(change, 'This transaction was already corrected.', 409)
    if (hasStock && (kind === 'void' || b.restock === true)) await reverseStock(t, uid, id, kind)
    if (kind === 'void') await t`delete from settlements where sale=${id}`
    await audit(t, uid, 'Counter ' + kind, original.booking, id + ' · ' + reason)
  }
  const search = z
    .string()
    .trim()
    .max(100)
    .parse(b.search ?? '')
  const page = z
    .number()
    .int()
    .min(0)
    .max(100000)
    .parse(b.page ?? 0)
  const history =
    b.history === true
      ? await t<
          Sale[]
        >`select s.id,s.created,s.receipt,c.kind correction,c.reason,c.created corrected from sales s left join sale_corrections c on c.sale=s.id
where (${owner} or s.cashier=${uid}) and (position(lower(${search}) in lower(s.id::text))>0 or position(lower(${search}) in lower(s.receipt->>'code'))>0)
order by s.created desc,s.id desc limit 21 offset ${page * 20}`
      : []
  return { drawer, shifts, history, catalog, sale, visits, owner, day, currency: shop.currency }
}
