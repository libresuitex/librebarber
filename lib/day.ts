import { coverageAdvice, outlook } from './coverage'
import { insights } from './insights'
import { installed } from './register-report'
import { manualPayments } from './finance'
import { audit, check, plan, transaction, type Input } from './db'
import { role } from './schedule'
import { z } from 'zod'
import type { Tx } from './db'
import { inventoryReady } from './stock'
import type { Plan } from './model'
import { barberWorkload } from './staff-ops'

export async function morning(t: Tx, p: Plan, day: string, from: string, to: string) {
  const [counts] = await t<{ booked: number; value: number; requests: number; reviews: number }[]>`
 select count(*) filter(where state='confirmed')::int booked,
 coalesce(sum(price) filter(where state='confirmed'),0)::float8 value,
 count(*) filter(where state='request')::int requests,
 count(*) filter(where state='review')::int reviews
 from bookings where starts_at>=${from} and starts_at<${to}`
  const low = (await inventoryReady(t))
    ? ((
        await t`select count(*)::int n from products where active and tracked and quantity<=threshold`
      )[0].n as number)
    : null
  const workload = barberWorkload(p, day)
  const roster = workload.filter((m) => m.capacity > 0).map((m) => m.name)
  const week = await outlook(t, day, p.shop.profile.zone)
  return {
    ...counts,
    week,
    low,
    roster,
    coverage: coverageAdvice(workload, week.minutes[new Date(day).getUTCDay()]),
    insights: await insights(t, day, p.shop.profile.zone),
  }
}

export async function notices(t: Tx) {
  const [row] = await t<{ requests: number; reviews: number; cases: number }[]>`
 select count(*) filter(where state='request')::int requests,
 count(*) filter(where state='review')::int reviews,
 (select count(*)::int from cases where resolution is null) cases
 from bookings where state in ('request','review')`
  return row
}

export async function pendingNotes(t: Tx) {
  return t<{ id: string; name: string; at: string; action: string; detail: string }[]>`
 select a.id::text id,coalesce(s.name,'Former staff') as name,a.at,a.action,a.detail
 from audit a left join staff s on s.id=a.actor
 where a.action in ('Shift task','Shift note')
 and not exists(select from audit r where r.action='Shift resolved' and r.detail=a.id::text)
 order by a.id limit 21`
}
export async function handover(uid: string | null, b: Input) {
  return transaction(async (t) => {
    const access = role(await plan(t), uid)
    check(uid && (access === 'owner' || access === 'lead'))
    const command = z.enum(['note', 'task', 'resolve']).parse(b.command)
    if (command === 'resolve') {
      const id = z
        .string()
        .regex(/^\d{1,20}$/)
        .parse(b.id)
      check(
        (await pendingNotes(t)).some((a) => a.id === id),
        'Already closed or unavailable. Refresh the calendar.',
        409,
      )
      await audit(t, uid, 'Shift resolved', null, id)
    } else {
      await audit(
        t,
        uid,
        command === 'task' ? 'Shift task' : 'Shift note',
        null,
        z.string().trim().min(1).max(240).parse(b.text),
      )
    }
    return {}
  })
}

export async function closing(
  t: Tx,
  day: string,
  from: string,
  to: string,
  currency: string,
  uid: string,
  owner: boolean,
) {
  const enabled = await installed(t)
  const completed = await t<{ id: string }[]>`select b.id from bookings b
 where b.state='confirmed' and b.attendance='completed' and b.starts_at>=${from} and b.starts_at<${to}
 ${enabled ? t`and not exists(select from settlements where booking=b.id)` : t``}`
  const manual = completed.length ? await manualPayments(t, day, currency) : new Set<string>()
  const unpaid = completed.filter((b) => !manual.has(b.id)).map((b) => b.id)
  const checkout = unpaid.length
  if (!enabled) return { checkout, unpaid: [] as string[], drawers: null, discrepancies: null }
  const [summary] = await t<{ drawers: number; discrepancies: number }[]>`
    select count(*) filter(where closed is null)::int drawers,
           count(*) filter(where closed is not null and counted<>expected)::int discrepancies
    from register_shifts where (cashier=${uid} or ${owner})
      and (closed is null or (closed>=${from} and closed<${to}))`
  return { checkout, unpaid, ...summary }
}
