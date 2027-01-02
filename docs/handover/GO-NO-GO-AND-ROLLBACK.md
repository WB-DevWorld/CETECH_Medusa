# Go/no-go checklist and rollback plan

For the production launch (PRODUCTION-LAUNCH-RUNBOOK.md). Written 18 Dec 2026, updated 23 Dec for the launch (LAUNCH-26-DECEMBER.md), whose new date is not set. Every line is a **yes** before the owner types **GO**. A **no** on a line marked ⛔ stops the launch; a line marked ⚠ may be accepted by the owner in writing, with the reason noted in NEXT-ACTIONS.md.

## A. Staging accepted (before production is touched)

- [ ] ⛔ A Paystack **test** charge ran end to end from Matlao staging: hosted page, paid with a test card or MoMo, order in Medusa with payment captured, the amount exact.
- [ ] ⛔ Paystack's test webhook reached staging (200 in the Paystack dashboard).
- [ ] ⛔ Products came from the Bridge into staging (not typed by hand) with prices and stock, and Matlao staging shows and sells them.
- [ ] ⚠ A paid staging order became a draft Sales Order in staging ERPNext for the right company.
- [ ] ⛔ A staging backup was restored into a scratch database with matching counts (done 18 Dec; repeat if the schema changed).
- [ ] ⛔ CI is green on the `main` commit to be deployed.

## B. Production ready (after runbook steps 1 to 9)

Settings and server
- [x] ⛔ `https://<production domain>/health` answers OK, with a valid certificate. **Checked from GitHub, 23 Dec, 23:28.**
- [ ] ⛔ All services run (on every new server); `medusa` is healthy; its log has no `Medusa will not start`.
- [ ] ⛔ Production secrets are new (not staging's) and typed by the owner; Autodeploy is off; Isolated Deployments on.
- [ ] ⛔ The readiness check (`launch-readiness.js`) prints **READY**, apart from the Paystack test-mode warning before step 10. Its warnings have been read.

The three new servers (LAUNCH-26-DECEMBER.md, Part 3A)

Rehearsed 23 Dec on three pretend servers on one machine ([PR 43](https://github.com/WB-DevWorld/CETECH_Medusa/pull/43)): saving paused 6 to 30 seconds and every confirmed basket was kept. That ticks nothing below: each line needs the **real** servers.

- [ ] ⛔ All of the lines below: the shop does not open before the new servers pass (the owner, 23 Dec, 20:53).
- [x] ⛔ Each server was switched off in turn; the shop came back by itself every time. Longest pause in saving: 30 / 19 / 12 seconds. **Crashed in turn on 24 Dec, 00:16 to 00:26, by the servers thread.**
- [x] ⛔ No test order was lost, and each server rejoined by itself. (One that lost its whole disk needs the replacement steps in PRODUCTION-CLUSTER.md.) **Every confirmed basket kept (393, 539 and 462) and the three databases equal. Baskets, not orders; the wiped disk was only rehearsed.**
- [ ] ⛔ A Paystack **test** payment made during a takeover ends as one paid order.
- [ ] ⛔ All of this went through the real load balancer.
- [x] ⛔ An off-site dump from the new servers was restored, with equal counts. **24 Dec, 00:02: 153 tables. Repeated 12:42 with an encrypted copy from the first server: 153 tables, the same contents as the live database.**
- [ ] ⛔ Takeover and lost-server alerts reached the owner's phone.
- [x] ⛔ Production's data was moved with a dump, the row counts matched, and today's `medusa` service is stopped, not deleted. **23 Dec, 23:44: 151 of 151 tables; the old service stopped 23:57.**
- [ ] ⛔ The public name reaches the new servers, with a valid certificate that renews by itself.
- [ ] ⛔ Databases and Redis can't be reached from the internet.
- [ ] ⛔ Paystack's IP whitelist is off, or holds the new servers' outgoing addresses.
- [ ] ⛔ The practice order was made **after** the move.

Payments
- [ ] ⛔ The Paystack business is activated for **live** payments; MoMo and card are enabled.
- [ ] ⛔ The live webhook URL and callback URL are set in the Paystack dashboard (runbook step 7).
- [ ] ⛔ The rehearsal order on production (test key) was paid, checked and cancelled.
- [ ] ⛔ The Ghana region offers Paystack only (no `pp_system_default`); the readiness check confirms.

Products, companies and orders
- [ ] ⛔ Real products from the production Bridge are published, with GHS prices and stock at the right company location; no sample or smoke-test products.
- [ ] ⛔ Each company that sells has its real **production** ERPNext names on its stock location (warehouse, cost centre, company); `placeholder` false.
- [ ] ⚠ Each selling company has its tax and delivery accounts (else the Bridge holds its orders for a person).
- [ ] ⛔ The Bridge's production connection passes Test the connection with its own key (Settings, Commerce Bridge), and the Bridge team is ready to switch on order sync at launch.
- [x] ⛔ The Matlao shop channel sells from the Consolidated Businesses store only (CM-028); `channel-company.js` has run on production. **23 Dec, 23:52.**
- [ ] ⛔ The delivery choices Matlao shows are the ones Medusa offers, with the owner's prices (CM-031), and the old GHS 30 Delivery is on or off as the owner said.
- [ ] ⚠ Tax shown inside the price as VAT 15, NHIL 2.5 and GETFund 2.5 (CM-011, GHANA-TAX.md); the readiness check confirms `tp_ghana_ghana` and warns if any company's tax is off.

Backups and monitoring
- [ ] ⛔ On the servers that will be live: a dump was written after the move, on each of them; the off-site volume backup ran once and the file is in the bucket.
- [x] ⛔ A restore of a production dump into a scratch database matched counts. **24 Dec, 00:02.**
- [x] ⛔ A test alert from the new servers reached the owner. **24 Dec, sent 13:05, confirmed by the owner 13:08. The new servers' watcher sends no start line.**
- [ ] ⚠ The external uptime check (GitHub workflow or uptime service) is green.

People
- [ ] ⛔ Admin users on production: the owner and only the people the owner named; no test users.
- [ ] ⚠ Every admin user has the second sign-in step, and `STAFF_SECOND_STEP=required` is set (STAFF-SECOND-STEP.md).
- [ ] ⛔ The Matlao team has the production URL and "Matlao API" key (handed privately) and is ready to switch `MATLAO_SHOP_STORES` on Matlao production.
- [ ] ⛔ Someone from each team is reachable for the next two hours: the owner, the Matlao team, the Bridge team, and the agent.
- [ ] ⛔ The owner types **GO** in the project thread.

Parts with their own decision (a "no" keeps that part off and does not stop the shop)
- [ ] **Manual MoMo:** `MOMO_ACCOUNT_*` stay empty unless PR 33 is merged and tested on staging, Matlao shows an order as paid only when Medusa says `confirmed`, production ERPNext has Bridge 0.21.0 or later. No name is needed for who checks payments (the owner, 23 Dec).
- [ ] **Matlao's plans:** `MATLAO_PLANS_SECRET` stays empty unless a plan was bought and refunded on staging with a Paystack test card, and it became a draft Sales Order for the plan company with no delivery.

## C. After the live switch (runbook steps 10 to 12)

- [ ] ⛔ After the live key: no test-mode warning, readiness **READY**.
- [ ] ⛔ First real order: Paystack live success and webhook 200; Medusa order captured with the exact amount; right company; stock reserved; the member sees it in Matlao.
- [ ] ⚠ A draft Sales Order for it in production ERPNext within the hour.
- [ ] No alert in the first hour; `/health` green.

## Rollback plan

Pick the smallest step that stops the harm. Every step keeps the data. **Never** delete a volume or drop the database without the owner's word.

### A server is lost (new servers)

The takeover is automatic: do nothing first. Check `/health`, the takeover alert, and that the lost server rejoined. With one server gone the shop has less protection until it is back. If the shop does not answer within 5 minutes: R0, then the steps for the new servers. Going back to the old server is possible only before the first real order.

### R0. Pause sales (seconds to minutes; touches no Medusa setting)

**When:** anything looks wrong with what customers see or pay: wrong prices, wrong stock, checkout failing, a payment mismatch alert, a paid Paystack transaction without a Medusa order.

**How:** the Matlao team removes the `cetech` store from Matlao production's `MATLAO_SHOP_STORES` (or the owner's Matlao admin switch for that store, if Matlao has one) and redeploys Matlao. The shop stops listing CETECH goods; nobody can start a new checkout. Medusa keeps running, so payments already started still complete and Paystack webhooks still land. Undo: put the entry back.

### R1. Bad Medusa deploy (minutes)

**When:** a later deploy breaks Medusa (errors, refusal at boot that cannot be fixed by a setting).

**How:**
1. A boot refusal (`Medusa will not start with these settings`) is a setting: fix the listed variable and Deploy. Nothing else is needed.
2. A code problem: R0 first if customers are affected. On GitHub make a branch at the last good commit (the one noted at the previous deploy), for example `rollback/<short sha>`. In the production Compose service set **Branch** to it and press **Deploy**. Check `/health`, the log and the readiness check. Fix forward on `main` through staging, then set the branch back to `main` and deploy.
3. Medusa's database migrations go forward only. The launch version is Medusa 2.24.3, on production since 24 Dec. The launch adds our own tables only (plan payments, manual MoMo, and those of the January release); the version of 19 Dec was started on a database updated to `70f6658` and worked (rehearsal of 23 Dec, not on production's data). A later upgrade must be rehearsed on staging and have a fresh dump taken just before.

### R2. Payments wrong (minutes)

**When:** an amount or currency mismatch (the provider refuses the order and logs it), a Paystack success without an order, or the webhook failing.

**How:** R0. Then compare the Paystack live dashboard (Transactions) with Medusa Admin orders for the period. A customer who paid without an order is **refunded in the Paystack dashboard** (Medusa has no order to refund; with an order, refund in Medusa Admin, STAFF-GUIDE-ORDERS.md) or the order is completed by hand with the owner. A webhook failing after a key change: check that the key in Dokploy is the live key whose webhook it is, and redeploy.

**Key exposed:** in the Paystack dashboard generate a new live secret key, type it into Dokploy, Deploy. The old key stops at once, **for every shop on that Paystack account**: give the other teams the new key by a private channel in the same hour.

### R3. Data damaged (an hour)

**When:** orders, products or settings in Medusa are wrong in a way that cannot be fixed in the admin.

**How** (commands for today's single server; on the new ones restore only on the database in charge, by their own steps, and never while a takeover can happen): R0; stop the Bridge's production connection (Bridge team). Take a fresh dump first (in `medusa-backup`: `pg_dump -h medusa-postgres -U medusa -d cetech_medusa -Fc -f /backups/before-restore-$(date -u +%Y%m%dT%H%M%SZ).dump`). With the owner's word: restore the chosen dump into a new database beside the live one, compare, stop `medusa` (Stop, not Delete), swap the two names, start `medusa` (the exact steps: DEPLOYMENT-AND-INFRASTRUCTURE.md, "Backups and restore", step 3; never restore over the live database). Orders paid after that dump must be found again from the Paystack dashboard and ERPNext's draft Sales Orders. Products and stock come back from the Bridge on its next run. Work through step 4 of those restore steps before opening again.

### R4. Full stop (minutes)

**When:** the owner decides to take the shop down.

**How:** R0; the Bridge team switches off the production Medusa connection; in Dokploy press **Stop** on the `medusa` Compose service (not Delete; volumes stay). Paystack: leave the webhook, nothing is charged without a checkout. Starting again: Deploy, then the readiness check, then undo R0.

### Who decides

The owner decides R0 to R4. An agent may suggest one and prepares it; it acts on production only after the owner's typed approval for that step. R0 is done by the Matlao team on the owner's word.
