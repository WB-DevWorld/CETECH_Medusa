# Next actions

One current page: what is live, what is off, what comes next. Replace lines when they change; do not append a log (decisions go in DECISION-REGISTER.md, older notes are in HISTORY.md). Last changed 2 Jan 2027. Everything else is in the [index](../../PROJECT_KNOWLEDGE_INDEX.md).

**Building, merges and releases are paused** since 31 Dec, 15:53, until the owner has read the audit ([what comes next](../../PROJECT_AUDIT_STATUS.md#next-exact-steps)). `main` (`78196ec`) is one commit ahead of the servers: **don't press Deploy on production**, only Rebuild.

**No shop on this server is open yet.** Matlao has no fixed date: it opens as soon as it is ready. CETECH's own new shop opens in January 2028. Both are reported by their teams on 28 December ([issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95)); this replaces the date in CM-041. The launch has its own live page: [LAUNCH-STATUS.md](LAUNCH-STATUS.md).

## Now

| Place | State |
|---|---|
| Staging | Live, from `main`. Paystack test key; products, stock and tax from the Bridge |
| Production | Three servers (CM-034) at `d40421a` since 30 Dec, 01:06 (the January release and PR 112); Medusa 2.24.3, alerts on, on the Paystack test key. Not launched: no published products yet |

**Built and switched off, or waiting for set-up**

- More delivery choices and the CETECH Ghana pickup address (CM-031): built; on staging, and set up on production 23 Dec. Once Matlao shows the new options, switch off the plain GHS 30 Delivery with `ACTION=off` `src/scripts/flat-delivery.ts` (owner, 23 Dec: yes; production on the owner's word; `ACTION=on` undoes it).
- Staff guide for manual MoMo and the delivery cut-offs (STAFF-GUIDE-MOMO-AND-DELIVERY.md) and the staging test for both (STAGING-TEST-DELIVERY-AND-MOMO.md): written 23 Dec, not yet run.
- Manual Mobile Money (CM-033, MANUAL-MOMO.md): merged. Waits for the staff half of the staging test (confirm, reject, refund) and Matlao's release. Staff check payments under MoMo payments in the admin. 23 Dec review fixes: the compose files pass the MOMO_ settings; checking hours 8:30 am to 5:00 pm, Monday to Saturday, with proof after 4:00 pm promised by 9:30 am the next checking day. Matlao must treat a MoMo order as paid only once confirmed.

- Customer sign-in for the CETECH shop (CM-036, SHOP-SIGN-IN.md): on at staging since 24 Dec; on production the code is there, switched off. The shop team's test on staging passed on 24 Dec: a real sign-in and order 27, which cancelled itself unpaid and gave its stock back. Waits for the shop's production key and the owner's typed yes.
- Several sellers and US dollars (CM-037, SELLERS-AND-CURRENCIES.md): Medusa's side is on production, switched off. Waits for the ERPNext team's final fields and answers, and for the owner's choice of how dollar orders are paid. Not part of the opening.
- Staging releases only after green checks, and each is checked from outside since 24 Dec. Going back by itself after a failed release is built, and not proven on the real server.
- Watching production from the staging server: waits for `WATCH_PUBLIC_URL` on staging (MONITORING.md).
- Signed order messages to the Bridge: wait for `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET`. The Bridge has a receiver since 0.15.2. Until then it reads orders hourly.
- Matlao's plan payments (CM-032): built in Medusa, off until `MATLAO_PLANS_SECRET` is set. Matlao's side is merged, off (MATLAO-PLAN-PAYMENTS.md).
- The CETECH shop's Paystack payments (CM-035): built, off until `PAYSTACK_CETECH_CALLBACK_URL` is set (PAYMENTS-AND-PAYSTACK.md). The shop runs on staging. **It has no production server yet** (its team, 24 Dec), and can't open without one. Consolidated Businesses and CETECH Ghana both sell there (CM-043): set up on staging; production waits for the owner's yes.
- Delivery paid to the rider, a second choice in CETECH's own shop (CM-040): on at staging since 24 Dec, 21:01, and seen in the shop's checkout; the script is on production and has not run there. Waits for a test order from each seller, ERPNext's check of them, and the owner's yes for production.
- Production has the promotion repair (PR 81) and starts again by itself after Docker alone crashes (PR 83) since 26 Dec, and the repair for a declined payment ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99)) since 21:57 that evening. Left before the live Paystack key: one real test payment on staging, declined first and then good on the same page ([issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)).
- A new brand's shop by a script and a setting (CM-051, [issue 86](https://github.com/WB-DevWorld/CETECH_Medusa/issues/86)): live, no further shop set. On staging: make a test shop, set `PAYSTACK_SHOPS`, pay with a Paystack test card, then tell the storefront's team.
- Trade prices (CM-052, issue 64): live, no setting. The Bridge tries them on staging first. The owner has not decided CETECH's trade terms, so production has none.
- Staff changes and transaction IDs (CM-049, CM-050): live. After the release every staff member signs in once from their usual place. Nobody has looked at Settings, Staff changes on a real server yet.
- More messages to CETECH's own shop (CM-053): live, off. Wait for the shop's team to say that its address takes them, then `CETECH_ORDER_WEBHOOK_TOPICS` on staging.
- A shop's totals of a day (CM-054): live, off until `SHOP_TOTALS_SECRETS` is set, on staging first.
- Second sign-in step for staff (CM-067, STAFF-SECOND-STEP.md): live, off until the owner enters its key.
- Merging without the owner (owner, 23 Dec, until the launch): allowed for our own work that needs no input, approval, key or decision and has green checks. Paths in `.github/owner-paths` and every production step still wait for the owner.
- Three-server production (CM-034, PRODUCTION-CLUSTER.md): runs on the real servers and passed the crash tests on 24 Dec. Alerts are on, and the owner confirmed the test alert. Left: monthly billing (owner).

## Next, in order

1. **The opening, date not set** (LAUNCH-26-DECEMBER.md, which keeps its first name; live state in LAUNCH-STATUS.md; the owner's list in LAUNCH-OWNER-TODO.md).
2. **Due since 2 January 2027, waits for the pause to end (GAP-18): take the sentence "No deliveries on Friday 1 January." out of the delivery words** (CM-047). In `src/scripts/ghana.ts` move the description to `earlier`, release, then run `delivery-words.ts`. Until then don't set 1 January to "yes" in the holiday list, because the words say "no" for every company.
3. **After the opening: prove that a failed staging release goes back** (CONTINUOUS-DELIVERY.md). A change with failed checks can't merge since 24 Dec: GitHub marks it as blocked.
4. Matlao's wallet top-ups (CM-069) and the kind of delivery on each order (CM-070) are live since 30 Dec. When the pause ends: pull requests 113, 114, 116, 117 and 118, one at a time. Also the two small changes for place IDs (CM-076), not started. Then [PR 106](https://github.com/WB-DevWorld/CETECH_Medusa/pull/106) once the ERPNext team has confirmed its names, [PR 30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30), and the [backlog](../project/BACKLOG.md).

## Waiting for the owner

- Whether FLAIROC's second shop is set up on our staging, also during the pause (EC-30, GAP-24).
- Everything in LAUNCH-OWNER-TODO.md.
- Returns of faulty or wrong goods in CETECH's own shop (CM-042).
- Whether the Complicated Storefront project replaces CM-009 (this team builds the CETECH storefront).
- The rest of the safeguards' set-up: step 5 in [CONTINUOUS-DELIVERY.md](CONTINUOUS-DELIVERY.md), and the watch on production. Steps 1 to 4 are done.
