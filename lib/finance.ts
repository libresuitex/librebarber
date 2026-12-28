import { loyaltyTrend } from './retention'
import { previousPeriod } from './compare'
import { forecast } from './forecast'
import { inventoryReady } from './stock'
import { registerReport, installed } from './register-report'
import { z } from 'zod'
import { addDay, dayOf, midnight, weekday } from './model'
import { check, db, transaction, audit, daySchema, type Input, type Tx } from './db'
import { profile } from './business'

// Read permissions and report data in the same snapshot, without holding the scheduler lock.
export async function financialOwner(t: Tx, uid: string | null) {
  check(uid)
  const [row] =
    await t`select profile from uc.shop where id=1 and exists(select from uc.staff where id=${uid} and active and owner)`
  check(row)
  return profile(row.profile)
}
// Leave room for the previous Monday and the exclusive end of the period.
const reportDate = daySchema.refine((day) => day >= '1001-01-01' && day <= '9998-12-31')
const amount = z.number().int().min(0).max(1_000_000_000)
const categories = z.enum(['Supplies', 'Rent', 'Utilities', 'Other'])
const entrySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('target'), amount }),
  z.object({ kind: z.literal('gcash'), amount: amount.min(-1_000_000_000) }),
  z.object({ kind: z.literal('cash'), amount }),
  z.object({
    kind: z.literal('tender'),
    booking: z.uuid(),
    method: z.enum(['Cash', 'GCash', 'Other', 'Unpaid', 'Unrecorded']),
    amount,
  }),
  z.object({ kind: z.literal('expense'), category: categories, amount }),
  z.object({ kind: z.literal('rate'), barber: z.uuid(), amount: amount.max(10000) }),
])
type Entry = z.infer<typeof entrySchema>
const prefix = 'Business report · '
// Append-only records share the shop's protected audit trail and backup lifecycle.
// Latest revision of a key wins. Stale forms cannot overwrite another device's entry.
function keyOf(e: Entry) {
  if (e.kind === 'tender') return e.kind + e.booking
  if (e.kind === 'expense') return e.kind + e.category
  return e.kind === 'rate' ? e.kind + e.barber : e.kind
}
export async function records(t: Tx, start: string, end: string, currency: string) {
  const rows = await t<
    { action: string; detail: string; id: string }[]
  >`select id::text as id,action,detail from uc.audit where action>=${prefix + start} and action<${prefix + end} and action like 'Business report · %' order by uc.audit.id`
  const map = new Map<string, { date: string; revision: string; value: Entry }>()
  for (const row of rows) {
    const data = JSON.parse(row.detail)
    if (data.currency !== currency) continue
    const value = entrySchema.parse(data.value)
    const date = row.action.slice(prefix.length)
    map.set(date + keyOf(value), { date, revision: row.id, value })
  }
  return [...map.values()]
}
export async function recordFinance(uid: string | null, b: Input) {
  return transaction(async (t) => {
    const shop = await financialOwner(t, uid)
    const day = reportDate.parse(b.day)
    check(shop.currency === b.currency, 'Currency changed. Refresh the report.', 409)
    const value = entrySchema.parse(b.value)
    if (value.kind === 'rate') check((await t`select id from staff where id=${value.barber}`).length)
    if (value.kind === 'tender') {
      if (await installed(t))
        check(
          !(await t`select 1 from settlements where booking=${value.booking}`).length,
          'Already recorded at checkout.',
          409,
        )
      const [v] =
        await t`select starts_at,price-coalesce(p.amount,0) balance from bookings b left join payments p on p.booking=b.id where b.id=${value.booking} and b.state='confirmed' and b.attendance='completed'`
      check(
        v && dayOf(v.starts_at, shop.zone) === day && v.balance === value.amount && v.balance > 0,
        'Visit changed. Refresh this report.',
        409,
      )
    }
    const existing = (await records(t, day, addDay(day, 1), shop.currency)).find(
      (e) => keyOf(e.value) === keyOf(value),
    )
    check((existing?.revision ?? null) === b.revision, 'This entry changed. Refresh the report.', 409)
    await audit(t, uid, prefix + day, null, JSON.stringify({ currency: shop.currency, value }))
    return {}
  })
}

export type Report = Awaited<ReturnType<typeof finance>>
export async function finance(uid: string | null, b: Input = {}) {
  return db.begin('isolation level repeatable read read only', async (tx) => {
    const t = tx as unknown as Tx
    const shop = await financialOwner(t, uid)
    const day = reportDate.parse(b.day ?? dayOf(Date.now(), shop.zone))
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
    const { settled, register } = await registerReport(t, from, to, shop.zone, daily)
    const net = [...daily.values()].reduce((sum, n) => sum + n, 0)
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
    const hourKey = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: shop.zone,
    })
    const hourLabel = new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone: shop.zone })
    const hours = rank(
      (v) => hourKey.format(new Date(v.starts_at)),
      (v) => hourLabel.format(new Date(v.starts_at)),
    )
    const services = rank(
      (v) => v.service,
      (v) => v.title,
    )
    const losses = ['cancelled', 'no-show'].map((state) => {
      const rows = visits.filter((v) => v.state === state)
      return { state, count: rows.length, value: rows.reduce((sum, v) => sum + v.price, 0) }
    })
    const entries = await records(t, start, end, shop.currency)
    const rates = new Map(
      entries.flatMap((e) => (e.value.kind === 'rate' ? [[e.date + e.value.barber, e] as const] : [])),
    )
    const commissions = barbers.map((row) => {
      const entry = rates.get(start + row.id)
      return { ...row, due: 0, missing: 0, rate: entry?.value.amount, revision: entry?.revision }
    })
    const byBarber = new Map(commissions.map((row) => [row.id, row]))
    for (const visit of done) {
      const row = byBarber.get(visit.barber)!
      const rate = rates.get(dayOf(visit.starts_at, shop.zone) + visit.barber)
      if (rate) row.due += Math.round((visit.price * rate.value.amount) / 10000)
      else row.missing++
    }
    const performance = await t<
      {
        id: string
        minutes: number | null
        timed: number
        ratings: number
        stars: number | null
        returning: number
        linked: number
      }[]
    >`
      with visits as (
        select b.barber,b.customer,f.stars,
        case when b.completed_at>b.service_started_at then extract(epoch from b.completed_at-b.service_started_at)/60 end as duration,
        exists(select from uc.bookings earlier where earlier.customer=b.customer and earlier.barber=b.barber
         and earlier.state='confirmed' and earlier.attendance='completed' and earlier.starts_at<b.starts_at) as repeated
        from uc.bookings b left join uc.visit_feedback f on f.booking=b.id and f.customer=b.customer
        where b.starts_at>=${from} and b.starts_at<${to} and b.state='confirmed' and b.attendance='completed')
      select barber id,round(avg(duration))::int minutes,count(duration)::int timed,count(stars)::int ratings,
      case when count(stars)>=3 then round(avg(stars),1)::float8 end stars,
      count(distinct customer) filter(where repeated)::int as "returning",count(distinct customer)::int linked
      from visits group by barber`
    const expenses = categories.options.map((category) => {
      const rows = entries.filter((e) => e.value.kind === 'expense' && e.value.category === category)
      return {
        category,
        total: rows.reduce((sum, e) => sum + e.value.amount, 0),
        revision: rows[0]?.revision,
      }
    })
    const spend = expenses.reduce((sum, x) => sum + x.total, 0)

    const tenders = new Map(
      entries.flatMap((e) =>
        e.value.kind === 'tender'
          ? [[e.value.booking, { ...e.value, revision: e.revision }] as const]
          : [],
      ),
    )
    const balances = done
      .filter((v) => !settled.has(v.id) && v.price > v.credit)
      .map((v) => {
        const amount = v.price - v.credit
        const tender = tenders.get(v.id)
        return {
          booking: v.id,
          code: v.code,
          amount,
          method: tender?.amount === amount ? tender.method : 'Unrecorded',
          revision: tender?.revision,
        }
      })
    const collected = (method: string) =>
      balances.reduce((sum, v) => sum + (v.method === method ? v.amount : 0), 0)
    const outstanding = collected('Unpaid'),
      unrecorded = collected('Unrecorded')
    const reconcile = (kind: Entry['kind'], expected: number) => {
      const counts = entries.filter((e) => e.value.kind === kind)
      const actual =
        counts.length === days.length ? counts.reduce((sum, e) => sum + e.value.amount, 0) : null
      return {
        expected,
        actual,
        difference: actual === null ? null : actual - expected,
        revision: counts[0]?.revision,
      }
    }
    const drawer = reconcile('cash', collected('Cash') + register.cash)

    const [movement] = await t`select
(select coalesce(sum(amount),0) from uc.payments where verified_at>=${from} and verified_at<${to}) verified,
(select coalesce(sum(refund_amount),0) from uc.cases where refund_status='refunded' and refund_updated_at>=${from} and refund_updated_at<${to}) refunded`
    const verified = Number(movement.verified),
      refunded = Number(movement.refunded),
      counter = collected('GCash') + register.gcash
    const gcash = { verified, refunded, counter, ...reconcile('gcash', verified - refunded + counter) }

    const goals = entries.filter((e) => e.value.kind === 'target' && e.value.amount > 0)
    const target = {
      total: goals.reduce((sum, e) => sum + e.value.amount, 0),
      count: goals.length,
      revision: entries.find((e) => e.value.kind === 'target')?.revision,
    }

    const movements =
      period === 'day' && (await inventoryReady(t))
        ? (
            await t<
              { items: number; events: number }[]
            >`select count(distinct product)::int items,count(*)::int events
      from uc.stock_moves where created>=${from} and created<${to}`
          )[0]
        : null
    return {
      loyalty: await loyaltyTrend(t, dayOf(Date.now(), shop.zone), shop.zone),
      previous: await previousPeriod(t, start, period, shop.zone),
      forecast: await forecast(t, dayOf(Date.now(), shop.zone), shop.zone),
      movements,
      start,
      register,
      net,
      target,
      gcash,
      drawer,
      balances: period === 'day' ? balances : [],
      outstanding,
      unrecorded,
      expenses,
      spend,
      commissions,
      performance,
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

export async function manualPayments(t: Tx, day: string, currency: string) {
  return new Set(
    (await records(t, day, addDay(day, 1), currency)).flatMap((e) =>
      e.value.kind === 'tender' && !['Unrecorded', 'Unpaid'].includes(e.value.method)
        ? [e.value.booking]
        : [],
    ),
  )
}
