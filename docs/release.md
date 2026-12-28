# Preparing LibreBarber 1.0

This is an unreleased candidate. The source archive contains the web application. Hosting, database access and email delivery are separate.

## What to try

- Set up a fictional shop. Test booking, customer changes, deposits, a walk-in and shift closing.
- Open Calendar → Today’s briefing. Check checkout sales separately from booked prices. Compare staffing with the next seven days.
- Open Settings → System health → Release readiness. Run Installation doctor. A demo cannot confirm a hosted installation.

## Before publishing

Record the exact commit, date, tester and result for each check. Keep evidence private. Repeat affected tests after a change.

| Check           | Required evidence                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Source          | Run `npm ci` and `npm run check:source` from a clean Git checkout. Review the archive contents and license.                                                        |
| Automated tests | CI and Self-hosting workflows pass at the same commit, including migrations, recovery, browser tests and device emulation.                                         |
| Owner trial     | An independent owner follows the [pilot guide](shop-pilot.md) without coaching and completes a shift. Record timing, issues and retests.                           |
| Phones          | Use [the device worksheet](mobile.md) on a physical Android phone and iPhone. Check installation, camera, reminders, booking and reconnect.                        |
| Recovery        | Restore an isolated hosted copy with Auth identities and private files. Verify login, balances and appointments using the [recovery guide](reliability.md).        |
| Hosting         | Verify production branch settings and disable unintended publishing before integrating changes. Confirm that the reviewed commit is the source users will receive. |

Stop on any unresolved booking, privacy, payment or recovery failure. Record fixes and repeat the checks. Only publish with explicit approval after review.

## Upgrade and rollback

No new database migrations in Phases 18 through 20. Older installations must follow the [upgrade instructions](self-hosting.md) and apply prior migrations. Save a verified backup, original application commit and private host configuration first. Keep live switches off while testing. Do not run the fresh installer against an existing shop.

If validation fails, pause intake. Revert the application to the last compatible commit. For database changes, restore into an empty isolated destination, reconcile activity since the snapshot and verify recovery before switching traffic. Keep the original database intact.

## Update manager metadata

- After changing migrations or the development version, run `node scripts/release-info.mjs --development`. Commit `lib/release-info.json` with those changes. Never rewrite applied migrations.
- For an approved stable release, match the package and lockfile versions, run `node scripts/release-info.mjs --stable` and commit the metadata before final testing. Run `npm run check:source`. This generates no tag or release.
- Use an immutable tag such as `v1.0.0` on that tested commit. Include changes, fixes, migration instructions and rollback compatibility in the release notes. Confirm the public release points at the tested commit. Return the next development build to development metadata.
- Test the [owner guide](updates.md) from the previous version. The manager reads GitHub’s latest published stable release, checks the tag commit and compares migration names and checksums. It only suggests fork sync when main matches that commit and there are no new database files.
