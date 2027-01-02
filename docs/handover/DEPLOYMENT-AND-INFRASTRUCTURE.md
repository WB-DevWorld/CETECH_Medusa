# Deployment and infrastructure

This repository is public: **server addresses, dashboard links, hostnames with keys, and secrets are not written here.** The owner gave them in the handover prompt; ask the owner if you don't have them.

> The single-server pages below describe staging, and production as it was until 23 Dec. **Production today: [PRODUCTION-CLUSTER.md](PRODUCTION-CLUSTER.md).** Every setting: [CONFIGURATION.md](../development/CONFIGURATION.md).

## Targets

| Environment | Where | State |
|---|---|---|
| Staging | Dokploy project "CETECH_Medusa" on CETECH's staging Dokploy server | Deployed 18 Dec |
| Production | Three servers of its own, deployed by a separate Dokploy (CM-034) | Since 23 Dec, on the Paystack test key, not launched. **Nothing goes here without the owner's typed approval.** |
| Earlier production | One server | Medusa stopped 23 Dec and kept; its data was copied |

## What one environment needs

- **Medusa server** from this repo's `Dockerfile` (Node 24, `medusa start`, port 9000, `/health`). Measured idle: ~270 MB; limit 1 GB used before.
- **Postgres 17** (its own, never shared with another app) and **Redis 7** (`--appendonly yes`, `noeviction`). Measured idle: Postgres ~60 MB, Redis ~6 MB.
- **One-off jobs:** `medusa db:migrate` and the seed (`medusa exec ./src/scripts/seed.js` in the built image). The seed is safe to run again and prints the publishable keys. On staging run the seed with `NODE_ENV=staging` and `MEDUSA_ALLOW_MANUAL_PAYMENT=true`; the server itself always runs with `NODE_ENV=production` so it refuses weak secrets.
- **Environment** (Dokploy env settings, never git): `DATABASE_URL` (add `?sslmode=disable` when Postgres is on the project's private network: Medusa turns on TLS for any host but localhost and migrations time out otherwise), `REDIS_URL`, `JWT_SECRET`, `COOKIE_SECRET` (each `openssl rand -hex 32`), `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS`, `MEDUSA_BACKEND_URL`, `MEDUSA_DISABLE_TELEMETRY=true`, `PAYSTACK_SECRET_KEY` (test, staging only), `PAYSTACK_CALLBACK_URL`, optional `MATLAO_TRACKING_*`.
- **A public https domain** for the Store API, because Matlao's API now runs on a different server (see `MATLAO-STOREFRONT-CONTRACT.md` section 1). Matlao refuses plain http except for internal names.
- **The admin UI** (`/app`) becomes reachable on that domain too. Protect it: strong admin passwords, few admin users, and consider restricting `/app` and `/admin` by IP or a separate internal domain (RECOMMENDED).
- **Backups:** daily Postgres dumps off the server, and a restore proven on staging before production holds real orders (RECOMMENDED; the ERPNext suite uses Backblaze for its offsite backups).
- **Disk:** image ~1.3 GB, Postgres and Redis ~0.6 GB at start. Check free space before pulling.

## Dokploy (`ops/compose.dokploy.yml`)

Set-up on the CETECH_Medusa project's staging environment (production the same, later, with the owner's go):

1. **DNS (owner):** an A record for the staging subdomain pointing at the staging server.
2. **Create a Compose service** (Provider: GitHub, this repo, branch `staging` (CONTINUOUS-DELIVERY.md), Compose path `./ops/compose.dokploy.yml`). Turn on **Isolated Deployments**.
3. **Environment tab:** `POSTGRES_PASSWORD`, `JWT_SECRET`, `COOKIE_SECRET` (each `openssl rand -hex 32`, typed by the owner), `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS`, `MEDUSA_BACKEND_URL` (all the staging https address), and later `PAYSTACK_SECRET_KEY` (test) and `PAYSTACK_CALLBACK_URL` (Matlao staging's shop return page).
4. **Domains tab:** service `medusa`, the staging subdomain, port 9000, HTTPS on, Let's Encrypt.
5. **Deploy.** The server migrates on start. Check `https://<staging>/health` answers OK.
6. **One-offs** in the `medusa` container's terminal (`cd /srv/.medusa/server`):
   - seed (safe again; prints the publishable keys): `NODE_ENV=staging MEDUSA_ALLOW_MANUAL_PAYMENT=true /srv/node_modules/.bin/medusa exec ./src/scripts/seed.js`
   - admin user: `/srv/node_modules/.bin/medusa user -e <email> -p <password>`
   - sample products (staging only): `MEDUSA_ALLOW_SAMPLES=true node /srv/scripts/add-sample-products.mjs`
   - smoke checkout: `MEDUSA_PUBLISHABLE_KEY=pk_... MEDUSA_ADMIN_EMAIL=<email> MEDUSA_ADMIN_PASSWORD=<password> node /srv/scripts/smoke-checkout.mjs` (it makes a test product and order, cancels the order and deletes the product)

### Backups and restore

- `medusa-backup` dumps the database at start and daily at 02:00 UTC into the `medusa_backups` volume (`cetech_medusa-<time>.dump`), keeping 14 days. Its log says each file written or a failure.
- **Off-site (owner):** add an S3 destination in Dokploy (for example a Backblaze B2 bucket; the owner types its keys), then a volume backup of `medusa_backups` to it, daily.
- **Restore** (staging first; never over production without the owner's word), in the `medusa-backup` container's terminal:
  1. `ls -lt /backups` and pick a file.
  2. Restore into a scratch database to prove it: `createdb -h medusa-postgres -U medusa restore_check && pg_restore -h medusa-postgres -U medusa -d restore_check --no-owner /backups/<file>`, then `psql -h medusa-postgres -U medusa -d restore_check -c "select count(*) from \"order\""` and compare with the live count. Drop it after: `dropdb -h medusa-postgres -U medusa restore_check`.
  3. A real restore: **never over the database in use** ([LL-078](../knowledge/LESSONS_LEARNED.md#ll-078)). Put the dump into a new database beside it, then swap the names:
     0. **An error here can show a customer's details**, on the screen or only in the database's log ([LL-084](../knowledge/LESSONS_LEARNED.md#ll-084)). Where `medusa` is the database's administrator (one server: staging), run the restore of steps 2 and 3.1 as `PGOPTIONS='-c log_min_messages=fatal' pg_restore … 2>/dev/null; echo "exit $?"`: 0 is good, and nothing of a customer is written down when it fails. On the three servers `medusa` is an ordinary user, and PostgreSQL refuses that setting; there, never paste the screen or the log into a chat, an issue or a build log. Write in your own words which table and what kind of error.
     1. `createdb -h medusa-postgres -U medusa cetech_medusa_restore && pg_restore -h medusa-postgres -U medusa -d cetech_medusa_restore --no-owner --exit-on-error --single-transaction /backups/<file>`. It must end without an error.
     2. Compare the counts of orders, customers and products with the live database, and look for one order that you know is in this dump. A dump of another database also restores "without an error".
     3. Stop `medusa`. Then `psql -h medusa-postgres -U medusa -d postgres -c "alter database cetech_medusa rename to cetech_medusa_before"` and `… -c "alter database cetech_medusa_restore rename to cetech_medusa"`.
     4. Start `medusa`. It brings an older database up to its own version by itself. To go back, stop it and swap the names again. Delete `cetech_medusa_before` only when the owner says so.
  4. A restore undoes everything since the dump ([LL-076](../knowledge/LESSONS_LEARNED.md#ll-076)). Before opening again, check: revoked API keys and staff accounts, cancelled and refunded orders, confirmed Mobile Money payments, promotions that were ended, and orders paid since the dump (Paystack dashboard, ERPNext).

### Original suggestion (for reference)

A Dokploy "Compose" service built from this repo with three services (`medusa`, `postgres`, `redis`) on a private network, named volumes for Postgres and Redis, only `medusa` given a domain, and migrate/seed run as one-off commands. Write it as `ops/compose.dokploy.yml`, derived from `ops/compose.matlao-staging.yml` minus the `matlao_internal` external network and the `/etc/matlao/commerce.env` file (Dokploy injects the environment). Keep memory limits.

## Moving off Matlao's old staging server

1. Deploy on the new staging project; migrate, seed, create an admin, add sample products, run `scripts/smoke-checkout.mjs`.
2. Give the owner the new "Matlao API" publishable key and the https URL. The **Matlao team** changes `MATLAO_SHOP_STORES` on Matlao staging and checks a simulated order end to end.
3. The data on the old server is test data; it does not carry over (new product ids). Old Matlao staging orders that point at the old Medusa become read-only history.
4. Once the owner agrees, the Matlao team stops the old `matlao-commerce` compose project (without `-v` unless the owner says) and removes `services/commerce`, `ops/Dockerfile.commerce`, `ops/compose.commerce.yml` and the commerce workflow from ContentDomains, pointing to this repo.

## Production

From 19 to 23 Dec on one server: `ops/compose.production.yml` and the step-by-step [PRODUCTION-LAUNCH-RUNBOOK.md](PRODUCTION-LAUNCH-RUNBOOK.md), with [GO-NO-GO-AND-ROLLBACK.md](GO-NO-GO-AND-ROLLBACK.md), [MONITORING.md](MONITORING.md) and [LAUNCH-OWNER-TODO.md](LAUNCH-OWNER-TODO.md). `ops/backup.sh` also takes `BACKUP_EVERY_HOURS` (production: 6).

Only after: staging passes a Paystack **test** charge end to end from Matlao; backups and a restore are proven; the Bridge publishes real products to staging; the owner gives live keys and says go.
