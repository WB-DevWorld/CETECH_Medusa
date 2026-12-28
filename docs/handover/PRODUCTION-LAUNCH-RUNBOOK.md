# Production launch runbook

How CETECH Medusa goes live on the production Dokploy server. Written 18 Dec 2026 for the launch planned on **19 Dec 2026, evening**. **State, 23 Dec:** steps 1 to 6 and 9 were done on production on 19 Dec with the Paystack test key; no products were published, so steps 7 (live), 8 and 10 to 12 are left. For the launch on **26 Dec 2026** follow [LAUNCH-26-DECEMBER.md](LAUNCH-26-DECEMBER.md), which points back here for the details.

**New servers (the owner, 23 Dec, 20:47):** the launch runs on three new servers. The steps below describe today's single server; the move is LAUNCH-26-DECEMBER.md, Part 3A. On the new servers use their own steps wherever a command names `medusa-postgres` or `medusa-backup`.

This repository is public: the production server's address, the Dokploy dashboard link and the production domain are in the owner's project notes, never here. Below they are `<production domain>` (the Medusa production subdomain) and `<production server>`.

**Rules for the whole launch.** Production is touched only with the owner's typed approval in the current session, one approval per action (AGENTS.md rule 3). The owner types every secret and key. Never delete a volume. Staging stays as it is.

Read with: [GO-NO-GO-AND-ROLLBACK.md](GO-NO-GO-AND-ROLLBACK.md) (the checklist and how to undo), [MONITORING.md](MONITORING.md), [LAUNCH-OWNER-TODO.md](LAUNCH-OWNER-TODO.md) (what only the owner can give).

## How production differs from staging

| | Staging (`ops/compose.dokploy.yml`) | Production (`ops/compose.production.yml`) |
|---|---|---|
| `MEDUSA_ENV` | empty | `production`, fixed in the file |
| Paystack | test key | **live** key (a test key only with `PAYSTACK_ALLOW_TEST_KEY=true`, for the rehearsal) |
| Simulated payment, sample products, smoke test | allowed | **refused** by the server and the scripts |
| Database dumps | daily, 14 days | every 6 hours, 30 days |
| Monitoring | log only | `medusa-monitor` + 5xx alerts + external uptime check |
| Logs | Docker default | capped at 5 × 20 MB per container |
| Autodeploy | on (every push to `main`) | **off**: deploys only when someone presses Deploy |

### What the server refuses (`src/lib/launch-checks.ts`)

With `MEDUSA_ENV=production`, Medusa will not start, and its log lists every problem at once, if: the Paystack key is missing, is not a secret key, or is a test key (unless `PAYSTACK_ALLOW_TEST_KEY=true`); any of `MEDUSA_BACKEND_URL`, `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS`, `PAYSTACK_CALLBACK_URL` is not https, is localhost, or contains `staging`; `JWT_SECRET` or `COOKIE_SECRET` is shorter than 32 characters or they are equal; `DATABASE_URL` or `REDIS_URL` is empty; `MEDUSA_ALLOW_MANUAL_PAYMENT` or `MEDUSA_ALLOW_SAMPLES` is `true`; `BRIDGE_WEBHOOK_URL` is set and not https. Everywhere else (staging, laptops, CI) a **live** key is refused. The seed never offers the simulated payment on production; the sample and smoke-test scripts refuse to run.

## The plan for 19 Dec (history; not used)

| When (Ghana time) | What | Who |
|---|---|---|
| Morning | Staging finished and accepted (other thread): Paystack test charge end to end from Matlao, webhook, Bridge products and orders, restore proven | Owner, agents, Matlao and ERPNext teams |
| Early afternoon | Steps 1 to 3 below: DNS, Compose service, secrets (rehearsal mode, Paystack **test** key) | Owner types; agent guides |
| Afternoon | Steps 4 to 9: deploy, seed, admin, Bridge key and products, Matlao key, Paystack webhooks, backups, monitoring. Rehearsal order with a Paystack test card | Owner, agent, Bridge team |
| Evening | Go/no-go (GO-NO-GO-AND-ROLLBACK.md). On GO: step 10 (live key), step 11 (Matlao switch), step 12 (first real order) | Owner says GO in writing |

## Step 0. Before touching production

- Staging accepted (go/no-go section A).
- The owner has the items in [LAUNCH-OWNER-TODO.md](LAUNCH-OWNER-TODO.md), at least: the Paystack business activated for live payments, production ERPNext with the Bridge (and PIM) installed, the off-site bucket keys, an alert channel.
- On the production server: at least 6 GB free disk and 2 GB free memory (Dokploy, server monitoring tab). The image is about 1.3 GB; Postgres and Redis about 0.6 GB at start.
- Note the commit on `main` you will deploy (`git log -1` or GitHub). It is the rollback point for the next deploy.

## Step 1. DNS (owner)

Add an **A record** for `<production domain>` pointing at `<production server>`, the same way as the staging record (same DNS provider; same proxy setting and SSL mode as staging's, so Let's Encrypt works the same). Check: `nslookup <production domain>` answers.

## Step 2. The Compose service (owner, or agent with the owner's approval)

In the production Dokploy, project **CETECH_Medusa**, production environment:

1. **Create Service, Compose.** Name `medusa`. Provider GitHub, repository `WB-DevWorld/CETECH_Medusa`, branch `main`, **Compose Path `./ops/compose.production.yml`**.
2. **Autodeploy: OFF.** (Production must not change when someone merges to `main`.)
3. **Advanced: Isolated Deployments ON.**

## Step 3. Environment tab (the owner types every value)

Make each secret with `openssl rand -hex 32` (a new value for each; never staging's).

| Variable | Value |
|---|---|
| `POSTGRES_PASSWORD` | new secret (hex only, it goes in a URL) |
| `JWT_SECRET` | new secret |
| `COOKIE_SECRET` | new secret (different) |
| `MEDUSA_BACKEND_URL` | `https://<production domain>` |
| `ADMIN_CORS` | `https://<production domain>` |
| `AUTH_CORS` | `https://<production domain>` |
| `STORE_CORS` | Matlao production's web address (https). Matlao calls Medusa server to server, so this only matters for a browser; Matlao's address is the safe value |
| `PAYSTACK_SECRET_KEY` | **rehearsal:** the Paystack **test** secret key; **at launch:** the **live** secret key (`sk_live_…`) |
| `PAYSTACK_ALLOW_TEST_KEY` | `true` for the rehearsal only. **Delete this line at launch** |
| `PAYSTACK_CALLBACK_URL` | Matlao **production**'s shop return page (`https://<matlao production>/shop/return/`) |
| `PAYSTACK_CETECH_CALLBACK_URL` | the CETECH shop's return page, `https://cetechbpa.com/intl/payment/return` (CM-035). Empty: that shop can't take Paystack payments |
| `ALERT_WEBHOOK_URL` | the alert channel's webhook (MONITORING.md) |
| `MONITOR_PUBLISHABLE_KEY` | empty now; the "Matlao API" key after step 5 |
| `BRIDGE_WEBHOOK_URL`, `BRIDGE_WEBHOOK_SECRET` | empty until the Bridge has a production receiver (MEDUSA-FOR-THE-BRIDGE.md section 2) |
| `CETECH_ORDER_WEBHOOK_URL`, `CETECH_ORDER_WEBHOOK_SECRET` | empty until the CETECH shop's team asks for it: the shop's public address plus `/order-placed`, https, and a secret typed on both sides |
| `CETECH_ORDER_WEBHOOK_TOPICS` | empty until the shop's team says that its address takes more than `order.placed` (CM-053) |
| `SHOP_TOTALS_SECRETS` | empty until a shop's team asks for its totals of a day (CM-054); then a secret of its own for each shop, typed on both sides |
| `MATLAO_TRACKING_URL`, `MATLAO_TRACKING_STORE_KEY`, `MATLAO_TRACKING_TOKEN` | the Matlao production values if the Matlao team gives them; else empty |

Leave out `MEDUSA_ALLOW_MANUAL_PAYMENT` and `MEDUSA_ALLOW_SAMPLES` entirely.

**Domains tab:** service `medusa`, host `<production domain>`, path `/`, **port 9000**, HTTPS on, certificate **Let's Encrypt**.

## Step 4. Deploy and check (owner's typed approval: "deploy production")

1. Press **Deploy**. The build takes a few minutes; Medusa migrates the empty database on start.
2. Check: `https://<production domain>/health` answers `OK`. Dokploy shows `medusa`, `medusa-postgres`, `medusa-redis`, `medusa-backup`, `medusa-monitor` running, `medusa` healthy.
3. The `medusa` log shows the rehearsal warning `[launch-checks] warning: Paystack is in TEST mode on production`. If instead it says **Medusa will not start with these settings**, fix each listed variable and deploy again.
4. `medusa-backup` log: `backup: wrote /backups/cetech_medusa-….dump` (the first is of the empty database; that is expected).
5. `medusa-monitor` log: `monitor started`; the alert channel receives the same line (if `ALERT_WEBHOOK_URL` is set).

## Step 5. Seed, admin user, Matlao key (in the `medusa` container: Dokploy, `medusa`, Open Terminal)

```sh
cd /srv/.medusa/server
/srv/node_modules/.bin/medusa exec ./src/scripts/seed.js
```

No `NODE_ENV=staging`, no `MEDUSA_ALLOW_MANUAL_PAYMENT`. The seed makes the Ghana region with **Paystack only**, the two companies' stock locations, delivery GHS 30 and free pickup (CM-007), the priced delivery choices (CM-031), the two sales channels and their publishable keys, and **no products**. It prints `Made publishable key "Matlao API" … pk_…`: the owner copies that key (it is shown in Medusa Admin too, Settings, Publishable API Keys). Run the seed a second time: it must make nothing new. The Ghana tax region must use `tp_ghana_ghana` (three tax lines; the readiness check says "Ghana tax shows VAT, NHIL and GETFund"). Each company's tax lines come from ERPNext through the Bridge (`POST /admin/bridge/tax-lines`, GHANA-TAX.md); until it sends them, the default VAT, NHIL and GETFund apply.

Admin user (the owner, with their own password typed in the terminal, or an invite):

```sh
/srv/node_modules/.bin/medusa user -e <owner's email> --invite
```

Keep admin users few: every admin user can do everything (no roles in Medusa open source). No throwaway or test users on production. Each switches on the second sign-in step (STAFF-SECOND-STEP.md).

Then set `MONITOR_PUBLISHABLE_KEY` to the "Matlao API" key in the Environment tab (it lets the monitor check the Store API and Paystack). It takes effect at the next deploy.

## Step 6. Company names for ERPNext and the Bridge's key

1. **ERPNext names** for each company that sells at launch, from the **production** ERPNext (the ERPNext team gives them; never staging's). In the `medusa` terminal, per company:

   ```sh
   LOCATION_COMPANY=cetech ERPNEXT_COMPANY="…" ERPNEXT_WAREHOUSE="…" ERPNEXT_COST_CENTER="…" \
   ERPNEXT_TAX_ACCOUNT="…" ERPNEXT_DELIVERY_ACCOUNT="…" CONFIRMED=yes \
   /srv/node_modules/.bin/medusa exec ./src/scripts/set-location-erpnext.js
   ```

   `LOCATION_COMPANY` is the company's short word: `cetech` or `cb` (Consolidated Businesses). A company that sells nothing at launch may stay a placeholder; the readiness check then only warns.
2. **The Bridge's key:** Medusa Admin on `https://<production domain>/app`, **Settings, Commerce Bridge, Make the Bridge's key**. The owner copies it (shown once) into the **production** Bridge's Store Connection: Medusa address `https://<production domain>`, Medusa Secret API Key, Read and Write. Press the Bridge's **Test the connection**.
3. **Products:** the Bridge team switches on product publishing for the production connection. Products arrive as **drafts** (Bridge PR 36); they are published by the Bridge or by the owner in Medusa Admin when they look right. Check: prices in GHS, stock at the right company location, images load.
4. **Orders to ERPNext:** keep the Bridge's order sync for production **off during the rehearsal** (step 8), so the rehearsal order does not become a Sales Order in production ERPNext. The Bridge team switches it on at launch (step 11).

## Step 7. Paystack webhook and callback (owner, Paystack dashboard)

In the Paystack dashboard, **Settings, API Keys & Webhooks**:

- **Test mode** section: staging's webhook address is there. Leave it. The rehearsal does not need it: Medusa checks each payment with Paystack itself when the cart is completed. (To test the webhook on production too, add production's address beside staging's, and take only that one out afterwards.)
- **Live mode** section (launch): Webhook URL `https://<production domain>/hooks/payment/matlao-paystack_paystack`; Callback URL: Matlao production's `/shop/return/` page (Medusa also sends it with each payment).
- **Add Medusa's address beside the others. Never replace one:** another shop on the same account may live on it. Paystack sends each event to several addresses, set up separately for test and live mode ([its guide](https://paystack.com/docs/payments/webhooks/), read 27 Dec; not tried by us). The guide adds further addresses through Paystack's API and does not say how the dashboard's own field behaves beside them. So if that field already holds another shop's address, stop and leave it; Medusa's goes in as a further one.
- Channels: Mobile Money and card are what Medusa asks for; make sure both are enabled on the live business.

The webhook is checked with the secret key's signature (the plugin does it), so a wrong or old key makes Paystack's webhooks fail: after changing the key, redeploy.

## Step 8. Rehearsal order (test money, before going live)

With the test key on production and at least one product published:

1. Through the Store API with the "Matlao API" key (an agent can script it with curl), or from Matlao **staging** pointed at production for this one test only if the Matlao team prefers: make a cart with one product, delivery or pickup, start a Paystack session, open the hosted page, pay with a **Paystack test card** or test MoMo number, complete the cart.
2. Check: the order is in Medusa Admin with payment captured; the amount equals the basket in pesewas; the Paystack test dashboard shows the webhook delivered (200); the `medusa` log has no error; the alert channel got nothing.
3. **Cancel** the rehearsal order in Medusa Admin (its stock hold is released).
4. Run the readiness check (step 9.4); everything but the Paystack test-mode warning must pass.

## Step 9. Backups and monitoring

1. **Off-site backups:** Dokploy, **Settings, S3 Destinations**: add the owner's bucket (for example Backblaze B2; the owner types the key id and secret; a bucket only for this). Then on the `medusa` Compose service, **Volume Backups**: volume `medusa_backups`, destination that bucket, daily, keep 30. Run it once by hand and see the file in the bucket.
2. **Restore proof** on production's own dump into a scratch database (no change to the live one), in the `medusa-backup` terminal: `createdb -h medusa-postgres -U medusa restore_check && pg_restore -h medusa-postgres -U medusa -d restore_check --no-owner /backups/<newest file>`, compare a count (for example `select count(*) from product`) with the live database, then `dropdb -h medusa-postgres -U medusa restore_check`.
3. **Monitoring** (MONITORING.md): the alert channel received the monitor's start line; the GitHub secrets `PROD_MEDUSA_URL` (and `PROD_PUBLISHABLE_KEY`, `ALERT_WEBHOOK_URL`) are set and the **Production uptime** workflow, run by hand (Actions, Production uptime, Run workflow), is green; an external uptime service watches `/health` if the owner chose one.
4. **Readiness check** (reads only), in the `medusa` terminal:

   ```sh
   cd /srv/.medusa/server && /srv/node_modules/.bin/medusa exec ./src/scripts/launch-readiness.js
   ```

   It prints `ok`, `warning` and `PROBLEM` lines, then **READY** or **NOT READY**.

## Go/no-go

Go through [GO-NO-GO-AND-ROLLBACK.md](GO-NO-GO-AND-ROLLBACK.md), section B. Launch only on the owner's typed **GO**.

## Step 10. Live key (owner's typed approval: "switch production to live")

1. Environment tab: `PAYSTACK_SECRET_KEY` = the **live** secret key; **delete** `PAYSTACK_ALLOW_TEST_KEY`. Check `PAYSTACK_CALLBACK_URL` is Matlao **production**'s page.
2. **Deploy.** The `medusa` log must show no `TEST mode` warning and no refusal. `/health` OK.
3. Readiness check again: **READY**.

## Step 11. Matlao and the Bridge switch on (other teams, the owner's word)

1. The owner gives the **Matlao team** the production https address and the "Matlao API" publishable key (by a private channel, never in git or a ticket). The Matlao team adds (or changes) the `cetech` store in Matlao **production**'s `MATLAO_SHOP_STORES` with that URL and key, and deploys Matlao. Format: MATLAO-STOREFRONT-CONTRACT.md section 1.
2. The **Bridge team** switches on order sync (paid Medusa orders to draft Sales Orders) and stock for the production connection.

## Step 12. First real order

The owner (or a trusted person) buys one low-priced item on the Matlao production shop with real money (MoMo or card):

- Paystack live dashboard: the transaction succeeded, webhook delivered (200).
- Medusa Admin: the order, payment captured, amount right, the right company's location, stock reserved.
- Within the hour (or at once if webhooks to the Bridge are on): a **draft Sales Order** in production ERPNext for the right company.
- Matlao: the member sees the order.

Then refund it in Medusa Admin: cancelling the paid order refunds it through Paystack (STAFF-GUIDE-ORDERS.md, section 3). See the refund in the Paystack dashboard.

Then the launch is **tested**; the owner says when it is **accepted**. Write the deployed commit, the time and the results in NEXT-ACTIONS.md and CURRENT-STATE-AUDIT.md, and update the owner's project notes (domain, keys handed over: which, to whom, when; never the keys themselves).

## Later deploys

Merge to `main`; staging redeploys by itself; check staging. Then, with the owner's typed approval, press **Deploy** on production and check `/health`, the log and the readiness check. Note each deployed commit (the rollback point).
