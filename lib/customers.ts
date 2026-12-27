import { z } from 'zod'
import { catalogSnapshot, check, type Input } from './db'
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
