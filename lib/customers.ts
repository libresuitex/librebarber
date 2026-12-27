import { dayOf, addDay, normalizePhone } from './model'
import { profile as business } from './business'
import { program, settings, wallets } from './rewards'
import sharp from 'sharp'
import { z } from 'zod'
import { transaction, audit, type Tx, catalogSnapshot, check, type Input } from './db'
import { financialOwner } from './finance'
export type Client = {
  id: string
  name: string
  phone: string
  preference: string
  count: number
  inactive: boolean
  last: string | null
}
export type Directory = Awaited<ReturnType<typeof directory>>
async function ready(t: Tx) {
  check(
    (await t`select to_regclass('uc.club_settings') installed`)[0].installed,
    'Customer tools need the database update. Ask the shop owner to apply pending migrations.',
    503,
  )
}
export async function directory(uid: string | null, b: Input) {
  return catalogSnapshot(async (t) => {
    const shop = await financialOwner(t, uid)
    await ready(t)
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
    const config = await settings(t)
    const inactive = z.boolean().parse(b.inactive ?? false)
    const days = config.rules.inactiveDays
    const rows = await t<
      Client[]
    >`with history as (select c.id,c.name,c.phone,c.preference,count(b.id)::int as count,max(b.starts_at) as last from customers c
left join bookings b on b.customer=c.id and b.attendance='completed' and b.state='confirmed'
where position(lower(${q}) in lower(c.name))>0 or position(${q} in c.phone)>0 or c.phone=${normalizePhone(q) || '!'}
group by c.id), results as (select h.*, (${days}>0 and h.count>=2 and h.last<now()-${days}*interval '1 day' and not exists(select from bookings x where x.customer=h.id and x.starts_at>now() and x.state in ('request','hold','review','confirmed'))) inactive from history h)
select * from results where not ${inactive} or inactive order by last desc nulls last,id limit 31 offset ${page * 30}`
    const [stats] = await t<
      {
        paid: number
        visitors: number
        repeat: number
        members: number
        redemptions: number
        rating: string | null
      }[]
    >`
with totals as (
select b.customer, count(*) filter(where b.state='confirmed' and b.attendance='completed') visits,
sum(coalesce(p.amount,0)-case when c.refund_status='refunded' then c.refund_amount else 0 end+
case when sc.sale is null then coalesce((a.receipt->>'due')::int-(a.receipt->>'tip')::int,0) else 0 end) paid
from bookings b left join staff s on s.id=b.barber left join payments p on p.booking=b.id left join cases c on c.booking=b.id
left join settlements l on l.booking=b.id left join sales a on a.id=l.sale left join sale_corrections sc on sc.sale=a.id
where b.customer is not null group by b.customer)
select coalesce(sum(paid),0)::float8 paid,count(*) filter(where visits>0)::int visitors,count(*) filter(where visits>=2)::int repeat,
(select count(*)::int from members where joined) members,
(select count(*)::int from reward_events e where perk in ('points','stamp','birthday') and not exists(select from sale_corrections sc where sc.sale=e.sale)) redemptions,
(select round(avg(stars),1)::text from visit_feedback) rating from totals`
    return { stats, rows, zone: shop.zone, ...config }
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
      await t`select b.customer from bookings b join staff s on s.id=b.barber where b.id=${z.uuid().parse(b.visit)} and s.active and s.id=${uid} and b.state='confirmed' and b.attendance<>'completed' and b.starts_at<now()+interval '24 hours' and b.ends_at>now()-interval '24 hours' and b.customer is not null`
    check(assigned)
    return { id: assigned.customer as string, viewer: 'barber' as const }
  }
  return { id: uid, viewer: 'self' as const }
}
const haircut = z.object({
  booking: z.uuid(),
  style: z.string().trim().min(1).max(80),
  guard: z.string().trim().max(40),
  length: z.string().trim().max(40),
  instructions: z.string().trim().max(500),
  shared: z.boolean(),
  revision: z.number().int().min(0).optional(),
})
type Cut = z.infer<typeof haircut> & { hasphoto: boolean; starts_at: string }
async function completed(t: Tx, id: string, booking: string) {
  check(
    (
      await t`select 1 from bookings where id=${booking} and customer=${id} and attendance='completed' and state='confirmed'`
    ).length,
  )
}
export type Details = Awaited<ReturnType<typeof details>>
export async function details(uid: string | null, b: Input) {
  const run = async (t: Tx) => {
    const { id, viewer } = await subject(t, uid, b)
    await ready(t)
    const [profile] = await t<Client[]>`select id,name,phone,preference from customers where id=${id}`
    if (b.command === 'contact') {
      check(viewer === 'owner' && profile)
      const v = z
        .object({
          name: z.string().trim().min(1).max(80),
          phone: z.string().trim().max(32).transform(normalizePhone).refine(Boolean),
          preference: z.enum(['Phone', 'Facebook']),
        })
        .parse(b)
      await t`update customers set name=${v.name},phone=${v.phone},preference=${v.preference},updated_at=clock_timestamp() where id=${id}`
      await audit(t, uid, 'Customer contact updated', null, id)
    } else if (b.command === 'passport') {
      check(viewer === 'self')
      const v = haircut.parse(b)
      await completed(t, id, v.booking)
      const [saved] =
        v.revision === undefined
          ? await t`insert into passports(booking,customer,style,guard,length,instructions,shared) values(${v.booking},${id},${v.style},${v.guard},${v.length},${v.instructions},${v.shared}) on conflict do nothing returning booking`
          : await t`update passports set style=${v.style},guard=${v.guard},length=${v.length},instructions=${v.instructions},shared=${v.shared},revision=revision+1 where booking=${v.booking} and customer=${id} and revision=${v.revision} returning booking`
      check(saved, 'Passport changed. Reload your account.', 409)
    } else if (b.command === 'forget') {
      check(viewer === 'self')
      await t`delete from passports where customer=${id} and booking=${z.uuid().parse(b.booking)} and revision=${z.number().int().parse(b.revision)}`
    } else if (b.command === 'photo') {
      check(viewer === 'self')
      const { booking, revision } = z.object({ booking: z.uuid(), revision: z.number().int() }).parse(b)
      let image: string | null = null
      if (b.photo !== null) {
        check(b.consent === true, 'Confirm photo consent.', 422)
        const data = z
          .string()
          .max(500000)
          .regex(/^data:image\/jpeg;base64,\/9j\//)
          .parse(b.photo)
        const bytes = await sharp(Buffer.from(data.split(',')[1], 'base64'), {
          limitInputPixels: 3000000,
        })
          .rotate()
          .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
          .webp()
          .toBuffer()
          .catch(() => null)
        check(bytes, 'Choose a smaller image.', 422)
        image = 'data:image/webp;base64,' + bytes.toString('base64')
      }
      const [updated] =
        await t`update passports set photo=${image},consented=case when ${!!image} then now() else null end,revision=revision+1 where customer=${id} and booking=${booking} and revision=${revision} returning booking`
      check(updated, 'Reload this cut before updating its photo.', 409)
      await audit(t, uid, image ? 'Haircut photo consent recorded' : 'Haircut photo removed', booking)
    } else if (b.command === 'note') {
      check(viewer !== 'self' && uid)
      const body = z.string().trim().max(800).parse(b.body)
      const [updated] =
        b.revision === undefined
          ? await t`insert into client_notes(customer,actor,body) values(${id},${uid},${body}) on conflict do nothing returning revision`
          : await t`update client_notes set actor=${uid},body=${body},revision=revision+1 where customer=${id} and revision=${z.number().int().parse(b.revision)} returning revision`
      check(updated, 'Another staff member changed this note. Refresh first.', 409)
      await audit(t, uid, 'Private service note updated', null, id)
    } else if (b.command === 'feedback') {
      check(viewer === 'self')
      const booking = z.uuid().parse(b.booking)
      await completed(t, id, booking)
      if (b.remove === true)
        await t`delete from visit_feedback where booking=${booking} and customer=${id}`
      else {
        const [saved] =
          await t`insert into visit_feedback(booking,customer,stars,body) values(${booking},${id},${z.number().int().min(1).max(5).parse(b.stars)},${z.string().trim().max(500).parse(b.body)}) on conflict do nothing returning booking`
        check(saved, 'This visit already has a rating.', 409)
      }
    } else if (b.command === 'join') {
      check(viewer === 'self' && profile, 'Save your contact details first.', 409)
      const joined = z.boolean().parse(b.joined)
      check(!joined || (await settings(t)).rules.enabled)
      await t`insert into members(customer,joined) values(${id},${joined}) on conflict(customer) do update set joined=excluded.joined`
    } else if (b.command === 'birthday') {
      check(viewer === 'self')
      const date = z.string().trim().parse(b.date)
      if (date) z.iso.date().parse('2000-' + date)
      const [saved] =
        await t`update members set birthday=${date || null} where customer=${id} and (joined or ${!date}) returning customer`
      check(saved)
    } else if (b.command === 'refer') {
      check(viewer === 'self' && (await settings(t)).rules.referral)
      const [matched] =
        await t`update members m set referred_by=s.customer from members s where m.customer=${id} and m.joined and m.referred_by is null and s.customer<>m.customer and s.code=${z.uuid().parse(b.code)} and s.joined
and exists(select from bookings b join settlements l on l.booking=b.id where b.customer=s.customer)
and not exists(select from bookings b join settlements l on l.booking=b.id where b.customer=m.customer)
returning m.customer`
      check(matched, 'Use a different member’s active code before your first checkout.', 409)
    } else if (b.command === 'remind') {
      check(viewer === 'self' && profile)
      await t`insert into members(customer,reminders) values(${id},${z.boolean().parse(b.on)}) on conflict(customer) do update set reminders=excluded.reminders`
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
    const cuts = await t<
      Cut[]
    >`select photo is not null hasphoto,(select starts_at from bookings where id=booking) starts_at,booking,style,guard,length,instructions,shared,revision from passports where customer=${id} and (shared or ${viewer === 'self'}) order by (select starts_at from bookings where id=booking) desc`
    const [note] =
      viewer === 'self'
        ? []
        : await t<
            { body: string; revision: number }[]
          >`select body,revision from client_notes where customer=${id}`
    const feedback =
      viewer === 'barber'
        ? []
        : await t<
            { booking: string; body: string; stars: number }[]
          >`select booking,stars,body from visit_feedback where customer=${id}`
    const { rules } = await settings(t)
    const [wallet] = viewer === 'barber' ? [] : await wallets(t, [id])
    const [invite] =
      viewer === 'self' && wallet && rules.referral
        ? await t<
            { code: string; canrefer: boolean }[]
          >`select case when paid then code::text else '' end code,not paid and referred_by is null canrefer from members cross join lateral(select exists(select from bookings b join settlements l on l.booking=b.id where b.customer=${id}) paid) x where customer=${id}`
        : []

    const reminders =
      viewer === 'self' && !!(await t`select reminders from members where customer=${id}`)[0]?.reminders
    const recent = visits
      .filter((v) => v.state === 'confirmed' && v.attendance === 'completed')
      .slice(0, 6)
    let reminder = null
    if (
      reminders &&
      recent.length >= 2 &&
      !visits.some(
        (v) =>
          Date.parse(v.starts_at) > Date.now() &&
          ['request', 'hold', 'review', 'confirmed'].includes(v.state),
      )
    ) {
      const zone = business((await t`select profile from shop where id=1`)[0].profile).zone
      const last = recent[0]
      const gap = Math.round(
        (Date.parse(last.starts_at) - Date.parse(recent[recent.length - 1].starts_at)) /
          86400000 /
          (recent.length - 1),
      )
      const day = addDay(dayOf(last.starts_at, zone), Math.max(7, Math.min(90, gap)))
      reminder = { day, due: day <= dayOf(Date.now(), zone), service: last.service, barber: last.barber }
    }
    return {
      viewer,
      reminders,
      reminder,
      hasProfile: !!profile,
      invite,
      tier:
        wallet && rules.tiersEnabled
          ? rules.tiers.filter((x) => x.min <= wallet.visits).at(-1)?.name
          : null,
      birthday: viewer === 'self' ? wallet?.birthday : undefined,
      wallet: wallet
        ? { points: wallet.points, stamps: wallet.stamps, visits: wallet.visits }
        : undefined,
      rules,
      feedback,
      note,
      cuts,
      visits,
      spent: visits.reduce((n, v) => n + v.paid, 0),
    }
  }
  return b.command ? transaction(run) : catalogSnapshot(run)
}

export async function cutPhoto(uid: string | null, b: Input) {
  return catalogSnapshot(async (t) => {
    const { id, viewer } = await subject(t, uid, b)
    const [row] =
      await t`select photo from passports where booking=${z.uuid().parse(b.booking)} and customer=${id} and (shared or ${viewer === 'self'})`
    check(row?.photo)
    return { photo: row.photo as string }
  })
}

export async function configureClub(uid: string | null, b: Input) {
  return transaction(async (t) => {
    await financialOwner(t, uid)
    const rules = program.parse(b.rules)
    check(
      rules.tiers.every((v, i) => (i ? v.min > rules.tiers[i - 1].min : v.min === 0)) &&
        new Set(rules.tiers.map((v) => v.name.toLowerCase())).size === 4,
      'Use four distinct names and increasing visit counts starting at zero.',
      422,
    )
    const [row] =
      await t`update club_settings set rules=${t.json(rules)},revision=revision+1 where id=1 and revision=${z.number().int().parse(b.revision)} returning revision`
    check(row, 'Settings changed. Refresh before saving.', 409)
    await audit(t, uid, 'Customer rewards configured')
    return {}
  })
}
