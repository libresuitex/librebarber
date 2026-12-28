// Only return fixed labels. Host values and credentials must never reach diagnostics.
export function configurationIssues(env: Readonly<Record<string, string | undefined>>) {
  const issues: string[] = []
  if (
    env.SUPABASE_ANON_KEY?.startsWith('sb_secret_') ||
    env.SUPABASE_SERVICE_ROLE_KEY?.startsWith('sb_publishable_')
  )
    issues.push('Supabase keys are in the wrong fields.')
  if (!env.DATABASE_URL) {
    if (!/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(env.SUPABASE_POOLER_HOST ?? ''))
      issues.push('Check SUPABASE_POOLER_HOST.')
    if (!/^[a-f0-9]{64}$/.test(env.APP_DATABASE_PASSWORD ?? ''))
      issues.push('Check APP_DATABASE_PASSWORD.')
  } else {
    try {
      const url = new URL(env.DATABASE_URL)
      if (
        url.hostname.endsWith('.pooler.supabase.com') &&
        env.SUPABASE_URL !== 'https://' + url.username.split('.')[1] + '.supabase.co'
      )
        issues.push('Database and Supabase project differ.')
    } catch {
      issues.push('Check DATABASE_URL.')
    }
  }
  for (const name of ['ALLOW_LIVE_RESERVATIONS', 'ALLOW_LIVE_GCASH', 'REMINDERS_ENABLED']) {
    if (env[name] !== undefined && !['true', 'false'].includes(env[name]!))
      issues.push('Use true or false for ' + name + '.')
  }
  return issues
}
