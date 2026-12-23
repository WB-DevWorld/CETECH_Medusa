# Go/no-go checklist and rollback plan

For the production launch (PRODUCTION-LAUNCH-RUNBOOK.md). Written 18 Dec 2026. Every line is a **yes** before the owner types **GO**. A **no** on a line marked ⛔ stops the launch; a line marked ⚠ may be accepted by the owner in writing, with the reason noted in NEXT-ACTIONS.md.

## A. Staging accepted (before production is touched)

- [ ] ⛔ A Paystack **test** charge ran end to end from Matlao staging: hosted page, paid with a test card or MoMo, order in Medusa with payment captured, the amount exact.
- [ ] ⛔ Paystack's test webhook reached staging (200 in the Paystack dashboard).
- [ ] ⛔ Products came from the Bridge into staging (not typed by hand) with prices and stock, and Matlao staging shows and sells them.
- [ ] ⚠ A paid staging order became a draft Sales Order in staging ERPNext for the right company.
- [ ] ⛔ A staging backup was restored into a scratch database with matching counts (done 18 Dec; repeat if the schema changed).
- [ ] ⛔ CI is green on the `main` commit to be deployed.

## B. Production ready (after runbook steps 1 to 9)

Settings and server
- [ ] ⛔ `https://<production domain>/health` answers OK, with a valid certificate.
- [ ] ⛔ All five services run; `medusa` is healthy; its log has no `Medusa will not start`.
- [ ] ⛔ Production secrets are new (not staging's) and typed by the owner; Autodeploy is off; Isolated Deployments on.
- [ ] ⛔ The readiness check (`launch-readiness.js`) prints **READY**, apart from the Paystack test-mode warning before step 10. Its warnings have been read.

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
- [ ] ⚠ Delivery GHS 30 flat and free pickup are right for launch (CM-007). Tax shown inside the price as VAT 15, NHIL 2.5 and GETFund 2.5 (CM-011, GHANA-TAX.md); the readiness check confirms `tp_ghana_ghana` and warns if any company's tax is off.

Backups and monitoring
- [ ] ⛔ `medusa-backup` wrote a dump after the seed; the off-site volume backup ran once and the file is in the bucket.
- [ ] ⛔ A restore of a production dump into a scratch database matched counts.
- [ ] ⛔ The alert channel received the monitor's start line; a test alert reached the owner's phone.
- [ ] ⚠ The external uptime check (GitHub workflow or uptime service) is green.

People
- [ ] ⛔ Admin users on production: the owner and only the people the owner named; no test users.
- [ ] ⛔ The Matlao team has the production URL and "Matlao API" key (handed privately) and is ready to switch `MATLAO_SHOP_STORES` on Matlao production.
- [ ] ⛔ Someone from each team is reachable for the next two hours: the owner, the Matlao team, the Bridge team, and the agent.
- [ ] ⛔ The owner types **GO** in the project thread.

## C. After the live switch (runbook steps 10 to 12)

- [ ] ⛔ After the live key: no test-mode warning, readiness **READY**.
- [ ] ⛔ First real order: Paystack live success and webhook 200; Medusa order captured with the exact amount; right company; stock reserved; the member sees it in Matlao.
- [ ] ⚠ A draft Sales Order for it in production ERPNext within the hour.
- [ ] No alert in the first hour; `/health` green.

## Rollback plan

Pick the smallest step that stops the harm. Every step keeps the data. **Never** delete a volume or drop the database without the owner's word.

### R0. Pause sales (seconds to minutes; touches no Medusa setting)

**When:** anything looks wrong with what customers see or pay: wrong prices, wrong stock, checkout failing, a payment mismatch alert, a paid Paystack transaction without a Medusa order.

**How:** the Matlao team removes the `cetech` store from Matlao production's `MATLAO_SHOP_STORES` (or the owner's Matlao admin switch for that store, if Matlao has one) and redeploys Matlao. The shop stops listing CETECH goods; nobody can start a new checkout. Medusa keeps running, so payments already started still complete and Paystack webhooks still land. Undo: put the entry back.

### R1. Bad Medusa deploy (minutes)

**When:** a later deploy breaks Medusa (errors, refusal at boot that cannot be fixed by a setting).

**How:**
1. A boot refusal (`Medusa will not start with these settings`) is a setting: fix the listed variable and Deploy. Nothing else is needed.
2. A code problem: R0 first if customers are affected. On GitHub make a branch at the last good commit (the one noted at the previous deploy), for example `rollback/<short sha>`. In the production Compose service set **Branch** to it and press **Deploy**. Check `/health`, the log and the readiness check. Fix forward on `main` through staging, then set the branch back to `main` and deploy.
3. Medusa's database migrations go forward only. Production runs 2.24.0 since 19 Dec. 2.24.3 adds one column with a default (`product_product_option.rank`), which 2.24.0 ignores, so going back to 2.24.0 code is safe. Any upgrade is rehearsed on staging first, with a fresh dump taken just before it reaches production.

### R2. Payments wrong (minutes)

**When:** an amount or currency mismatch (the provider refuses the order and logs it), a Paystack success without an order, or the webhook failing.

**How:** R0. Then compare the Paystack live dashboard (Transactions) with Medusa Admin orders for the period. A customer who paid without an order is **refunded in the Paystack dashboard** (refunds are not automated in Medusa yet) or the order is completed by hand with the owner. A webhook failing after a key change: check that the key in Dokploy is the live key whose webhook it is, and redeploy.

**Key exposed:** in the Paystack dashboard generate a new live secret key, type it into Dokploy, Deploy. The old key stops at once.

### R3. Data damaged (an hour)

**When:** orders, products or settings in Medusa are wrong in a way that cannot be fixed in the admin.

**How:** R0; stop the Bridge's production connection (Bridge team). Take a fresh dump first (in `medusa-backup`: `pg_dump -h medusa-postgres -U medusa -d cetech_medusa -Fc -f /backups/before-restore-$(date -u +%Y%m%dT%H%M%SZ).dump`). With the owner's word: stop `medusa` (Stop, not Delete), restore the chosen dump (`pg_restore … --clean --if-exists --no-owner`, DEPLOYMENT-AND-INFRASTRUCTURE.md, "Backups and restore"), start `medusa`. Orders paid after that dump must be found again from the Paystack dashboard and ERPNext's draft Sales Orders. Products and stock come back from the Bridge on its next run.

### R4. Full stop (minutes)

**When:** the owner decides to take the shop down.

**How:** R0; the Bridge team switches off the production Medusa connection; in Dokploy press **Stop** on the `medusa` Compose service (not Delete; volumes stay). Paystack: leave the webhook, nothing is charged without a checkout. Starting again: Deploy, then the readiness check, then undo R0.

### Who decides

The owner decides R0 to R4. An agent may suggest one and prepares it; it acts on production only after the owner's typed approval for that step. R0 is done by the Matlao team on the owner's word.
