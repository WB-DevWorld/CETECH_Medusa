# History, 18 to 21 Dec 2026

The dated session notes that used to be in NEXT-ACTIONS.md, kept as they were written. Many "next" lines here are done or out of date: [NEXT-ACTIONS.md](NEXT-ACTIONS.md) is the current page. Do not add to this file.

## 21 Dec 2026, quality fixes MX-002, MX-006, MX-007

Built (CI-tested): a paid order with a line whose product left the shop after it was in the basket is marked with order metadata `lines_not_in_shop`, logged and alerted (`src/subscribers/order-lines-outside-channel.ts`, MX-002); the channel-guard refusal names products in plain words instead of variant ids (MX-006, contract section 5a); the smoke test checks the GHS 30 delivery and switching to pickup (MX-007). Next: confirm on staging after autodeploy.

## 21 Dec 2026, paid-without-order check (MX-001)

Built: a Medusa scheduled job (`src/jobs/paystack-reconcile.ts`) that every 15 minutes lists Paystack's successful payments of the last 48 hours started by this Medusa (metadata `source: matlao-shop`), looks each reference up in `payment_session` and its order, and alerts `ALERT_WEBHOOK_URL` about any payment over 20 minutes old with no order (reference, amount, time, cart id or refusal reason; no customer details). Read-only. Manual run: `medusa exec ./src/scripts/paystack-reconcile.js`. Tested in unit tests; CI runs its SQL on the real schema. Next: deploy on staging (autodeploy from main), run the script once in the medusa container, and check the log line `paystack-reconcile:` appears every 15 minutes. Staging alerts only if its `ALERT_WEBHOOK_URL` is set.

## 21 Dec 2026, quality standard adopted (CM-027)

The owner chose to apply Chameleon, the product experience and quality standard, to Medusa. Added `docs/quality/`: the adoption record (service promises, handoff check, how the 34 requirements apply to a backend, draft performance budgets), the experience audit with the first baseline (12 findings, MX-001 to MX-012), and the quality gate, now in `.github/pull_request_template.md`. Biggest findings: no check for a paid Paystack transaction without a Medusa order (MX-001, S1), and no returns or refunds anywhere (MX-005, S1). Next, each only on the owner's word: build the paid-without-order check (MX-001), flag paid lines that left the channel (MX-002), give the channel-guard error plain words (MX-006), assert the delivery amount in the smoke test (MX-007), measure the budgets (MX-008).

## 19 Dec 2026, staging sign-off check

Staging runs main (560d7c9), healthy; tax region `tp_ghana_ghana`; locations `cetech` and `cb`. Found: the seed's rename of `consolidated` to `cb` skipped products, so the sample paint kept `consolidated` (no tax lines, and Matlao staging order 17 carried the old word). Fixed: `renameCompany` now renames products too; run the seed once on staging after deploying. Signed order webhooks stay off on staging (`BRIDGE_WEBHOOK_URL`/`SECRET` empty); the Bridge's hourly read covers orders.

## 19 Dec 2026, Ghana tax lines from ERPNext

Medusa shows each company's tax lines (VAT 15%, NHIL 2.5%, GETFund 2.5% today) on carts and orders, inside the tax-inclusive price; ERPNext sets them through the Bridge with `POST /admin/bridge/tax-lines` (GHANA-TAX.md, CM-022, CM-023). New for Matlao: `GET /store/carts/:id/tax-split`, `GET /store/orders/:id/tax-split` (storefront contract, call 8). Consolidated Businesses' short word is now `cb`. On any database seeded before this change, **run the seed once after deploying** (moves the tax region to `tp_ghana_ghana`, renames `consolidated` to `cb`). Next: the ERPNext team builds the Bridge's sending of tax lines and books the three lines from `tax_lines`; the Matlao team shows the split on basket, checkout and receipt.

## 19 Dec 2026, production deployed on the Paystack test key (not launched)

Done on production with the owner's typed approvals: deployed from `main` with `ops/compose.production.yml` (all containers healthy, autodeploy off); seed run twice (Ghana region with Paystack only, tax region, both locations, keys; nothing made twice); ERPNext names set on both locations (CETECH and Consolidated Businesses, company `cb`; both sell at launch); the owner's admin invite made; off-site volume backups to a bucket set up by the owner; a backup restored into a scratch database with matching counts (scratch dropped); `STORE_CORS` limited to the Matlao shop; `ALERT_WEBHOOK_URL` set (alerts on); the Bridge connected by the ERPNext team (products as drafts, order reading off). Readiness (19 Dec 14:54): NOT READY, one problem: no published products. Warnings: Paystack test mode; no `erpnext_tax_account` (fine, tax lines come from the Bridge).

Next, in order: (1) the Bridge sends products and the owner publishes the checked ones; (2) practice order with a Paystack test card from the Matlao shop, then cancel it; (3) the ERPNext team switches Bridge order reading on; (4) GO with the owner's typed approval: live key into `PAYSTACK_SECRET_KEY`, remove `PAYSTACK_ALLOW_TEST_KEY`, redeploy, live webhook and callback at Paystack, readiness READY; (5) the Matlao team switches their shop over. Unconfirmed: the uptime workflow's GitHub secrets. Optional: `MONITOR_PUBLISHABLE_KEY` on production.

## 18 Dec 2026, production launch prepared (not deployed)

Built and merged for the launch on 19 Dec evening; production not touched. `ops/compose.production.yml` (MEDUSA_ENV=production, dumps every 6 hours kept 30 days, `medusa-monitor`, capped logs, autodeploy off); the server refuses unsafe settings at boot (`src/lib/launch-checks.ts`: live key only on production, test key on production only with `PAYSTACK_ALLOW_TEST_KEY=true`, https and no staging addresses, no manual payment or samples); read-only readiness check `src/scripts/launch-readiness.ts`; 5xx alerts to `ALERT_WEBHOOK_URL`; external uptime workflow (`.github/workflows/uptime.yml`, idle until the `PROD_MEDUSA_URL` secret is set). Docs: PRODUCTION-LAUNCH-RUNBOOK.md, GO-NO-GO-AND-ROLLBACK.md, MONITORING.md, LAUNCH-OWNER-TODO.md. Next: the owner's items in LAUNCH-OWNER-TODO.md (biggest: the Bridge on production ERPNext, Paystack live activation, the bucket, the alert channel); then the runbook from step 1 with the owner's typed approvals.

## 18 Dec 2026, staging sign-off list

Plan (the owner, 18 Dec): finish staging on the morning of 19 Dec, launch to production that evening. Production is prepared in a separate thread.

Done on staging: deploy from main with autodeploy; health over https; seed (runs again without changes); sample products; smoke checkout with reservation and release; daily dumps and one restore test; the owner's admin user; the Bridge key made; the Bridge key page (PR 7) and the CETECH location's ERPNext staging names (PR 8) deployed; Paystack test key and callback set, a Paystack session opened; the Paystack test webhook registered by the owner. The webhook route answers 200 over https, and an unsigned call is ignored (the provider checks Paystack's signature).

Still needs the owner for sign-off:
1. Type the Bridge key into the Bridge's staging Store Connection and press Test the connection.
2. Give the Matlao team the staging https address and the "Matlao API" key, so they switch `MATLAO_SHOP_STORES` and place one order paid on Paystack's hosted page with a Paystack test card. Then an agent checks the order's company, reservation, delivery line and payment capture.
3. Off-site backup: an S3-compatible bucket's keys typed into Dokploy, or a decision that staging keeps local dumps only.
4. When the ERPNext team's webhook receiver (Bridge PR 37) is live on staging: type `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET` into Dokploy's Environment.
5. For production (asked by the ERPNext team): which cost centre the Medusa shop books to.

## 18 Dec 2026, location names for the Bridge

`src/scripts/set-location-erpnext.ts` sets a company location's ERPNext names from the environment (MEDUSA-FOR-THE-BRIDGE.md, section 4). On staging, the CETECH location gets the ERPNext staging names the ERPNext team gave (company "CETECH Ghana"); the Consolidated location stays as it is and the Bridge sets it aside on staging. Signed order webhooks checked against Bridge PR 37's receiver: same headers, signature, topics and body. Open question for the owner (from the ERPNext team): which cost centre the Medusa shop books to on production.

## 18 Dec 2026, Bridge key page

The owner made the Bridge's key on staging with the terminal command (18 Dec). Medusa Admin now has **Settings, Commerce Bridge**: make a new Bridge key (shown once, made for the Bridge's user, never switches off the current key), see the live keys, revoke one. People only; API keys are refused. Tested in CI (`scripts/smoke-bridge.mjs`, section 6). Next: the owner types the key into the Bridge's Store Connection (Medusa Secret API Key, Read and Write) and presses Test the connection.

## 18 Dec 2026, Paystack test key on staging

The owner typed the Paystack test key and callback on staging and accepted their admin invite; the Bridge key was made. After redeploy and re-seed, the Ghana region offers `pp_matlao-paystack_paystack` and `pp_system_default`, and a Paystack session for one sample item (GHS 450) returned a hosted page on checkout.paystack.com (amount 45000 pesewas, GHS). Paystack refuses `.test` email addresses, so use a real-looking domain in tests. Not yet done: paying on the hosted page with a Paystack test card and completing the cart; registering the webhook in the Paystack dashboard (`https://<staging>/hooks/payment/matlao-paystack_paystack`); the Matlao switch-over.

## 18 Dec 2026, staging deployed

Staging is deployed and tested (CURRENT-STATE-AUDIT.md). Waiting on the owner: (1) their own admin user (`medusa user -e <email> --invite`, or with a password they type, in the `medusa` container terminal); (2) run `medusa exec ./src/scripts/bridge-access.js` there and type the key into the Bridge; (3) pass the staging https address and the "Matlao API" key to the Matlao team, who switch `MATLAO_SHOP_STORES` and place a simulated order; (4) Paystack test key and `PAYSTACK_CALLBACK_URL`; (5) an S3 bucket's keys for the off-site volume backup. Known: the first dump of a fresh deploy is taken before migrations and is empty; `medusa exec` prints a harmless "Cannot find module 'ts-node'".

## 18 Dec 2026, Bridge readiness

Step 9 is built and merged: the Bridge's own admin user and key script, a route allow-list that holds its key to exactly what Bridge PRs 32/34/36 call, signed order webhooks (off until configured), and fulfilment intake checked end to end in CI. Page for both teams: `MEDUSA-FOR-THE-BRIDGE.md`. Next, once staging is deployed (another thread): the owner runs `medusa exec ./src/scripts/bridge-access.js` in the staging container and types the printed key into the Bridge's staging Store Connection; give the ERPNext team the staging https address and `MEDUSA-FOR-THE-BRIDGE.md`; ask them for a Medusa webhook receiver (section 2 of that page), then set `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET` on staging. Not tested against the real Bridge yet.

## 18 Dec 2026, later

PR 2 merged. Daily database dumps built into the compose file (`medusa-backup`, 14 days kept); off-site copy and a restore test wait for staging to be deployed and for the owner's storage keys. The Bridge work is in the section above.

## 18 Dec 2026, afternoon

The owner answered the open questions (DECISION-REGISTER.md CM-005 to CM-013) and chose the staging subdomain. `ops/compose.dokploy.yml` is built and checked in CI; set-up steps are in DEPLOYMENT-AND-INFRASTRUCTURE.md, "Dokploy". Next: the owner adds the DNS record and either gives an agent Dokploy access or follows those steps; then seed, admin user, sample products, smoke checkout on staging; then backups; then the Bridge's admin user, its route allow-list and key.

## 18 Dec 2026, verification done

Steps 1 to 4 below are done: the handover was checked against the code, CI, Matlao's side and the other team's repos. Differences were corrected in this folder (the Bridge's Medusa adapter is merged; the stock rule and draft Sales Orders are decided). The servers were not reachable from the agent's container, so their state is UNKNOWN. Next: step 5, after the owner answers the open questions. Update 18 Dec: the ERPNext team built product publishing (Bridge PR 36) and waits for our staging https address and a limited admin key, so the staging domain is now the first blocker.

## As of 18 Dec 2026 (handover)

1. Read `AGENTS.md` and every file in `docs/handover/`. Verify the claims against the code, the CI run and (when you have access) the servers. Note any difference.
2. Read the Matlao side of the contract in `WB-DevWorld/ContentDomains` (public): `apps/api/src/shop/medusa.ts`, `stores.ts`, the Medusa parts of `shop.service.ts`, and `docs/API-CONTRACT.md` ("Connected stores", "What connected stores pay"). Don't change that repo.
3. Skim the other team's repos for context only: `CETECH-ERPNext` (`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/CONNECTIONS.md`), `cetech_commerce_bridge` (`docs/JOBS.md`, `STOCK.md`, `ORDERS.md`), and closed PR 22. Don't change them.
4. Send the owner one short report: what you took over, what you verified, and the numbered questions in `OPEN-ISSUES-AND-BLOCKERS.md`.
5. Write `ops/compose.dokploy.yml` (see `DEPLOYMENT-AND-INFRASTRUCTURE.md`), check it with `docker compose config`, and add it to CI's image job.
6. With the owner's domain: deploy to the new staging project; migrate, seed, admin user, sample products, smoke checkout on the server. Set up daily Postgres backups and test one restore.
7. Hand the owner the staging URL and "Matlao API" key for the Matlao team. Ask the Matlao project to switch `MATLAO_SHOP_STORES` and place a simulated order. Check the order's company, reservation and delivery line.
8. With a Paystack test key: run a real test charge end to end; register the webhook.
9. ~~Prepare for the Bridge team~~ Built 18 Dec (see top). Left: run the key script on staging once it is deployed.
