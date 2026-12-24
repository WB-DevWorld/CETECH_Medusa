# Next actions

One current page: what is live, what is off, what comes next. Replace lines when they change; do not append a log (decisions go in DECISION-REGISTER.md, older notes are in HISTORY.md). Last changed 23 Dec 2026.

The launch on 26 December has its own live page: [LAUNCH-STATUS.md](LAUNCH-STATUS.md).

## Now

| Place | State |
|---|---|
| Staging | Live, from `main`. Paystack test key; products, stock and tax from the Bridge |
| Production | Deployed 19 Dec at `560d7c9` on the Paystack test key. Not launched: no published products at the last readiness check (19 Dec) |

**Built and switched off, or waiting for set-up**

- More delivery choices and the CETECH Ghana pickup address (CM-031): built; reach staging after merge when the seed runs again (`commerce-seed`), production on the owner's word. Tell the Matlao team (contract, row 4). Once Matlao shows the new options, switch off the plain GHS 30 Delivery with `ACTION=off` `src/scripts/flat-delivery.ts` (owner, 23 Dec: yes; production on the owner's word; `ACTION=on` undoes it).
- Staff guide for manual MoMo and the delivery cut-offs (STAFF-GUIDE-MOMO-AND-DELIVERY.md) and the staging test for both (STAGING-TEST-DELIVERY-AND-MOMO.md): written 23 Dec, not yet run.
- Manual Mobile Money (CM-033, MANUAL-MOMO.md): built. Waits for the owner's MoMo account settings, the seed run again, and the Matlao team's waiting screen. Staff check payments under MoMo payments in the admin. 23 Dec review fixes: the compose files pass the MOMO_ settings; checking hours 8:30 am to 5:00 pm, Monday to Saturday, with proof after 4:00 pm promised by 9:30 am the next checking day. Matlao must treat a MoMo order as paid only once confirmed.

- Customer sign-in for the CETECH shop (CM-036, SHOP-SIGN-IN.md): on at staging since 24 Dec; on production the code is there, switched off. Waits for a full sign-in and order on staging by the shop's team, then the shop's production key and the owner's typed yes.
- Several sellers and US dollars (CM-037, SELLERS-AND-CURRENCIES.md): planned; Medusa's side is being built switched off. Waits for the ERPNext team's final fields and answers, and for the owner's choice of how dollar orders are paid. Not part of 26 December.
- Staging releases only after green checks, with rollback: waits for the owner's set-up (CONTINUOUS-DELIVERY.md).
- Watching production from the staging server: waits for `WATCH_PUBLIC_URL` on staging (MONITORING.md).
- Signed order messages to the Bridge: wait for `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`. The Bridge has a receiver since 0.15.2. Until then it reads orders hourly.
- Matlao's plan payments (CM-032): built in Medusa, off until `MATLAO_PLANS_SECRET` is set and Matlao's side is built (MATLAO-PLAN-PAYMENTS.md).
- Manual MoMo (CM-033): PR 33, waits for the owner's yes, then for Matlao's part and Bridge 0.21.0 on production.
- The CETECH shop's Paystack payments (CM-035): built, off until `PAYSTACK_CETECH_CALLBACK_URL` is set (PAYMENTS-AND-PAYSTACK.md). The staging shop has no server or web address yet. Its channel sells `cb` until the owner decides which company sells there.
- Merging without the owner (owner, 23 Dec, until the launch): allowed for our own work that needs no input, approval, key or decision and has green checks. Paths in `.github/owner-paths` and every production step still wait for the owner.
- Three-server production (CM-034, PRODUCTION-CLUSTER.md): runs on the real servers and passed the crash tests on 24 Dec. Left: the alert address and a test alert (owner), then monthly billing.

## Next, in order

1. **The launch on 26 December** (LAUNCH-26-DECEMBER.md; live state in LAUNCH-STATUS.md; the owner's list in LAUNCH-OWNER-TODO.md).
2. **The safeguards' set-up** by the owner (CONTINUOUS-DELIVERY.md), then prove that a broken change cannot merge and that a failed staging release goes back.
3. **After the launch: update Medusa to 2.24.3.** Held until then, because production is deployed from `main`. 2.24.0 is in the range of CVE-2026-154363 (fixed in 2.24.2; the one address it concerns is closed in `src/api/middlewares.ts`, CM-036).

## Waiting for the owner

- Everything in LAUNCH-OWNER-TODO.md.
- One return and refund policy (MX-005).
- Who builds the CETECH Next.js storefront (CM-009 says this team, later; README and AGENTS.md cover the backend only).
