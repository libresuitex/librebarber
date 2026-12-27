# Inventory

**Demo** · Start the demo as usual. Sign in as owner and open **Inventory**. The demo applies the database upgrade automatically.

**Hosted shop** · Back up first. The [inventory migration](../supabase/migrations/20261229000100_inventory.sql) follows the [register migration](../supabase/migrations/20261228000100_register.sql). For a tracked installation with operator access, use [the migration steps](self-hosting.md) to review `npm run migrate -- --plan` before running `npm run migrate`. Never reset an existing shop to enable inventory.

## Count your first product

1. Choose **Stock → Add item**. For an existing product choose **Manage → Edit item** and enable tracking.
2. Set the price, category and low-stock level. Add a photo or barcode if useful. Save.
3. Choose **Manage → Receive stock or record a loss**. Enter the quantity and the **total cost of the batch**. Ten jars at ₱90 each cost ₱900. Select **Add stock**.

Existing checkout products stay untracked until you opt in. Tracking starts at zero and stays on. Empty tracked items cannot be sold. Low and empty items appear in **Stock**.

## During the day

- **Checkout** · Select a visit or product sale. Scan into the barcode field and press Enter, or use **Scan with camera** on HTTPS or localhost. Camera access needs permission. Manual entry works without it.
- **Supplies** · Add a shop supply in pieces, grams or millilitres. In **Usage**, choose the service and amount per cut. Use whole numbers. Completing a visit deducts supplies once. Extras deduct at checkout. If stock is short, replenish it before retrying.
- **Deliveries** · Add a supplier, then save an order in **Orders**. Send it to your supplier separately. Receive it once the full order arrives. Do not also enter that delivery under **Stock**.
- **Corrections** · Voids restore the mistaken sale’s deductions. On a refund, tick the return box only when all tracked retail items are sellable again. Used supplies stay deducted. Log damaged, expired or missing stock under **Manage** with a reason.

## Review costs

**History** shows who changed stock and when. **Inventory → Reports** downloads current stock and lifetime performance since tracking started. **Owner → Reports** shows gross profit for the selected period.

Stock value uses weighted average cost. Retail gross profit subtracts the cost of goods sold from discounted retail revenue after refunds. It excludes tips, service supplies and overhead. Purchases are recorded as stock value and do not create an automatic expense entry.
