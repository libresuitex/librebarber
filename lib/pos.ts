import { records } from './finance'
import { audit, digest } from './db'
import { ticket, type Sale, type Line } from './ticket'
import { check, plan, transaction, type Input } from './db'
import { role } from './schedule'
import { profile } from './business'
import { dayOf, midnight, addDay } from './model'
import { z } from 'zod'

const cents = z.number().int().min(0).max(1_000_000_000)
const checkout = z
  .object({
    id: z.uuid(),
    booking: z.uuid().optional(),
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
    const completed = await t<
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
    const manual = new Set(
      (await records(t, day, addDay(day, 1), shop.currency)).flatMap((e) =>
        e.value.kind === 'tender' && !['Unrecorded', 'Unpaid'].includes(e.value.method)
          ? [e.value.booking]
          : [],
      ),
    )
    const visits = completed.filter((v) => !manual.has(v.id))
    const catalog: Line[] = p.services
      .filter((s) => s.visible)
      .map(({ id, name, price }) => ({ kind: 'service', id, name, price }))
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
      const [retired] =
        await t`update products set active=false where id=${z.uuid().parse(b.id)} and active returning name`
      check(retired, 'Product already retired.', 409)
      await audit(t, uid, 'Product retired', null, retired.name)
    }
    const products = await t<
      Line[]
    >`select 'product' kind,id,name,price from products where active order by name`
    catalog.push(...products)
    let sale: Sale | undefined
    if (b.command === 'pay') {
      const input = checkout.parse(b.input)
      const fingerprint = digest(JSON.stringify(input))
      const [prior] = await t<
        (Sale & { fingerprint: string; cashier: string })[]
      >`select id,created,receipt,fingerprint,cashier from sales where id=${input.id}`
      if (prior) {
        check(
          prior.cashier === uid && prior.fingerprint === fingerprint,
          'Payment already recorded. Check the receipt.',
          409,
        )
        sale = { id: prior.id, created: prior.created, receipt: prior.receipt }
      } else {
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
        const bill = ticket(items, visit?.credit ?? 0, input)
        check(
          input.currency === shop.currency && bill.due === input.due && bill.change >= 0,
          'Total changed. Refresh the ticket.',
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
        const receipt = {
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
        >`insert into sales(id,cashier,booking,receipt,fingerprint) values(${input.id},${uid},${visit?.id ?? null},${t.json(receipt)},${fingerprint}) returning id,created,receipt`
        if (visit) await t`insert into settlements(booking,sale) values(${visit.id},${input.id})`
        await audit(t, uid, 'Checkout recorded', visit?.id ?? null, input.id)
        sale = saved
      }
    }
    if (b.command === 'correct') {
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
        { booking: string | null; receipt: Sale['receipt'] }[]
      >`select booking,receipt from sales where id=${id}`
      check(
        original && (kind === 'void' || original.receipt.due > 0),
        'Choose a paid sale for a refund.',
        409,
      )
      const [change] =
        await t`insert into sale_corrections(sale,actor,kind,reason) values(${id},${uid},${kind},${reason}) on conflict do nothing returning sale`
      check(change, 'This transaction was already corrected.', 409)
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
    return { history, catalog, sale, visits, owner, day, currency: shop.currency }
  })
}
