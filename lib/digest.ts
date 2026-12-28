import { z } from 'zod'
import { db, audit, transaction } from './db'
import { profile } from './business'
import { addDay, dayOf, money } from './model'
import { financialOwner, finance } from './finance'

export async function setDigest(uid: string | null, value: unknown) {
  const enabled = z.boolean().parse(value)
  return transaction(async (t) => {
    await financialOwner(t, uid)
    await t`insert into daily_digest(account,enabled) values(${uid},${enabled}) on conflict(account) do update set enabled=excluded.enabled`
    await audit(t, uid, enabled ? 'Daily summary enabled' : 'Daily summary disabled')
    return { enabled }
  })
}
// Send only after a complete shop day, using the same totals as Reports.
export async function sendDigests(
  send: (mail: { to: string; key: string; subject: string; text: string }) => Promise<void>,
  address: (uid: string) => Promise<string | undefined>,
) {
  let sent = 0,
    failed = 0
  const [shop] = await db`select profile from uc.shop where not demo`
  if (!shop) return { sent, failed }
  const business = profile(shop.profile)
  const day = addDay(dayOf(Date.now(), business.zone), -1)
  const owners =
    await db`update uc.daily_digest d set attempted_at=now() from uc.staff s where s.id=d.account and s.active and s.owner and d.enabled and (d.last_day is null or d.last_day<${day}) and (d.attempted_at is null or d.attempted_at<now()-interval '30 minutes') returning d.account`
  for (const { account } of owners) {
    try {
      const to = await address(account)
      if (!to) throw Error('No verified address')
      const r = await finance(account, { day })
      const [eligible] =
        await db`select 1 from uc.daily_digest d join uc.staff s on s.id=d.account where d.account=${account} and d.enabled and s.active and s.owner`
      if (!eligible) continue
      const fil = business.language === 'fil'
      const text = [
        day,
        (fil ? 'Natapos na gupit' : 'Completed cuts') + ' · ' + r.count,
        (fil ? 'Netong benta' : 'Net sales') + ' · ' + money(r.net, r.currency),
        (fil ? 'Naitalang gastos' : 'Recorded expenses') + ' · ' + money(r.spend, r.currency),
        (fil ? 'Hindi sumipot' : 'Missed visits') +
          ' · ' +
          (r.losses.find((x) => x.state === 'no-show')?.count ?? 0),
      ].join('\n')
      await send({
        to,
        key: 'daily-' + account + '-' + day,
        subject: (fil ? 'Ulat sa araw' : 'Daily shop summary') + ' · ' + day,
        text,
      })
      await db`update uc.daily_digest set last_day=${day} where account=${account}`
      sent++
    } catch {
      failed++
    }
  }
  return { sent, failed }
}
