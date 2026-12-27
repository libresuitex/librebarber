import { check, db, type Tx } from './db'
import { profile } from './business'

// Read permissions and report data in the same snapshot, without holding the scheduler lock.
export async function financialOwner(t: Tx, uid: string | null) {
  check(uid)
  const [row] =
    await t`select profile from uc.shop where id=1 and exists(select from uc.staff where id=${uid} and active and owner)`
  check(row)
  return profile(row.profile)
}
export async function finance(uid: string | null) {
  return db.begin('isolation level repeatable read read only', async (tx) => {
    const t = tx as unknown as Tx
    const shop = await financialOwner(t, uid)
    return { currency: shop.currency }
  })
}
