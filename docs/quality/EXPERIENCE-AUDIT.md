# CETECH Medusa experience audit

This is the living record of experience problems in this project (see `README.md`). Add new findings at the bottom and never reuse an id. When a finding changes, update its row and add a dated line under **History**.

**Severity**
- **S1**: money or trust is at risk, or a customer is misled or stuck with no way out.
- **S2**: a journey fails or a person has to step in, but there is a workaround.
- **S3**: a journey works but is slow, unclear or fragile.
- **S4**: polish.

**Status**
- **open**
- **in progress**
- **fixed**: merged and deployed.
- **recheck**: may be fixed by other work, so check again.
- **accepted risk**: owner decision required.

## Baseline, 21 Dec 2026

**Method.** This is a code and document review of `main` at 3d7d951. Read-only calls went to staging from the owner's machine on 21 Dec: health, the Store API without a key, and the Admin API without sign-in. Nothing was created, paid or changed. These things were **not** done: a test order, a load test, or manual accessibility testing. Each of those stays **unverified**.

**What held up (verified in code and CI):**
- the server refuses a Paystack charge that differs from the session's amount or currency;
- lowering or removing a basket line always works, while adding or raising a line outside the cart's channel is refused (CM-026);
- owner and source tags reach order lines (CI smoke);
- the Bridge's key is held to an allow-list, and a key that can't be checked is refused;
- 5xx errors alert;
- production refuses unsafe settings at boot;
- backups were restore-tested (19 Dec).

**Staging, 21 Dec 18:57 UTC.** These were measured from the owner's computer in the Claude app's browser pane. The pane may have been in the background, so treat the timings as rough.
- `/health` returned 200 five times in a row, in 131–135 ms round trip.
- Store API without a key returned 400, `type: not_allowed`, with a clear message.
- Admin API without sign-in returned 401.

| Id | Sev | Area | Finding | Requirement | Owner | Status | Recheck when |
|---|---|---|---|---|---|---|---|
| MX-001 | S1 | Payment → order handoff | Nothing notices a **paid Paystack transaction that has no Medusa order**. This can happen if completion fails after payment: the stock is gone, the server errors, or the charge check refuses a mismatch (`matlaoRefused`). The customer has paid but has no order, and only someone reading the Paystack dashboard would see it. | CX-05, CT-03, CA-08, CE-07 | This team | fixed on staging (PR 21; first run 21 Dec 20:00 UTC logged "0 checked, 0 without an order"); on production since 23 Dec; nobody is told until the alert address is set there | Deployed on staging and a test gap alerts |
| MX-002 | S2 | Eligibility after checkout starts | The channel guard rightly does not run at completion, so a product taken off the shop after payment still becomes an order line. Staff are not told that the line is no longer sellable, so they may promise something they can't supply. | CX-05, CA-08 | This team (flag); ERPNext team (decide) | fixed on staging (PR 23, CI smoke-tested); remedy path still to agree with ERPNext | A flag (order metadata or Admin widget) and a written remedy path exist |
| MX-003 | S2 | Paid but unsupplyable lines | There is no agreed way to show a paid line that can't be supplied (stock gone, product withdrawn) or to fix it (substitute with the buyer's approval, or partial refund). It depends on MX-005. | CX-05, CT-03 | This team + ERPNext + Matlao | open | Returns and refunds decided |
| MX-004 | S2 | Dispatch → status | Matlao's "dispatched" and "collected" change only Matlao's order. The Medusa order stays unfulfilled until the Bridge sends ERPNext's Delivery Note (Bridge PR 34/36, off). The two systems can tell different stories about one order. | CT-03, CA-08 | Bridge team + Matlao team; this team ready | open | Bridge fulfilment switched on, and Matlao reads status back |
| MX-005 | S1 | Returns and refunds | No returns or refunds flow exists in any system. The CETECH return-policy wording has more than one deadline. | CX-05, CT-02, CA-08 | Owner (policy) + all teams | open: the policy is settled (14 days, 23 Dec); staff work by hand (`STAFF-GUIDE-ORDERS.md`) and no system has a returns flow | A returns flow is designed |
| MX-006 | S3 | API error text | The channel guard's message lists raw variant ids ("Not sold in this shop: variant_01…"). A shopper can't act on an id. Matlao should show the product name, so the error should carry ids in a field and plain words in the message. | CX-07 | This team | fixed on staging (PR 23) | Matlao shows the message as is |
| MX-007 | S3 | Delivery price | The GHS 30 delivery line was not checked on the 15 Dec staging order. Later orders (2, 3, 10, 13) showed GHS 30, but no test guards it. | CT-03, CE-09 | This team | fixed (PR 23: CI asserts GHS 30 delivery, total 330, switch to pickup) | Delivery price changes |
| MX-008 | S3 | Performance | Measured 24 Dec on a local machine and on staging (`README.md`): inside every budget for one shopper; locally, over four of five with ten shoppers who never pause. Production and payment steps are not measured. | CE-01 | This team | in progress | The real catalogue is on staging |
| MX-009 | S3 | Monitoring | Staging has 5xx alerts only. There is no error tracking with stack traces, and no business checks such as orders held by the Bridge or MX-001. | CE-07 | This team; owner (account) | open | Error tracking chosen |
| MX-010 | S3 | Accessibility | Our Admin page (Settings → Commerce Bridge) and the order tax widget have not been tested with a keyboard or a screen reader. They use Medusa UI components and native confirm dialogs. | CX-09 | This team | open (unverified) | Manual keyboard and screen-reader pass done |
| MX-011 | S4 | Files | There is no file module: images are local disk or PIM URLs. If a person uploads an image in the Admin, it is lost when the container is replaced. | CE-07 | This team | S3 module built (CM-034); accepted risk until `S3_*` is set. Since CM-046 Admin refuses pictures and documents, so none can be lost | Someone needs Admin uploads |
| MX-012 | S3 | Signed webhooks | Signed order webhooks to the Bridge are built but off. The Bridge has a receiver since 0.15.2, so both sides now wait for the owner to type the address and secret. Orders reach ERPNext only by the Bridge's hourly read, so the handoff takes up to an hour. | CE-03, CA-08 | Owner (types the secret) | open | `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET` set |
| MX-013 | S2 | Unpaid orders | A shopper who chose manual Mobile Money by mistake could only wait until the time ran out. | CX-05 | This team; each shop for its button | built, not merged (CM-073) |
| MX-014 | S3 | API error text | Two of Medusa's own sentences about stock said nothing useful to a shopper, and one named ids. | CX-05 | This team | built, not merged (CM-073) |
| MX-015 | S3 | Staff alerts | Alerts named the order, but not when, and said which page to look for instead of linking to it. | CE-07 | This team | built, not merged (CM-073) |

## History

- 24 Dec 2026: status of MX-001, MX-005 and MX-011 brought up to date (CM-038).
- 24 Dec 2026: MX-008 first measurement, local (`scripts/measure-speed.mjs`).
- 21 Dec 2026: baseline recorded (MX-001 to MX-012).
- 21 Dec 2026: PRs 21 and 23 deployed on staging; the paid-without-order job ran at 20:00 UTC (0 checked, 0 gaps).
- 21 Dec 2026: MX-002 flag, MX-006 message and MX-007 delivery check built (CI).
- 21 Dec 2026: MX-001 check built (`src/jobs/paystack-reconcile.ts`): every 15 minutes, Paystack payments without a Medusa order alert `ALERT_WEBHOOK_URL`.
