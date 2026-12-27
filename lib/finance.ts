import { z } from 'zod'
import { addDay, dayOf, midnight, weekday } from './model'
import { check, db, daySchema, type Input, type Tx } from './db'
import { profile } from './business'

// Read permissions and report data in the same snapshot, without holding the scheduler lock.
export async function financialOwner(t: Tx, uid: string | null) {
  check(uid)
  const [row] =
    await t`select profile from uc.shop where id=1 and exists(select from uc.staff where id=${uid} and active and owner)`
  check(row)
  return profile(row.profile)
}
export type Report = Awaited<ReturnType<typeof finance>>
export async function finance(uid: string | null, b: Input = {}) {
  return db.begin('isolation level repeatable read read only', async (tx) => {
    const t = tx as unknown as Tx
    const shop = await financialOwner(t, uid)
    const day = daySchema.parse(b.day ?? dayOf(Date.now(), shop.zone))
    const period = z.enum(['day', 'week', 'month']).parse(b.period ?? 'day')
    const start =
      period === 'month'
        ? day.slice(0, 7) + '-01'
        : period === 'week'
          ? addDay(day, -((weekday(day) + 6) % 7))
          : day
    const end =
      period === 'month'
        ? addDay(start, 32).slice(0, 7) + '-01'
        : addDay(start, period === 'week' ? 7 : 1)

    const from = new Date(midnight(start, shop.zone)).toISOString(),
      to = new Date(midnight(end, shop.zone)).toISOString()
    const visits = await t<
      {
        id: string
        code: string
        starts_at: string
        price: number
        credit: number
        state: string
        attendance: string
        barber: string
        name: string
        service: string
        title: string
      }[]
    >`
select b.id,b.code,b.starts_at,b.price,coalesce(p.amount,0) credit,b.state,b.attendance,b.barber,s.name,b.service,b.title
from uc.bookings b left join uc.payments p on p.booking=b.id left join uc.staff s on s.id=b.barber
where b.starts_at>=${from} and b.starts_at<${to} and b.state in ('confirmed','cancelled','no-show') order by b.starts_at,b.id`
    const done = visits.filter((v) => v.state === 'confirmed' && v.attendance === 'completed')
    function rank(
      key: (v: (typeof done)[number]) => string,
      label: (v: (typeof done)[number]) => string,
    ) {
      const rows = new Map<string, { id: string; label: string; count: number; sales: number }>()
      for (const v of done) {
        const id = key(v)
        const row = rows.get(id) ?? { id, label: label(v), count: 0, sales: 0 }
        row.count++
        row.sales += v.price
        rows.set(id, row)
      }
      return [...rows.values()].sort(
        (a, b) => b.count - a.count || b.sales - a.sales || a.label.localeCompare(b.label),
      )
    }
    const sales = done.reduce((sum, v) => sum + v.price, 0)
    const deposits = done.reduce((sum, v) => sum + v.credit, 0)
    const daily = new Map<string, number>()
    for (const v of done) {
      const key = dayOf(v.starts_at, shop.zone)
      daily.set(key, (daily.get(key) ?? 0) + v.price)
    }
    const days = []
    for (let d = start; d < end; d = addDay(d, 1)) days.push({ day: d, sales: daily.get(d) ?? 0 })
    const barbers = rank(
      (v) => v.barber,
      (v) => v.name ?? 'Unassigned',
    )
    const [retention] = await t<{ linked: number; returning: number; guests: number }[]>`
with clients as (select distinct customer from uc.bookings where starts_at>=${from} and starts_at<${to}
and customer is not null and state='confirmed' and attendance='completed')
select count(*)::int linked,count(*) filter(where exists(select from uc.bookings b where b.customer=clients.customer
and b.starts_at<${from} and b.state='confirmed' and b.attendance='completed'))::int as "returning",
(select count(*)::int from uc.bookings where customer is null and starts_at>=${from} and starts_at<${to} and state='confirmed' and attendance='completed') guests from clients`
    const hours = rank(
      (v) =>
        new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          hourCycle: 'h23',
          timeZone: shop.zone,
        }).format(new Date(v.starts_at)),
      (v) =>
        new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone: shop.zone }).format(
          new Date(v.starts_at),
        ),
    )
    const services = rank(
      (v) => v.service,
      (v) => v.title,
    )
    const losses = ['cancelled', 'no-show'].map((state) => {
      const rows = visits.filter((v) => v.state === state)
      return { state, count: rows.length, value: rows.reduce((sum, v) => sum + v.price, 0) }
    })
    return {
      start,
      losses,
      services,
      hours,
      retention,
      barbers,
      days,
      end: addDay(end, -1),
      sales,
      deposits,
      count: done.length,
      currency: shop.currency,
      zone: shop.zone,
    }
  })
}
