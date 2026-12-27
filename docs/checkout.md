# Checkout

**Demo** · Start LibreBarber as usual. Sign in as owner and select **Checkout**. Practice with fictional payments.

**Existing installations** · Back up the shop first. The register requires [the register migration](../supabase/migrations/20261228000100_register.sql). For a tracked installation with operator access, review `npm run migrate -- --plan` and then run `npm run migrate` using the [hosting instructions](self-hosting.md). The demo applies it automatically. Existing reservations and manual reports work without opening a shift.

## Take a payment

1. Enter the cash already in your drawer, including zero. Choose **Open shift**.
2. Select a completed booking by code and visit date. For a retail sale, select **Product sale only**. Owners can add items under **Manage products**.
3. Add extra items. Check the deposit and amount due. Only owners can discount a ticket. Tips go to the booked barber.
4. For GCash, verify the payment in your wallet and enter only the new amount. Enter cash received or leave it blank for exact cash.
5. Choose **Complete payment**. Give the change shown. Download the receipt or choose a paper width and print. Match the roll size in the printer settings.

If a connection drops, check **Transaction history** before starting another sale. Search by booking code or receipt ID. Shift leads see their own sales. Owners see all sales.

## Correct a mistake

Open the receipt as an owner with an open shift. Select **Correct payment** and enter a reason.

- **Void** removes a mistaken entry and makes the visit available again. No money should have changed hands. Previously closed drawer counts remain as recorded.
- **Refund** records a full return of the counter payment, including tips. Return the money using the original methods first. Handle the booking deposit separately.

LibreBarber records payments and refunds. It never moves money. Each receipt supports one correction.

## Close the drawer

Choose **Shift open · Close or review**, count all cash including the opening amount, then select **Close shift**. Review any difference. An owner can close another cashier’s shift.

**Reports** counts the booked cut once on its appointment date. Extras, products and discounts use the sale date. Refunds use the refund date. Tips stay separate. Keep manually recorded payments out of checkout. Daily cash reconciliation excludes the opening amount.
