import { z } from 'zod'
import { transaction, audit, type Tx, catalogSnapshot, check, type Input } from './db'
import { financialOwner } from './finance'
export type Client = {
  id: string
  name: string
  phone: string
  preference: string
  count: number
  last: string | null
}
export type Directory = Awaited<ReturnType<typeof directory>>
export async function directory(uid: string | null, b: Input) {
  return catalogSnapshot(async (t) => {
    const shop = await financialOwner(t, uid)
    const q = z
      .string()
      .trim()
      .max(100)
      .parse(b.q ?? '')
    const page = z
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(b.page ?? 0)
    const rows = await t<
      Client[]
    >`select c.id,c.name,c.phone,c.preference,count(b.id)::int as count,max(b.starts_at) as last from customers c
left join bookings b on b.customer=c.id and b.attendance='completed' and b.state='confirmed'
where position(lower(${q}) in lower(c.name))>0 or position(${q} in c.phone)>0
group by c.id order by max(b.starts_at) desc nulls last,c.id limit 31 offset ${page * 30}`
    return { rows, zone: shop.zone }
  })
}

async function subject(t: Tx, uid: string | null, b: Input) {
  check(uid)
  if (b.client) {
    await financialOwner(t, uid)
    return { id: z.uuid().parse(b.client), viewer: 'owner' as const }
  }
  if (b.visit) {
    const [assigned] =
      await t`select b.customer from bookings b join staff s on s.id=b.barber where b.id=${z.uuid().parse(b.visit)} and s.active and s.id=${uid} and b.state='confirmed' and b.attendance<>'completed' and b.customer is not null`
    check(assigned)
    return { id: assigned.customer as string, viewer: 'barber' as const }
  }
  return { id: uid, viewer: 'self' as const }
}
export type Details = Awaited<ReturnType<typeof details>>
export async function details(uid: string | null, b: Input) {
  const run = async (t: Tx) => {
    const { id, viewer } = await subject(t, uid, b)
    const [profile] = await t<Client[]>`select id,name,phone,preference from customers where id=${id}`
    if (b.command === 'contact') {
      check(viewer === 'owner' && profile)
      const v = z
        .object({
          name: z.string().trim().min(1).max(80),
          phone: z
            .string()
            .trim()
            .regex(/^09[0-9]{9}$/),
          preference: z.enum(['Phone', 'Facebook']),
        })
        .parse(b)
      await t`update customers set name=${v.name},phone=${v.phone},preference=${v.preference},updated_at=clock_timestamp() where id=${id}`
      await audit(t, uid, 'Customer contact updated', null, id)
    } else check(!b.command)
    const visits =
      viewer === 'barber'
        ? []
        : await t<
            {
              id: string
              service: string
              barber: string
              title: string
              assigned: string
              starts_at: string
              paid: number
              state: string
              attendance: string
            }[]
          >`
select b.id,b.service,b.barber,b.title,s.name assigned,b.starts_at,b.state,b.attendance,
coalesce(p.amount,0)-case when c.refund_status='refunded' then c.refund_amount else 0 end+
case when sc.sale is null then coalesce((a.receipt->>'due')::int-(a.receipt->>'tip')::int,0) else 0 end as paid
from bookings b left join staff s on s.id=b.barber left join payments p on p.booking=b.id left join cases c on c.booking=b.id
left join settlements l on l.booking=b.id left join sales a on a.id=l.sale left join sale_corrections sc on sc.sale=a.id
where b.customer=${id} order by b.starts_at desc`
    return { viewer, visits, spent: visits.reduce((n, v) => n + v.paid, 0) }
  }
  return b.command ? transaction(run) : catalogSnapshot(run)
}
