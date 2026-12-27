import { timingSafeEqual } from 'node:crypto'
import { audit, check, live, type Tx } from './db'

// Only call inside transaction(), which shares the first-owner lock with the CLI and SQL installers.
// The account must come from a fresh provider password sign-in, never from request fields.
export async function registerFirstOwner(
  t: Tx,
  user: { id: string; email?: string; email_confirmed_at?: string },
  code: unknown,
) {
  const expected = process.env.OWNER_SETUP_CODE
  const valid = (value: unknown): value is string =>
    typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
  check(
    live() && user.email && user.email_confirmed_at,
    'Confirm your shop email before setting up the owner.',
  )
  check(
    valid(expected) && valid(code) && timingSafeEqual(Buffer.from(code), Buffer.from(expected)),
    'Check the owner code you saved in Step 6. Use staff sign-in if you already set up the shop.',
  )
  const [fresh] = await t`
    select id from shop where id=1 and demo=false and revision=0 and reservations=false
    and not exists(select from staff)
    and not exists(select from audit where action='First owner bootstrap')
    for update`
  check(fresh, 'This shop already has staff or has been set up. Use staff sign-in.')
  await t`insert into staff(id,name,owner,barber) values(${user.id},'Owner',true,false)`
  await audit(t, user.id, 'First owner bootstrap')
}
