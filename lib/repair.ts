export function repair(issue: string) {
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
