import { z } from 'zod'
import { check, type Tx } from './db'
const count = z.number().int().min(0).max(100000)
export const program = z.object({
  enabled: z.boolean().default(false),
  inactiveDays: count.default(60),
  referral: count.default(0),
  birthdayValue: count.default(0),
  tiersEnabled: z.boolean().default(false),
  tiers: z
    .array(z.object({ name: z.string().trim().min(1).max(36), min: count }))
    .length(4)
    .default(['Regular', 'Silver', 'Gold', 'VIP'].map((name, i) => ({ name, min: [0, 5, 10, 20][i] }))),
  stampsNeeded: count.default(0),
  earn: count.default(10),
  threshold: count.min(1).default(100),
  value: count.default(50),
})
export type Rules = z.infer<typeof program>
export async function settings(t: Tx) {
  const [s] = await t`select rules,revision from club_settings where id=1`
  return { rules: program.parse(s.rules), revision: s.revision as number }
}
export async function wallets(t: Tx, ids: string[]) {
  if (!ids.length) return []
  return t<
    {
      customer: string
      birthday: string | null
      years: number[]
      points: number
      stamps: number
      visits: number
    }[]
  >`
select m.customer,m.birthday,array_remove(array_agg(e.birthday_year),null) years,coalesce(sum(e.points),0)::int points,coalesce(sum(e.stamps),0)::int stamps,
count(e.sale) filter(where e.perk<>'referral')::int visits
from members m left join reward_events e on e.customer=m.customer and not exists(select from sale_corrections c where c.sale=e.sale)
where m.joined and m.customer in ${t(ids)} group by m.customer`
}
type Wallet = Awaited<ReturnType<typeof wallets>>[number]
type Offer = { key: string; label: string; amount: number }
function offers(w: Wallet, r: Rules, due: number, today: string) {
  const list: Offer[] = []
  if (due <= 0) return list
  if (
    r.birthdayValue &&
    w.birthday?.slice(0, 2) === today.slice(5, 7) &&
    !w.years.includes(Number(today.slice(0, 4)))
  )
    list.push({ key: 'birthday', label: 'Birthday month', amount: Math.min(due, r.birthdayValue * 100) })
  if (r.stampsNeeded && w.stamps >= r.stampsNeeded)
    list.push({ key: 'stamp', label: 'Stamp card · remaining service balance', amount: due })
  if (w.points >= r.threshold && r.value)
    list.push({ key: 'points', label: r.threshold + ' points', amount: Math.min(due, r.value * 100) })
  return list
}
export async function rewards(
  t: Tx,
  visits: { id: string; customer: string | null; price: number; credit: number }[],
  today: string,
) {
  const result = new Map<string, { customer: string; year: number; options: Offer[]; rules: Rules }>()
  if (!visits.length || !(await t`select to_regclass('uc.club_settings') installed`)[0].installed)
    return result
  const { rules } = await settings(t)
  if (!rules.enabled) return result
  const accounts = await wallets(
    t,
    visits.flatMap((v) => (v.customer ? [v.customer] : [])),
  )
  const index = new Map(accounts.map((w) => [w.customer, w]))
  for (const v of visits) {
    const w = v.customer && index.get(v.customer)
    if (w)
      result.set(v.id, {
        customer: w.customer,
        year: Number(today.slice(0, 4)),
        options: offers(w, rules, v.price - v.credit, today),
        rules,
      })
  }
  return result
}
export async function award(
  t: Tx,
  sale: string,
  member: { year: number; customer: string; rules: Rules },
  perk: string,
  paid: number,
) {
  const { customer, rules } = member
  const earned = paid > 0 && !perk
  const points = earned ? rules.earn : perk === 'points' ? -rules.threshold : 0
  const stamps = earned && rules.stampsNeeded ? 1 : perk === 'stamp' ? -rules.stampsNeeded : 0
  check(Number.isSafeInteger(points))
  await t`insert into reward_events(sale,customer,points,stamps,perk,birthday_year) values(${sale},${customer},${points},${stamps},${perk},${perk === 'birthday' ? member.year : null})`
  if (earned && rules.referral)
    await t`insert into reward_events(sale,customer,points,stamps,perk)
select ${sale},s.customer,${rules.referral},0,'referral' from members m join members s on s.customer=m.referred_by
where m.customer=${customer} and s.joined and not exists(select from bookings b join settlements l on l.booking=b.id where b.customer=m.customer)`
}
