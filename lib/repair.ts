export function repair(issue: string) {
  if (issue === 'Shop database update required.')
    return 'Back up the shop. Apply pending migrations through 20270104000100_daily_digest.sql. Keep the existing database.'
  if (issue.includes('SUPABASE_POOLER_HOST'))
    return 'Copy only the host from the transaction pooler on port 6543. Leave out the port and password.'
  if (issue.includes('APP_DATABASE_PASSWORD'))
    return 'Use all 64 characters of app_password saved during setup. Keep the original login.'
  if (issue.includes('wrong fields'))
    return 'Put the publishable key in SUPABASE_ANON_KEY and the secret key in SUPABASE_SERVICE_ROLE_KEY.'
  if (issue.includes('project differ'))
    return 'Compare the project in the pooler username with SUPABASE_URL. Verify the intended shop before changing either.'
  if (/Row security|Browser roles|administrative privileges/i.test(issue))
    return 'Pause bookings. Ask the database operator to compare permissions with the tracked migrations. Remove unexpected grants and rerun these checks before reopening.'
  if (/origin|APP_ORIGIN/i.test(issue))
    return 'Open the correct shop address. In your host settings, set APP_ORIGIN to that exact address including https:// and remove the final slash. Restart the site.'
  if (/storage/i.test(issue))
    return 'In Supabase Storage, check that merchant-private exists and is private. Verify the service key belongs to this project.'
  if (/sign-in|SUPABASE|administrator key/i.test(issue))
    return 'Use one Supabase project for the project URL and both keys. Check that Email is enabled in Authentication. Save the host settings and restart.'
  if (/database|urban_runtime|TLS|connection and retry/i.test(issue))
    return 'Check the database is running. Verify the app login, pooler host and encrypted connection in the host settings. Keep the existing database and password.'
  if (/secret/i.test(issue))
    return 'Check the named setting in the host’s private variables. Use separate random values for each secret. Changing session credentials signs users out.'
  return 'Correct this setting in your host, save it and restart the site. Then run the checks again.'
}
