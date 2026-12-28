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
- Customer sign-in for the CETECH shop (CM-036, SHOP-SIGN-IN.md): on at staging since 24 Dec; on production the code is there, switched off. Waits for a full sign-in and order on staging by the shop's team, then the shop's production key and the owner's typed yes.
- Several sellers and US dollars (CM-037, SELLERS-AND-CURRENCIES.md): Medusa's side built, switched off; its pull request merges after the shop opens. Then it waits for the ERPNext team's final fields and answers, and for the owner's choice of how dollar orders are paid. Not part of the opening.
- Staging releases only after green checks, and each is checked from outside since 24 Dec. Going back by itself after a failed release is built, and not proven on the real server.
- Watching production from the staging server: waits for `WATCH_PUBLIC_URL` on staging (MONITORING.md).
- Signed order messages to the Bridge: wait for `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`. The Bridge has a receiver since 0.15.2. Until then it reads orders hourly.
- Matlao's plan payments (CM-032): built in Medusa, off until `MATLAO_PLANS_SECRET` is set. Matlao's side is merged, off (MATLAO-PLAN-PAYMENTS.md).
- The CETECH shop's Paystack payments (CM-035): built, off until `PAYSTACK_CETECH_CALLBACK_URL` is set (PAYMENTS-AND-PAYSTACK.md). The shop runs on staging. **It has no production server yet** (its team, 24 Dec), and can't open without one. Consolidated Businesses and CETECH Ghana both sell there (CM-043): set up on staging; production waits for the owner's yes.
- Delivery paid to the rider, a second choice in CETECH's own shop (CM-040, [PR 79](https://github.com/WB-DevWorld/CETECH_Medusa/pull/79), not merged): switched on at staging 24 Dec, 21:01, and seen in the shop's checkout. Waits for a test order from each seller, ERPNext's check of them, and the owner's yes for production.
- Production has the promotion repair (PR 81) and starts again by itself after Docker alone crashes (PR 83) since 26 Dec, and the repair for a declined payment ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99)) since 21:57 that evening. Left before the live Paystack key: one real test payment on staging, declined first and then good on the same page ([issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)).
- A new brand's shop by a script and a setting (CM-051, [issue 86](https://github.com/WB-DevWorld/CETECH_Medusa/issues/86)): built, not merged; for after the opening. On staging: make a test shop, set `PAYSTACK_SHOPS`, pay with a Paystack test card, then tell the storefront's team.
- Stores of the storefront platform, with divided payments (CM-069, [issue 86](https://github.com/WB-DevWorld/CETECH_Medusa/issues/86)): built, not merged, off. After merging, on staging: `CORE_PUBLIC_KEYS` from the storefront team, one test store, a payment with a Paystack test card and a refund of it. Before real money the owner decides who bears a refund and Paystack's fee, and whether the platform may take payments for other sellers.
- Trade prices (CM-052, issue 64, T6 and T7): built and tested on a local server, no setting. Before merging, tell every shop that starting a payment can answer 400 `total_changed` when a price has changed: Matlao's too. The owner has not decided CETECH's trade terms.
- CM-049 and CM-050 (25 Dec): built and tested on a local server. They need no setting and run two migrations. On staging first: sign in to Admin, change something, and look under Settings, Staff changes. After each release every staff member signs in once from their usual place.
- More messages to CETECH's own shop (CM-053): built, not merged, off. Wait for the shop's team to say that its address takes them, then `CETECH_ORDER_WEBHOOK_TOPICS` on staging.
- A shop's totals of a day (CM-054): built, not merged, off until `SHOP_TOTALS_SECRETS` is set, on staging first.
- Orders cut short (CM-055, issue 93): built and tested on a local server, no setting. It changes the compose files, so all of Medusa's containers are made again at that release.
- Merging without the owner (owner, 23 Dec, until the launch): allowed for our own work that needs no input, approval, key or decision and has green checks. Paths in `.github/owner-paths` and every production step still wait for the owner.
- Three-server production (CM-034, PRODUCTION-CLUSTER.md): runs on the real servers and passed the crash tests on 24 Dec. Alerts are on, and the owner confirmed the test alert. Left: monthly billing (owner).

## Next, in order

1. **The opening, date not set** (LAUNCH-26-DECEMBER.md, which keeps its first name; live state in LAUNCH-STATUS.md; the owner's list in LAUNCH-OWNER-TODO.md).
2. **On Saturday 2 January 2027: take the sentence "No deliveries on Friday 1 January." out of the delivery words** (CM-047). In `src/scripts/ghana.ts` move the description to `earlier`, release, then run `delivery-words.ts`. Until then don't set 1 January to "yes" in the holiday list, because the words say "no" for every company.
3. **After the opening: prove that a failed staging release goes back** (CONTINUOUS-DELIVERY.md). A change with failed checks can't merge since 24 Dec: GitHub marks it as blocked.
4. **After the opening:** the launch branch's finished code (listed in LAUNCH-STATUS.md), then the held pull requests ([54](https://github.com/WB-DevWorld/CETECH_Medusa/pull/54), [30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30)), then the [backlog](../project/BACKLOG.md).

## Waiting for the owner

- Everything in LAUNCH-OWNER-TODO.md.
- Returns of faulty or wrong goods in CETECH's own shop (CM-042).
- Whether the Complicated Storefront project replaces CM-009 (this team builds the CETECH storefront).
- The rest of the safeguards' set-up: step 5 in [CONTINUOUS-DELIVERY.md](CONTINUOUS-DELIVERY.md), and the watch on production. Steps 1 to 4 are done.
