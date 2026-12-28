# Protect a shop

## Before updating a hosted shop

1. Back up the current version. Keep the matching code, private files, Supabase Auth identities and original `SESSION_SECRET` securely. Store the secret separately from snapshots. Authenticator accounts need it after recovery.
2. Apply only pending migrations using the [same method you used to install](self-hosting.md#backup-and-recovery). Update dependencies and rebuild. Hosted users must sign in again.
3. Test sign-in and a booking in a private test copy before reopening. The local demo applies pending migrations on startup.

## Protect your sign-in

Open **Calendar → Account security** for staff or **My account → Account security** for customers.

1. Enter your current password and choose **Set up authenticator**.
2. In your authenticator app, add a time-based account with the private setup key. Enter its six-digit code in LibreBarber.
3. Select **Enable two-step sign-in**. Save the recovery key in a private password manager. Enabling this signs out your other devices.

Use a fresh code at sign-in and after password recovery. If you lose your phone, use the recovery key once in the code field. This turns off two-step sign-in. Set it up again.

**Sign out device** ends that browser’s access to LibreBarber. The device label comes from its browser. Manage external provider sessions separately.

## Keep the desk open

- **Calendar → Online booking controls** pauses new website bookings and waitlist entries. Walk-ins, existing visits and payments continue. Lift the pause to return to your normal settings.
- **Settings → System health** shows recorded errors, failed reminders and backup warnings. Retry an eligible email once. The provider accepting an email does not guarantee inbox delivery.
- **Clean up temporary records** previews expired sessions, overdue holds and old logs. Confirm to run normal expiry and clear stale temporary records. Reservation and payment history stays on file.
- **Settings → Troubleshoot a shop problem** opens the help page. You can also open `/help` directly.

If a booking reply is lost, reload the same tab and select **Check booking status** within 30 minutes. This reads the original result without making a new reservation. If you cannot find it, check My bookings or contact the shop before trying again.

## Customer privacy

Customers can request a copy or account deletion under **My data and privacy**. Owners review these under **Settings → Privacy requests**. Confirm identity privately and handle the request with your hosting and sign-in providers. **Mark handled** records your response. It does not delete records or send files.

## Schedule backups

For installations using LibreBarber’s operator tools, run `npm run backup:schedule` from the shop folder on a trusted, always-on computer with operator access. It runs immediately and every 24 hours while running. Set `BACKUP_HOURS` (1–24) and `BACKUP_KEEP` (2–365) in the operator environment to change the interval and number of scheduled copies. The default is 14 copies. Manual snapshots are kept separately.

For an existing task scheduler use `npm run backup:schedule -- --once` instead. Check the job logs and keep encrypted off-machine copies. This process is separate from the website. On a serverless host, use a separate operator machine or your provider’s backup service.

For recovery, follow the [empty database preparation steps](self-hosting.md#backup-and-recovery). Run `npm run restore:guide` to select a snapshot and confirm the destination. Verify the restored counts, recover Auth and private images separately and test the restored shop before switching over.

## Scheduled restore checks

Run the scheduler as an ordinary user on a trusted computer with the optional embedded PostgreSQL package installed. Keep enough local disk space for the snapshot and an additional temporary database. The machine must allow PostgreSQL to start on a local port.

Each scheduled backup is loaded into a new local cluster. LibreBarber checks the restored tables and private image files before writing `verified.json` in the snapshot folder. A failure stops rotation and marks the backup cycle as failed. Check the operator log, permissions and free space before retrying. Keep failed snapshots private and review disk use.

A manual `npm run backup` creates a snapshot only. Back up Supabase Auth separately. Test identity recovery, image access and owner sign-in in an isolated project before reopening a restored shop.
