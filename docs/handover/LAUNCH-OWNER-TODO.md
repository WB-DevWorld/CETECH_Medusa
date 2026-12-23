# What the owner must decide or do for the launch

For 26 December 2026. Rewritten 23 Dec; the list for 19 Dec is in the Git history. ⛔ means the shop cannot launch without it. The steps themselves are in [LAUNCH-26-DECEMBER.md](LAUNCH-26-DECEMBER.md).

## Settled

Consolidated Businesses sells every shop order. One Paystack account. Paystack's live activation is approved. Delivery prices (CM-031). MoMo checking hours. BPA CETECH GLOBAL LTD sells Matlao's plans.

## Decide

1. ⛔ **The launch goods**, once the ERPNext team brings the count.
2. **What the old GHS 30 Delivery costs at launch** if Matlao does not show the new choices in time. Default: it stays GHS 30.
3. ⛔ **Who packs, sends and answers customers**, and pickup hours and the number to call.
4. **Refund rule**: which returns are accepted, within how many days, who pays the delivery back. Default: each case goes to the owner.
5. **Who checks MoMo payments.** Manual MoMo stays off without a name.
6. **Merge manual MoMo** (PR 33): it touches payments, so it waits for the owner's yes.

## Do on staging

7. Dokploy, staging `medusa` service: Branch `main` becomes `staging`, then Deploy.
8. In its terminal: `cd /srv/.medusa/server && npx medusa exec ./src/scripts/seed.js`.
9. Cancel staging order 18 (the split test).
10. GitHub and server set-up for safe releases: CONTINUOUS-DELIVERY.md, "Set-up, once, by the owner".

## Do on production, on the day

11. ⛔ Typed approval for each part of LAUNCH-26-DECEMBER.md.
12. ⛔ Publish the products.
13. ⛔ Type the **live** Paystack key, delete `PAYSTACK_ALLOW_TEST_KEY`, set the live webhook and callback address in Paystack.
14. ⛔ Type **GO**, then buy the first item.
