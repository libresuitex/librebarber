import { transaction, daySchema, audit, check, type Input } from './db'
import { ownerOnly } from './admin'
import { addDay, dayOf } from './model'

export async function interrupt(uid: string | null, b: Input) {
  return transaction(async (t) => {
    const p = await ownerOnly(t, uid)
    const day = daySchema.parse(b.day),
      today = dayOf(p.now, p.shop.profile.zone)
    check(
      day >= today && day <= addDay(today, 60) && typeof b.pause === 'boolean',
      'Choose a date within 60 days.',
      422,
    )
    const key = day + ' shop'
    check(p.pauses?.includes(key) !== b.pause, 'Schedule changed. Refresh before continuing.', 409)
    await audit(t, uid, 'Pause ' + key, null, b.pause ? 'Paused' : 'Resumed')
    return {}
  })
}
