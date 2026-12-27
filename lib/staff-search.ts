import { z } from 'zod'
import { catalogSnapshot, check, type Input } from './db'
import { role } from './schedule'
import { inventoryReady } from './stock'
import { dayOf } from './model'

export async function staffSearch(b: Input, uid: string | null) {
  return catalogSnapshot(async (t, p) => {
    const access = role(p, uid)
    check(uid && access !== 'customer')
    const q = z.string().trim().min(2).max(64).parse(b.q)
    const visits = await t<
      { id: string; name: string; code: string; starts_at: string; state: string }[]
    >`
    select id,name,code,starts_at,state from bookings
    where state in ('confirmed','cancelled','no-show','review','hold','request')
    and (${access !== 'barber'} or (barber=${uid} and state in ('confirmed','cancelled','no-show')))
    and (position(lower(${q}) in lower(name))>0 or position(upper(${q}) in code)>0)
    order by abs(extract(epoch from starts_at-now())),id limit 6`
    const customers =
      access === 'owner'
        ? await t<{ name: string; phone: string }[]>`
   select name,phone from customers where position(lower(${q}) in lower(name))>0 or position(${q} in phone)>0 order by name,id limit 5`
        : []
    const products =
      access === 'owner' && (await inventoryReady(t))
        ? await t<{ name: string; unit: string; stock: number | null }[]>`
   select name,unit,case when tracked then quantity end stock from products
   where active and (position(lower(${q}) in lower(name))>0 or barcode=${q}) order by name,id limit 5`
        : []
    return {
      visits: visits.map((v) => ({ ...v, day: dayOf(v.starts_at, p.shop.profile.zone) })),
      customers,
      products,
    }
  })
}
