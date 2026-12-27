import { check, db } from './db'
import { databaseUrl } from './database-url'
import { problems } from '../scripts/hosting.mjs'

export async function providerChecks(env: NodeJS.ProcessEnv, request = fetch) {
  const origin = env.SUPABASE_URL
  if (!origin || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY)
    return ['Missing Supabase settings.']
  try {
    const url = new URL(origin)
    if (
      url.origin !== origin ||
      (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
    )
      return ['Check SUPABASE_URL.']
    const tasks = [
      ['Email sign-in', '/auth/v1/settings', env.SUPABASE_ANON_KEY],
      ['Administrator key', '/auth/v1/admin/users?page=1&per_page=1', env.SUPABASE_SERVICE_ROLE_KEY],
      ['Private GCash storage', '/storage/v1/bucket/merchant-private', env.SUPABASE_SERVICE_ROLE_KEY],
    ] as const
    const errors = await Promise.all(
      tasks.map(async ([name, path, key], i) => {
        try {
          const r = await request(origin + path, {
            headers: {
              apikey: key,
              ...(key.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + key }),
            },
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
            cache: 'no-store',
          })
          if (!r.ok) throw Error()
          const result = await r.json()
          if (
            (i === 0 && result.external?.email !== true) ||
            (i === 1 && !Array.isArray(result.users)) ||
            (i === 2 && result.public !== false)
          )
            throw Error()
          return ''
        } catch {
          return name + ' could not be verified.'
        }
      }),
    )
    return errors.filter(Boolean)
  } catch {
    return ['Check SUPABASE_URL.']
  }
}
export async function installation(uid: string | null) {
  check(uid)
  const [s] =
    await db`select demo,current_user='urban_runtime' restricted from uc.shop where exists(select from uc.staff where id=${uid} and active and owner)`
  check(s)
  if (s.demo) return { demo: true, issues: [] as string[] }
  const env = { ...process.env, DATABASE_URL: databaseUrl(process.env) }
  const issues: string[] = problems(env)
  if (!s.restricted) issues.push('Switch the site to the urban_runtime database login.')
  return { demo: false, issues: [...issues, ...(await providerChecks(env))] }
}
