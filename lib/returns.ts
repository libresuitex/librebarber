import { check, db, type Input } from './db'
import { z } from 'zod'
import { createClient } from '@supabase/supabase-js'

export function returnDate(history: string[]) {
  const days = [...new Set(history.map((s) => Date.parse(s)))].sort((a, b) => b - a)
  if (days.length < 3) return null
  const intervals = days
    .slice(1)
    .map((v, i) => days[i] - v)
    .sort((a, b) => a - b)
  const n = intervals.length
  const cycle = Math.round(
    (intervals[Math.floor((n - 1) / 2)] + intervals[Math.floor(n / 2)]) / 2 / 86400000,
  )
  if (cycle < 7 || cycle > 120) return null
  return new Date(days[0] + cycle * 86400000).toISOString()
}
async function suggestion(uid: string) {
  const rows =
    await db`select b.id,b.starts_at from uc.bookings b where b.customer=${uid} and b.state='confirmed' and b.attendance='completed'
 and not exists(select from uc.bookings v where v.customer=b.customer and v.state in ('hold','request','review','confirmed') and v.attendance!='completed' and v.ends_at>now())
 order by b.starts_at desc limit 6`
  return { date: returnDate(rows.map((r) => r.starts_at)), id: rows[0]?.id }
}
export async function returnPreference(uid: string | null, b: Input) {
  check(uid)
  if (b.enabled !== undefined) {
    if (z.boolean().parse(b.enabled)) {
      const [saved] =
        await db`insert into uc.return_reminders as r(account) select id from uc.customers where id=${uid}
      on conflict(account) do update set opted_in=coalesce(r.opted_in,now()) returning account`
      check(saved, 'Save your contact details first.', 409)
    } else {
      // Retain the last delivery marker so toggling consent cannot resend the same reminder.
      await db`update uc.return_reminders set opted_in=null where account=${uid}`
    }
  }
  const enabled = !!(
    await db`select from uc.return_reminders where account=${uid} and opted_in is not null`
  ).length
  return { enabled, date: enabled ? (await suggestion(uid)).date : null }
}
export async function deliverReturns(
  send: (mail: { key: string; to: string; text: string; subject: string }) => Promise<void>,
  address: (uid: string) => Promise<string | undefined>,
) {
  let sent = 0,
    failed = 0
  const rows =
    await db`select account from uc.return_reminders where opted_in is not null and (attempted_at is null or attempted_at<now()-interval '12 hours') and exists(select from uc.shop where reservations and not online_paused and not demo) order by attempted_at nulls first,account limit 10`
  for (const { account } of rows) {
    const [claim] =
      await db`update uc.return_reminders set attempted_at=now() where account=${account} and opted_in is not null and (attempted_at is null or attempted_at<now()-interval '12 hours') returning last_visit`
    if (!claim) continue
    const { id, date } = await suggestion(account)
    if (
      !date ||
      id === claim.last_visit ||
      Date.parse(date) > Date.now() + 3 * 86400000 ||
      Date.parse(date) < Date.now() - 7 * 86400000
    )
      continue
    try {
      const to = await address(account)
      if (
        !to ||
        !(
          await db`select from uc.return_reminders where account=${account} and opted_in is not null and exists(select from uc.shop where reservations and not online_paused and not demo)`
        ).length ||
        (await suggestion(account)).id !== id
      )
        continue
      await send({
        key: 'return-' + id,
        to,
        subject: 'Time for your next haircut?',
        text:
          'Your usual haircut date is coming up. Choose a time at ' +
          process.env.APP_ORIGIN +
          '/book or turn off haircut reminders at ' +
          process.env.APP_ORIGIN +
          '/account.',
      })
      await db`update uc.return_reminders set last_visit=${id} where account=${account}`
      sent++
    } catch {
      failed++
    }
  }
  return { sent, failed }
}
export async function verifiedAddress(uid: string) {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await client.auth.admin.getUserById(uid)
  if (error) throw error
  return data.user.email_confirmed_at ? data.user.email : undefined
}
