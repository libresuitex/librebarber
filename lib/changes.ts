import { db, check, digest, type Tx } from './db'
// One indexed read. Never send staff details or the underlying audit counter.
export async function changes(uid: string | null, t: Tx | typeof db = db) {
  check(uid)
  const [row] =
    await t`select (select max(id) from uc.audit) as cursor from uc.staff where id=${uid} and active`
  check(row)
  return digest(uid + ':' + String(row.cursor))
}
