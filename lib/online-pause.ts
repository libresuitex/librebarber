import { audit, check, transaction, type Input } from './db'
export async function onlinePause(uid: string | null, b: Input) {
  return transaction(async (t) => {
    check(uid && (await t`select from staff where active and owner and id=${uid}`).length)
    check(typeof b.pause === 'boolean')
    const rows =
      await t`update shop set online_paused=${b.pause} where online_paused<>${b.pause} returning online_paused`
    if (rows.length) await audit(t, uid, b.pause ? 'Online intake paused' : 'Online pause lifted')
    return { paused: b.pause }
  })
}
