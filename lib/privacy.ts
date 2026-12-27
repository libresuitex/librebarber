import { z } from 'zod'
import { transaction, check, uuid, audit, type Input } from './db'
export async function privacy(uid: string | null, b: Input) {
  check(uid)
  return transaction(async (t) => {
    if (b.owner === true) {
      check((await t`select from staff where id=${uid} and active and owner`).length)
      if (b.complete) {
        const [row] =
          await t`update privacy_requests set reviewed=now(),reviewer=${uid} where id=${uuid.parse(b.complete)} and reviewed is null returning id`
        check(row, 'Request already handled. Refresh the list.', 409)
        await audit(t, uid, 'Privacy request handled', null, row.id)
      }
      return t`select r.id,r.kind,r.created,c.name,c.phone,r.requester from privacy_requests r left join customers c on c.id=r.requester where reviewed is null order by created limit 50`
    }
    if (b.kind) {
      if (b.kind === 'delete') await t`delete from return_reminders where account=${uid}`
      const kind = z.enum(['copy', 'delete']).parse(b.kind)
      await t`insert into privacy_requests(requester,kind) values(${uid},${kind}) on conflict do nothing`
    }
    return t`select id,kind,created,reviewed from privacy_requests where requester=${uid} order by created desc limit 10`
  })
}
