# Customers and rewards

**Demo** · Start the demo and sign in as the owner. Open **Customers**. For a hosted upgrade, back up first and follow the [migration guide](self-hosting.md). Review `npm run migrate -- --plan` for the [customer migration](../supabase/migrations/20261230000100_customers.sql) before running `npm run migrate`. Never reset an existing shop.

## Try a return visit

1. **Owner** · Open **Customers → Reward settings**. Enable rewards. For a ten-visit stamp card, enter **10** under paid visits. Save rules.
2. **Customer** · Sign in, save your contact details and open **Haircut passport, rewards & reminders** in your account. Select **Join rewards**. Book while signed in.
3. **Shop** · Complete the appointment and take payment through **Checkout**. On a later visit, ask before applying a **Customer reward**. Choose one reward or keep the balance.
4. **Customer** · Open a completed visit to save cut details, add a photo with consent or rate the visit. Sharing a cut includes its photo. Turn sharing off to stop future access, or remove the photo.

## What counts

- Rewards start disabled. A paid, completed, linked checkout earns points and, when enabled, one stamp. Reward visits earn neither. A full card covers the booked service balance after deposit. Extras and tips stay payable.
- Points discounts, stamps and birthday discounts cannot stack. Refunds and voids reverse the associated credits or redemptions. If earned credit was already spent, the next earnings cover the shortfall.
- Tiers label member checkouts, including redemptions. Birthday month discounts use a self-reported month and day, once per shop calendar year. Enter a friend’s code before the first checkout. A paid first visit without a reward credits the referring member.
- In-account suggestions use up to six completed visits and pause for upcoming bookings. No emails or texts are sent. The inactive filter starts at two completed visits and defaults to 60 days without a return.
- Insights cover linked accounts, including verified deposits and register payments less refunds and tips. Guest visits and manual ledger entries stay separate.

## Privacy

Only owners can browse the directory and see private feedback. An assigned barber can see shared cuts and private service notes around an active confirmed visit. Keep notes about service preferences. Customers can pause membership, remove feedback and clear their birthday. Pause retains reward history. Database backups may retain earlier records.
