# Changelog

[Full commit history](https://github.com/libresuitex/librebarber/commits/main/) · [Published releases](https://github.com/libresuitex/librebarber/releases)

## Unreleased

The project has no published release yet. Use a commit SHA to identify the code you tested.

### Guided shop updates

- Owners can [review stable releases](docs/updates.md), check the backup status and download an update plan. Custom code and database changes have a separate review path.
- Development builds can detect the first stable release with the same version number. Missing or inconsistent migration history blocks the guided update.

### Release preparation · Phase 20

- Added a [release checklist](docs/release.md) for a fresh install, upgrades, rollback and independent trial evidence. There is no published 1.0 release.
- The source check validates tracked filenames, local documentation links and the installer migration list. CI runs the device suite with Chromium, WebKit and Firefox.

### Quality and reliability · Phase 19

- Production pages limit browser connections to the shop origin and block embedded objects. Tests check private response headers and owner permissions.
- Database suites check that their connection points to the disposable test database before writing. The backup rehearsal uses a separate empty restore target.

### Shop planning and readiness · Phase 18

- Calendar now lets owners pin tools and review opening issues, weekly checkout sales and seven days of staffing estimates. Forecasts require three matching weekdays with completed visits.
- Weekly suggestions prefer gaps between cuts. Customers can see a delay notice or queue estimate on their open ticket. These notices do not send messages or move appointments.
- Data saver reduces background polling. System health includes recovery instructions and a readiness review. Automated simulations cover 90 trading days.

### Shop trials and daily work · Phase 17

- Owners can switch Calendar to **Essentials only**. Front desks can use **Express desk** for ticket numbers, arrivals and bill review. Barbers see their current guest under **My chair**.
- Closing shows the next task and flags differences in counted cash. A lost stock update reply prompts a stock check before another adjustment.
- Open [the pilot guide](docs/shop-pilot.md) for staff practice, timed tasks and feedback review. The kiosk uses larger controls on tablets.
- Automated checks cover a fresh database, a crowded queue, interrupted requests and mobile browsers. Physical devices and independent shop owners still need a separate trial.

### Shop readiness and operations · Phase 16

- Resume installation on the same browser. The owner setup checklist now includes hosting checks and instructions for correcting connection problems. The companion guide includes 40 migrations and two new screenshots.
- In Calendar, compare scheduled barber minutes with demand on recent matching weekdays. Inventory estimates stock coverage from 28 full days of use and sales.
- In Reports, compare the previous period, review returning customers and check missing payments, missed appointments and discounts of 25% or more. These are prompts for review. They never change a booking or charge.
- Scheduled backups run a temporary PostgreSQL restore before rotating older copies. [Check the operator requirements](docs/reliability.md#scheduled-restore-checks). A separate recovery exercise combines a test owner login, private image and restored shop.
- Keyboard navigation, text wrapping and loading of staff tools have improved. The database suite now includes a [30 day shop simulation](docs/shop-pilot.md#automated-month).

### First shift and owner reports · Phase 15

- New shops can start from the Netlify link and open `/install`. Download the database script and generate settings offline. For an existing shop, back up and apply pending migrations through `20270104000100_daily_digest.sql` instead.
- Start the guided tour from Calendar. Search help in English or Filipino. Filipino reports include translated exports.
- Guests can choose suggested slots. Owners and shift leads see a private reminder after repeated missed appointments. Customers can still book.
- Reports show barber performance and a seven-day estimate based on confirmed bookings. Owners can enable **Send my daily summary** in System health. Delivery requires a verified email, a configured sender, reminders and scheduled maintenance.
- Checkout can recover item drafts in the same tab after an outage. Review prices and stock before taking payment. See the [pilot checklist](docs/shop-pilot.md#review-the-pilot).
- Installation checks flag database access problems. Faster schedule previews and standalone staff tools have separate checks alongside a 150,000-visit stress test.

### Installation, scheduling and recovery · Phase 14

- Owners can run installation checks, follow recovery steps and check for stable updates from System health. The three shop templates include staffing targets and booking terms for review.
- Booking suggestions account for cleanup. Queue estimates include breaks and overruns. Leads can review waitlist matches for cancellations. The owner briefing shows recurring busy hours and checkout trends.
- Customers can opt in to return reminders. The maintenance job needs email delivery and live reservations enabled. It looks for at least three completed visits and skips customers with an upcoming reservation.
- Filipino labels extend to staff and setup. Keyboard navigation, focus visibility and optional photo loading have improved. Pilot worksheets identify tasks to retry and mark simulated devices.
- Back up before applying `20270103000100_rebooking.sql`. Run the [upgrade and restore checks](docs/self-hosting.md) in isolation. Auth backups remain separate.

### Booking and staff experience · Phase 13

- Choose light, dark or system appearance. Find thumb-friendly navigation on staff, account and ticket screens. Loading, empty states and action feedback use the same shop palette.
- Add optional barber portraits and service photos with permission. Review a barber’s next opening and see arrival and payment details together. Signed-in guests can revisit their usual cut and rewards.
- Customize daily metrics on this browser, use permission-aware staff search and drag a future visit to propose a change. The guest keeps their current time until they accept.
- Existing shops need the portraits and service photos migrations before publishing images. Back up before upgrading.

### Reliability · Phase 12

- [Protect your shop](docs/reliability.md) with optional two-step sign-in, device sign-out, privacy requests, scheduled snapshots and guided recovery. Hosted upgrades require six migrations and a fresh sign-in.
- Recover a lost booking reply, pause online intake, review server errors and failed reminders, clean up old records and troubleshoot common problems.
- Added on-demand loading, scheduling indexes, a 100,000-visit concurrency check, browser emulation and first-day owner worksheets. Physical and observed owner tests remain separate.

### Shop pilot · Phase 11

- Pair a lobby display and tablet kiosk. Guests can scan a rotating code to check in for a confirmed appointment.
- Pause a date or barber, review affected appointments and propose alternatives. Active desks check for updates every five seconds.
- Added idle sign out, connection warnings, owner health checks, backup monitoring and scheduling indexes.
- Added a 10,000 visit stress test, accessible lobby controls and [device and shop owner test sheets](docs/shop-pilot.md). Physical device validation and observed owner sessions are still pending.

### Daily operations · Phase 10

- Added editable setup presets, launch checks, availability guidance, a practice shift and a first-day guide.
- Added morning briefings, walk-in suggestions, delay warnings, front desk notifications and shift handovers.
- Added prepared bills, interrupted payment recovery, closing checks and a daily report summary. See [your first working day](docs/working-day.md).
- Added an automated business-day simulation and browser tests for lost payment responses. No new database migration is required for a current Phase 9 installation.

### Customers and rewards · Phase 9

- Added an owner directory, visit history, contact editing, inactive filters and customer insights.
- Added private haircut passports, photo consent, assigned barber notes, in-account rebooking suggestions and private feedback.
- Added optional points, stamp cards, membership tiers, birthday discounts and referrals. Checkout rechecks rewards and reverses them on corrections. See [setup and upgrade steps](docs/customers.md).

### Inventory · Phase 8

- Added optional stock counts, product photos, categories, low-stock alerts, supplier orders and usage rules per service.
- Checkout reads barcodes, deducts tracked products and protects the last unit when two cashiers sell it at once.
- Owners can record losses, review stock movements and download an Excel report. See [inventory setup and upgrade steps](docs/inventory.md).

### Checkout · Phase 7

- Owners and active shift leads can open a drawer, collect the remaining balance after a verified deposit, add services or products, split payments and record barber tips.
- Owners manage products, apply discounts, review all receipts and record full counter refunds or voids. Shift leads can reprint their own receipts.
- Reports and downloads include register activity. [Read the upgrade and closing instructions](docs/checkout.md) before using the new register.

### Owner reports · Phase 6

- Compare completed service sales, barber performance, popular cuts, peak hours, cancellations and no-shows. Weeks start Monday in shop time. Returning customers have a linked account and an earlier completed visit.
- Enter daily commission percentages, expense totals and targets. Commission estimates use full service prices and round per cut. No payroll or money transfers take place.
- Record one payment method per remaining balance on the appointment day. Count GCash deposits on verification and refunds on the recorded refund date. Enter counts for every day, including zero on closed days, to see a period difference.
- Download aggregate PDF and Excel reports. Keep downloads private. Entries use the existing audit table. Retain its history when backing up the shop.

### Mobile and installation · Phase 4

- [Install LibreBarber](docs/mobile.md) using the shop’s logo, colors and name. Updates wait for you to reload.
- Added a mobile time summary, role-specific staff shortcuts, keyboard focus management, larger touch targets and deferred loading for owner tools.
- Added offline guidance and short-lived draft recovery. Always select a fresh slot after resuming.
- Added optional Web Push reminders for confirmed account visits. Apply the [device migration](supabase/migrations/20261227000100_device_reminders.sql) before upgrading. Push is off by default.

### Self-hosting and recovery · Phase 3

- [Private installation guide](docs/self-hosting.md) for Docker Compose, external PostgreSQL and Node hosts. Generated settings keep administrator credentials out of the web container and start with live features disabled.
- Added installation checks, guided first-owner setup, migration planning and checksums, health probes and a portable maintenance command.
- [Shop snapshots](docs/self-hosting.md#backup-and-recovery) include referenced private QR images. Recovery requires a separate empty app database. Back up Supabase Auth separately. Existing operators should keep their original migration workflow.
- Added [Docker and Supabase tests](https://github.com/libresuitex/librebarber/actions/workflows/hosting.yml) and a repeat of the database suite on restored data.

### Stability and performance · Phase 2.5

- Fixed waitlist checkout, rescheduling alerts, future-day check-in, calendar dates, slot intervals and filtered report totals.
- Preserved unsaved settings, improved long shop names on small screens and reduced full-page reloads and unnecessary database work.

### Changed

- Rebranded the reservation system as LibreBarber with a new monogram, updated sign-in emails, receipt names and calendar downloads.
- Replaced the original shop details with a fictional demo location and refreshed the sample appointments. Existing accounts keep their credentials.
- New booking references start with `LB-`. Owner recovery and calendar imports still support earlier bookings.

### Fixed

- [Visual calendar](https://github.com/libresuitex/librebarber/commit/eb19b47) now shows active barbers and their appointments. A browser test covers switching between barbers, opening a visit and returning to the agenda.

### Added

- [Shop setup](docs/shop-setup.md) with an owner-only wizard, custom colors, logo, cover image, homepage copy, branch links and English or Filipino booking labels.
- Configurable currency, fixed-offset time zones, in-shop payment choices, booking terms, email introductions and branded receipts.
- Private owner exports, imported contact lookup and service imports with staff assignment checks.

- [Automated checks](.github/workflows/ci.yml) for code quality, production builds, browser flows and demo compatibility across Windows, macOS and Linux.
- [Weekly dependency proposals](.github/dependabot.yml), [private vulnerability reporting](SECURITY.md), issue forms and [contributor guidance](CONTRIBUTING.md).

**Upgrade note** · Apply the [pending migrations](docs/shop-setup.md#upgrading-an-existing-installation) before running the new code on a hosted database. Local demos migrate at startup.

### Earlier development milestones

| Area             | Change                                                                                                                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Booking          | [Waitlist offers](https://github.com/libresuitex/librebarber/commit/0c54a93) protect a barber and chair during checkout.                                                                                              |
| Customer updates | [Closure notifications](https://github.com/libresuitex/librebarber/commit/a67c7e3) offer an alternative date to eligible customers.                                                                                   |
| Front desk       | [Queue estimates](https://github.com/libresuitex/librebarber/commit/6e82efe) use recent service times. [Daily exports](https://github.com/libresuitex/librebarber/commit/8fce28a) support barber and service filters. |
| Self-hosting     | [Scheduled maintenance](https://github.com/libresuitex/librebarber/commit/5e476e4) can run outside Netlify.                                                                                                           |
| Community        | The project adopted the [MIT license](LICENSE) and added a [guided demo](docs/trailer.md).                                                                                                                            |

## Version history

When a release is approved, move the corresponding entries into a dated version section. Link the tag and document any migration, configuration or recovery steps. Keep upcoming changes under **Unreleased**.
