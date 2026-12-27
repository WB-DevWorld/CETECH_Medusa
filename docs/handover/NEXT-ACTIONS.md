# Next actions

One current page: what is live, what is off, what comes next. Replace lines when they change; do not append a log (decisions go in DECISION-REGISTER.md, older notes are in HISTORY.md). Last changed 27 Dec 2026. Everything else is in the [index](../../PROJECT_KNOWLEDGE_INDEX.md).

**Matlao's shop and CETECH's own shop no longer open on Monday 28 December 2026.** Matlao's new date is not set. CETECH's own new shop opens in January 2028, as its team [reported on 27 Dec](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95) ([issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95), 26 Dec; replaces the date in CM-041). The launch has its own live page: [LAUNCH-STATUS.md](LAUNCH-STATUS.md).

## Now

| Place | State |
|---|---|
| Staging | Live, from `main`. Paystack test key; products, stock and tax from the Bridge |
| Production | Three servers (CM-034) at `80c54d5` since 26 Dec, 21:57, Medusa 2.24.3, alerts on, on the Paystack test key. Not launched: no published products yet |

**Built and switched off, or waiting for set-up**

- More delivery choices and the CETECH Ghana pickup address (CM-031): built; on staging, and set up on production 23 Dec. Once Matlao shows the new options, switch off the plain GHS 30 Delivery with `ACTION=off` `src/scripts/flat-delivery.ts` (owner, 23 Dec: yes; production on the owner's word; `ACTION=on` undoes it).
- Staff guide for manual MoMo and the delivery cut-offs (STAFF-GUIDE-MOMO-AND-DELIVERY.md) and the staging test for both (STAGING-TEST-DELIVERY-AND-MOMO.md): written 23 Dec, not yet run.
- Manual Mobile Money (CM-033, MANUAL-MOMO.md): merged. Waits for the staff half of the staging test (confirm, reject, refund) and Matlao's release. Staff check payments under MoMo payments in the admin. 23 Dec review fixes: the compose files pass the MOMO_ settings; checking hours 8:30 am to 5:00 pm, Monday to Saturday, with proof after 4:00 pm promised by 9:30 am the next checking day. Matlao must treat a MoMo order as paid only once confirmed.

- Customer sign-in for the CETECH shop (CM-036, SHOP-SIGN-IN.md): on at staging since 24 Dec; on production the code is there, switched off. The shop team's test on staging passed on 24 Dec: a real sign-in and order 27, which cancelled itself unpaid and gave its stock back. Waits for the shop's production key and the owner's typed yes.
- Several sellers and US dollars (CM-037, SELLERS-AND-CURRENCIES.md): planned; Medusa's side is being built switched off. Waits for the ERPNext team's final fields and answers, and for the owner's choice of how dollar orders are paid. Not part of the opening.
- Staging releases only after green checks, and each is checked from outside since 24 Dec. Going back by itself after a failed release is built, and not proven on the real server.
- Watching production from the staging server: waits for `WATCH_PUBLIC_URL` on staging (MONITORING.md).
- Signed order messages to the Bridge: wait for `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`. The Bridge has a receiver since 0.15.2. Until then it reads orders hourly.
- Matlao's plan payments (CM-032): built in Medusa, off until `MATLAO_PLANS_SECRET` is set. Matlao's side is merged, off (MATLAO-PLAN-PAYMENTS.md).
- The CETECH shop's Paystack payments (CM-035): built, off until `PAYSTACK_CETECH_CALLBACK_URL` is set (PAYMENTS-AND-PAYSTACK.md). The shop runs on staging. **It has no production server yet** (its team, 24 Dec), and can't open without one. Consolidated Businesses and CETECH Ghana both sell there (CM-043): set up on staging; production waits for the owner's yes.
- Delivery paid to the rider, a second choice in CETECH's own shop (CM-040, [PR 79](https://github.com/WB-DevWorld/CETECH_Medusa/pull/79), not merged): switched on at staging 24 Dec, 21:01, and seen in the shop's checkout. Waits for a test order from each seller, ERPNext's check of them, and the owner's yes for production.
- Production has the promotion repair (PR 81) and starts again by itself after Docker alone crashes (PR 83) since 26 Dec, and the repair for a declined payment ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99)) since 21:57 that evening. Left before the live Paystack key: one real test payment on staging, declined first and then good on the same page ([issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)).
- Merging without the owner (owner, 23 Dec, until the launch): allowed for our own work that needs no input, approval, key or decision and has green checks. Paths in `.github/owner-paths` and every production step still wait for the owner.
- Three-server production (CM-034, PRODUCTION-CLUSTER.md): runs on the real servers and passed the crash tests on 24 Dec. Alerts are on, and the owner confirmed the test alert. Left: monthly billing (owner).

## Next, in order

1. **The opening, date not set** (LAUNCH-26-DECEMBER.md, which keeps its first name; live state in LAUNCH-STATUS.md; the owner's list in LAUNCH-OWNER-TODO.md).
2. **After the opening: prove that a failed staging release goes back** (CONTINUOUS-DELIVERY.md). A change with failed checks can't merge since 24 Dec: GitHub marks it as blocked.
3. **After the opening:** the launch branch's finished code (listed in LAUNCH-STATUS.md), then the held pull requests ([54](https://github.com/WB-DevWorld/CETECH_Medusa/pull/54), [30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30)), then the [backlog](../project/BACKLOG.md).

## Waiting for the owner

- Everything in LAUNCH-OWNER-TODO.md.
- Returns of faulty or wrong goods in CETECH's own shop (CM-042).
- Whether the Complicated Storefront project replaces CM-009 (this team builds the CETECH storefront).
- The rest of the safeguards' set-up: step 5 in [CONTINUOUS-DELIVERY.md](CONTINUOUS-DELIVERY.md), and the watch on production. Steps 1 to 4 are done.
