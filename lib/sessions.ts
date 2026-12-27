import { cookies, headers } from 'next/headers'
import { db, digest, randomToken, check, demo, uuid, transaction, type Input } from './db'
export async function currentSession() {
  const token = (await cookies()).get(demo() ? 'uc_access' : 'uc_browser')?.value
  return token ? digest(token) : null
}
export async function newSession(uid: string) {
  const agent = (await headers()).get('user-agent') || ''
  const device = /Android|iPhone|iPad|Windows|Macintosh|Linux/.exec(agent)?.[0] || 'Browser'
  const token = randomToken()
  return transaction(async (t) => {
    const pending = !!(await t`select from authenticators where user_id=${uid}`).length
    await t`insert into sessions(digest,user_id,expires,device,pending) values(${digest(token)},${uid},now()+case when ${pending} then interval '5 minutes' else interval '30 days' end,${device},${pending})`
    return { token, pending }
  })
}
export async function sessions(uid: string | null, b: Input) {
  const id = await currentSession()
  check(uid && id)
  if (b.end)
    await db`delete from uc.sessions where user_id=${uid} and handle=${uuid.parse(b.end)} and digest<>${id}`
  return await db<
    { handle: string; device: string; created: string; current: boolean }[]
  >`select handle, device, created, digest=${id} as current from uc.sessions where user_id=${uid} and expires>now() order by created desc`
}
