import { configurationIssues } from './configuration'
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
export async function accessWarnings() {
  const [state] = await db`select
 to_regclass('uc.daily_digest') is null as behind,
 exists(select from pg_class c where c.relnamespace='uc'::regnamespace and c.relkind in ('r','p') and not c.relrowsecurity) as missing_rls,
 exists(select from pg_roles r where r.rolname in ('anon','authenticated') and
  (pg_has_role(r.oid,'urban_runtime','MEMBER') or
    (has_schema_privilege(r.oid,'uc','USAGE') and exists(select from pg_class c where c.relnamespace='uc'::regnamespace and c.relkind in ('r','p') and has_table_privilege(r.oid,c.oid,'SELECT, INSERT, UPDATE, DELETE'))))) as exposed,
 exists(select from pg_roles where rolname='urban_runtime' and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)) as privileged`
  const issues: string[] = []
  if (state.behind) issues.push('Shop database update required.')
  if (state.missing_rls) issues.push('Row security is disabled on a shop table.')
  if (state.exposed) issues.push('Browser roles have direct shop access.')
  if (state.privileged) issues.push('The runtime login has administrative privileges.')
  return issues
}
export async function installation(uid: string | null) {
  check(uid)
  const [s] =
    await db`select demo,current_user='urban_runtime' restricted from uc.shop where exists(select from uc.staff where id=${uid} and active and owner)`
  check(s)
  if (s.demo) return { demo: true, issues: [] as string[] }
  const env = { ...process.env, DATABASE_URL: databaseUrl(process.env) }
  const issues: string[] = [
    ...configurationIssues(process.env),
    ...problems(env),
    ...(await accessWarnings()),
  ]
  if (!s.restricted) issues.push('Switch the site to the urban_runtime database login.')
  return { demo: false, issues: [...issues, ...(await providerChecks(env))] }
}
