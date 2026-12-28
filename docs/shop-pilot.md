# Try a shift with a shop owner

Use a test shop with fictional details. The lobby and closure controls change the connected shop. The practice shift uses sample data only.

## Before you start

On an existing installation, back up the shop. Apply [the new scheduling indexes](../supabase/migrations/20261231000100_shift_indexes.sql) through your [usual migration method](self-hosting.md). The local demo applies them at startup.

1. Sign in as the owner. Open **Settings → System health**.
2. Choose **Run a practice shift with an owner**. Ask the owner to work through the seven tasks. Record where they needed help. Select **Save results** before closing the tab.
3. Choose **Run a device check** on each test device. Use **Skipped** for anything you did not verify. Results download locally. Review them before sharing.

## Record a trial

1. Open `/pilot` on a separate device. For installation, expand **Optional installation and setup check**. Start each timer as the owner begins. Pause for unrelated breaks. Record any help, even if the owner finishes.
2. Use **Time a first visit** for a first booking, walk-in or checkout. Aim for under 60, 20 and 30 seconds respectively. The setup goal is under 30 minutes. Aim for at least 90% independent completion. These are targets.
3. Save each worksheet. In **Review pilot results**, load the setup, shift and device files. Work through blockers first. Mark changes **Retest** and load a fresh worksheet for the same device type. An issue closes when its task passes without an issue recorded.
4. Download your feedback before reloading. This tab keeps no permanent record. Timings and feedback downloads are for your records. Only the three worksheets go into the review.

For staff training, open **Practice difficult situations**. Try the shift without tips first if you are measuring independent use.

## Review the new owner tools

Open **Calendar → Pin tools** and add Reports. Reload and check that Reports is still visible. In **Today’s briefing**, follow the first opening action, then compare **Last seven full days** and **Seven day demand forecast**. A new shop may have too little history for a forecast.

On a second device, open a confirmed visit in **My bookings**. Check in at the desk. Verify the estimate updates while the ticket stays open and that the original booking time stays unchanged.

## At the front desk

Open **Calendar → Lobby devices**. Keep the staff account on the staff computer.

- **Create screen link** opens a private address to copy to the TV browser. The display shows ticket numbers and chair numbers. Long queues rotate every ten seconds.
- **Create kiosk link** gives the tablet a separate address. Open it in a signed out browser. A walk in can choose a service, join the queue and see their ticket. Payment stays at the desk.
- The links last 12 hours. Keep them private. Use **Stop screen** and **Stop kiosk** after testing. Creating a new link of the same type replaces the old one.

For check in, scan the TV code with the phone used to book. Use the browser with your private booking link or sign in to your booking account. The visit must be confirmed, on the same shop day and within one hour of its start. If the phone cannot reach the shop address, check in with staff. A computer's localhost address only works on that computer.

## If plans change

In **Calendar**, choose the date, then **Emergency closure or barber absence**. Pause the entire date or one barber. Existing bookings and deposits remain in place. Open affected visits and contact the guests. For a scheduled visit with an absent barber, choose **Find replacement** and review the proposal. The guest must accept it.

Visible calendars and request lists check for changes every five seconds. If updates pause, reconnect and verify the visit before repeating an action. Staff screens sign out after ten idle minutes. Wait for sign out to finish before handing over a shared device.

## Check backups

**Settings → System health** warns when a LibreBarber snapshot failed, has never been recorded or is older than 24 hours. Schedule the [backup command](self-hosting.md#backup-and-recovery) separately. An unreachable database may prevent failure reporting. Verify the backup files, provider backups and identity recovery independently.

## First installation and automated checks

Open **Optional installation and setup check** on the pilot page to record a first-time setup separately. Use a test installation and fictional data. Download the setup and shift results before leaving the page.

For automated device checks, build the app, start the local test database, install the Playwright browsers and run `npm run test:devices`. The suite exercises the worksheet and booking reconnection with Android, iPhone and tablet emulation plus desktop Firefox. It does not measure physical camera behavior, actual push delivery or independent owner usability.

## Review the pilot

1. Open `/pilot` and expand **Review pilot results**. Choose the setup, shift and device JSON files. They stay in this tab.
2. Repeat any tasks the owner skipped, found difficult or could not finish. Use a physical phone or tablet for the device worksheet. Replace the relevant files after retesting.
3. Confirm the observation only if you saw an independent owner complete setup and a shift without coaching. The review checks the worksheets, not the identity of the tester or device. It cannot authorize a release.

## Test an interrupted checkout

On a test shift, add an item. Disconnect before payment, reconnect, then reload the same tab and choose **Review saved ticket**. Check the items and enter payment details again. Drafts expire after 30 minutes. If a price or the available stock changed, rebuild the ticket. If payment was already submitted, check transaction history and the merchant account before taking money again.

## Automated month

Run `npm run test:db` with the local demo database server running. The 90 day exercise creates its own empty shop and checks the connected database name before opening a drawer. It runs 90 shifts, assigns their records to consecutive dates, and reconciles sales after simultaneous requests, disputed transfers, cancellations and lost payment replies. It uses fictional payments. This simulation does not establish that an independent owner can complete a shift.
