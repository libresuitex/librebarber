// The hosted guide sends the three values separately so the password never visits the docs site.
type DatabaseSettings = Readonly<Record<string, string | undefined>>
export function databaseUrl(env: DatabaseSettings) {
  if (env.DATABASE_URL) return env.DATABASE_URL
  const project = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(env.SUPABASE_URL || '')
  const host = env.SUPABASE_POOLER_HOST
  const password = env.APP_DATABASE_PASSWORD
  if (
    !project ||
    !host ||
    !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host) ||
    !password ||
    !/^[0-9a-f]{64}$/.test(password)
  )
    return undefined
  return `postgresql://urban_runtime.${project[1]}:${password}@${host}:6543/postgres?sslmode=require`
}
