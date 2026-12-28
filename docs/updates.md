# Update LibreBarber

Sign in as the owner. Open **Settings → System health → Update manager**.

- **No public release found** means you can keep using this build. A development build is work in progress.
- **Update available** means you can read **What changed** and choose a quiet time. Your site stays as it is until you publish through your host.
- **Update check unavailable** means try **Check again** later. The demo skips live checks.

## Backup

1. Save the current working version in your host’s deploy history. Keep your hosting settings and any code edits in a private place.
2. Finish open payments. Pause bookings and ask staff to stop editing while you take a fresh backup.
3. Save the database, sign-in accounts and private files. If someone manages your hosting, ask them to [restore a copy privately](self-hosting.md#backup-and-recovery). A recent snapshot in the app alone cannot confirm all three are safe.
4. On that copy, check sign-in, a future booking, your logo and a service price. Only then tick the backup box in **Plan my update**. If you resume taking bookings, repeat the backup before switching versions.

**Never run the new shop setup SQL on an existing shop.** Keep the same live database, file storage and hosting settings. Never send passwords or backup files with your update plan.

## Choose the right path

**Netlify with an unchanged GitHub fork** works when you only customized the shop through Settings, the release matches the main branch and there are no new database files.

1. In Netlify, open **Deploys → Lock to stop auto publishing**. Confirm the site is locked before syncing. [Netlify publishing controls](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/)
2. Open your own repository on GitHub. On the production branch (normally main), select **Sync fork → Update branch**. Stop if there is a conflict. Never discard edits. [GitHub fork instructions](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/syncing-a-fork)
3. Open the new build in Netlify. Compare the full commit ID to the one in the manager. If it differs, leave the working site locked and use the plan below.
4. Test privately with a separate database and email delivery off. When satisfied, choose **Publish Deploy** for the matching build. Keep automatic publishing locked if you want to approve future changes manually.

**Custom code, another host, database changes or unsure?** Select **Download update plan** before pausing the shop. Share the text file with your hosting helper. It lists the exact release and new database files without shop records or credentials. Review custom edits on a separate branch and [check the actual database history](self-hosting.md#upgrade-a-tracked-shop) using the original migration method. The manager compares the two builds. It cannot inspect your fork or certify a backup.

## Before reopening

Reload Settings on the same device. Run **Installation doctor**. Confirm staff sign-in, branding, service prices and upcoming bookings. Test booking on the private copy.

**Something wrong?** Keep bookings and staff edits paused. If the database is compatible, use the last working deploy. If the database changed, have your host restore the old version and backup together in isolation. Reconcile any newer bookings and payments before switching back. Never restore over a live shop.
