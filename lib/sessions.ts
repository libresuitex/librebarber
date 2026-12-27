import { cookies, headers } from 'next/headers'
import { db, digest, randomToken, check, demo, uuid, type Input } from './db'
export async function currentSession() {
  const token = (await cookies()).get(demo() ? 'uc_access' : 'uc_browser')?.value
  return token ? digest(token) : null
}
export async function newSession(uid: string) {
  const agent = (await headers()).get('user-agent') || ''
  const device = /Android|iPhone|iPad|Windows|Macintosh|Linux/.exec(agent)?.[0] || 'Browser'
  const token = randomToken()
  await db`insert into uc.sessions(digest,user_id,expires,device) values(${digest(token)},${uid},now()+interval '30 days',${device})`
  return token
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
