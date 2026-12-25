# What the owner must decide or do for the launch

<<<<<<< HEAD
For Monday 28 December 2026 (moved from the 26th by the owner on 24 Dec). Rewritten 23 Dec; the list for 19 Dec is in the Git history. ⛔ means the shop cannot launch without it. The steps themselves are in [LAUNCH-26-DECEMBER.md](LAUNCH-26-DECEMBER.md).
=======
For the opening on Monday 28 December 2026 (CM-041; first planned for the 26th). Rewritten 23 Dec; the list for 19 Dec is in the Git history. ⛔ means the shop cannot launch without it. The steps themselves are in [LAUNCH-26-DECEMBER.md](LAUNCH-26-DECEMBER.md).
>>>>>>> origin/main

## Settled

Consolidated Businesses sells every shop order. One Paystack account. Paystack's live activation is approved. Delivery prices (CM-031). MoMo checking hours. BPA CETECH GLOBAL LTD sells Matlao's plans.

## Decide

1. ⛔ **The launch goods**, once the ERPNext team brings the count.
2. **What the old GHS 30 Delivery costs at launch** if Matlao does not show the new choices in time. Default: it stays GHS 30.
3. ⛔ **Who packs, sends and answers customers**, and pickup hours and the number to call.
4. ~~Refund rule~~: settled 23 Dec with the Matlao team (STAFF-GUIDE-ORDERS.md, section 3).
5. ~~Who checks MoMo payments, who handles returns and refunds~~: no names needed (the owner, 23 Dec).
6. **Merge manual MoMo** (PR 33): it touches payments, so it waits for the owner's yes.

## Do on staging

Items 7, 8 and 9 were done on 23 Dec, about 21:20. Still to type there: the plan secret (`MATLAO_PLANS_SECRET`).

7. Dokploy, staging `medusa` service: Branch `main` becomes `staging`, then Deploy.
8. In its terminal: `cd /srv/.medusa/server && npx medusa exec ./src/scripts/seed.js`.
9. In the same terminal, set up the plan company and the plans, so the ERPNext and Matlao teams can test plan payments:

   ```sh
   COMPANY_CODE=bpa COMPANY_NAME="BPA CETECH GLOBAL LTD" COMPANY_WAREHOUSE="Stores - BPA" COMPANY_COST_CENTER="Main - BPA" npx medusa exec ./src/scripts/add-company.js
   COMPANY_CODE=bpa npx medusa exec ./src/scripts/matlao-plans.js
   ```
10. In staging Medusa Admin: the six launch products are published (23 Dec, about 17:00). Use only these for practice orders: three older test products have no Item in ERPNext. Still to do: cancel staging order 18 (the split test).
11. GitHub and server set-up for safe releases: CONTINUOUS-DELIVERY.md, "Set-up, once, by the owner".

## The three new servers

- ⛔ Create them once the exact settings arrive (from the thread that builds them). Everything else waits for this.
- ⛔ Off-site backup keys, alert channel and all secrets are typed again there.
- ⛔ Paystack dashboard: look whether an IP whitelist is on. If it is, add the new servers' outgoing addresses.
- ⛔ Be reachable for the move, the practice order and the decision, once the servers have passed their tests.

## Do on production, on the day

12. ⛔ Typed approval for each part of LAUNCH-26-DECEMBER.md.
13. ⛔ Publish the products.
14. ⛔ Type the **live** Paystack key, delete `PAYSTACK_ALLOW_TEST_KEY`, set the live webhook and callback address in Paystack.
15. ⛔ Type **GO**, then buy the first item.
