# Configuration

Every setting, what it does and which servers receive it. Taken from the code and compose files on 24 Dec 2026. The automatic check fails when the code or a compose file uses a setting that is not listed here.

**No values here.** This repository is public. Values live in Dokploy's Environment tab, and the owner types every key.

**Which file is which:** *staging* is [compose.dokploy.yml](../../ops/compose.dokploy.yml); *single* is [compose.production.yml](../../ops/compose.production.yml), the earlier one-server production; *cluster* is [compose.cluster.yml](../../ops/compose.cluster.yml), production today. A setting typed in Dokploy does nothing unless that file passes it on ([LL-031](../knowledge/LESSONS_LEARNED.md#ll-031)).

## Medusa

| Setting | What it does | Staging | Single | Cluster |
|---|---|---|---|---|
| `DATABASE_URL` | PostgreSQL address. The compose files build it from `POSTGRES_PASSWORD` | yes | yes | yes |
| `REDIS_URL` | Redis address. Empty: memory only, for local work | yes | yes | yes |
| `JWT_SECRET`, `COOKIE_SECRET` | Sign sessions. On production: 32 characters or more, and different | yes | yes | yes |
| `AUTH_MFA_ENCRYPTION_KEY` | Staff's second sign-in step, 32 characters or more. Empty: off. **Never change it, and keep a copy** ([STAFF-SECOND-STEP.md](../handover/STAFF-SECOND-STEP.md)) | yes | yes | yes |
| `STAFF_SECOND_STEP` | `required`: staff without the second step reach only their profile. Empty: each person's choice | yes | yes | yes |
| `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS` | Web addresses whose browsers may call each part, separated by commas | yes | yes | yes |
| `MEDUSA_BACKEND_URL` | Medusa's own public address, built into the Admin | yes | yes | yes |
| `NODE_ENV` | `production` on every server. The staging seed is run with `staging` | fixed | fixed | fixed |
| `MEDUSA_ENV` | `production` switches on the strict start checks | **not passed**, so staging counts as "not production" | fixed | fixed |
| `MEDUSA_DISABLE_TELEMETRY` | Always `true` | fixed | fixed | fixed |
| `MEDUSA_WORKER_MODE` | `server`, `worker` or `shared` (default, both in one) | no | no | fixed for each service |
| `MEDUSA_DISABLE_ADMIN` | `true` on the worker | no | no | fixed |

## Payments

| Setting | What it does | Staging | Single | Cluster |
|---|---|---|---|---|
| `PAYSTACK_SECRET_KEY` | Empty: Paystack is not offered. A live key is refused outside production | yes | yes | yes |
| `PAYSTACK_ALLOW_TEST_KEY` | `true` lets production start with a test key, for rehearsal. **Remove at launch** | no | yes | yes |
| `PAYSTACK_CALLBACK_URL` | Matlao's return page | yes | yes | yes |
| `PAYSTACK_CETECH_CALLBACK_URL` | CETECH's shop's return page. Empty: Paystack is refused in that shop | yes | yes | yes |
| `PAYSTACK_SHOPS` | JSON list of further shops: each one's sales channel id, payment label and return page (CM-051). Empty: only the two above. A wrong value stops the start. [The form](../handover/PAYMENTS-AND-PAYSTACK.md#a-further-shop-by-a-setting-cm-051) | yes | yes | yes |
| `CORE_PUBLIC_KEYS` | JSON list of the storefront platform's public keys: `[{"kty":"OKP","crv":"Ed25519","x":"..."}]` (CM-071). Two only while the key is being changed. Empty: no store of the platform takes a payment; every other shop is untouched. A private key or a wrong value stops the start. [How it works](../handover/PAYMENTS-AND-PAYSTACK.md#a-store-of-the-storefront-platform-cm-069) | yes | yes | yes |
| `CORE_URL`, `CORE_QUOTE_KEY` | The platform's back end and the key to ask it (its `QUOTE_KEY`, 32 characters or more) how a marketplace's payment is divided. Both or neither. Empty: a marketplace takes no payment; stores with one seller don't need them | yes | yes | yes |
| `PAYSTACK_RECONCILE` | `off` stops the paid-without-order check. **No compose file passes it, so it cannot be switched off on a server** ([backlog](../project/BACKLOG.md#our-own)) | **no** | **no** | **no** |
| `MOMO_ACCOUNT_NAME`, `MOMO_ACCOUNT_NUMBER` | The shop's Mobile Money account. Both set: manual MoMo is offered after a seed | yes | yes | yes |
| `MOMO_NETWORK`, `MOMO_CHECK_HOURS` | Shown to the shopper; optional | yes | yes | yes |
| `MEDUSA_ALLOW_MANUAL_PAYMENT` | `true` offers "pay later" without money. **Refused on production** | only when running the seed | no | no |
| `MEDUSA_ALLOW_SAMPLES` | `true` allows sample products where `NODE_ENV` is `production`. Refused on production | only when running the script | no | no |

## Connections to other systems

| Setting | What it does | Staging | Single | Cluster |
|---|---|---|---|---|
| `BRIDGE_WEBHOOK_URL`, `BRIDGE_WEBHOOK_SECRET` | Signed order messages to the Bridge. Both needed; 32 characters or more | yes | yes | yes |
| `CETECH_ORDER_WEBHOOK_URL`, `CETECH_ORDER_WEBHOOK_SECRET` | The same signed message to CETECH's own shop, for its new orders only. Both needed; a secret of its own | yes | yes | yes |
| `CETECH_ORDER_WEBHOOK_TOPICS` | What else that shop hears, with commas between: `order.paid,order.ready_to_collect,order.sent,order.canceled,order.refunded` (CM-053). Empty: `order.placed` only. A wrong name stops the start | yes | yes | yes |
| `MATLAO_PLANS_SECRET` | Switches on Matlao's plan payments; then the two below are required | yes | yes | yes |
| `MATLAO_PLANS_RETURN_URL`, `MATLAO_PLANS_WEBHOOK_URL` | Where the member returns; where our messages go | yes | yes | yes |
| `MATLAO_TRACKING_URL`, `MATLAO_TRACKING_STORE_KEY`, `MATLAO_TRACKING_TOKEN` | Report sales Matlao sent here. All three needed | yes | yes | yes |
| `SHOP_SIGN_IN_KEYS` | JSON of shops' **public** keys. Empty: customers can't sign in. A private key is refused. `channels` beside a key lets that shop put guests' orders into accounts (CM-058) | yes | yes | yes |
| `SHOP_TOTALS_SECRETS` | JSON of each shop's own secret for reading its totals of a day (CM-054): `{"cetech-shop":"...","matlao-shop":"..."}`, in single quotes in Dokploy. 32 characters or more, each a different one. Empty: off | yes | yes | yes |
| `SOLD_COUNTS` | `true` lets each shop show how many of a product it sold, at `/store/sold`. Everybody can then see it | yes | yes | yes |
| `ALERT_WEBHOOK_URL` | Where alerts go. Empty: they are only in the log | yes | yes | yes |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_FILE_URL`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | A bucket for uploaded files. Without `S3_BUCKET`, files stay on one server's disk and are lost when it is replaced | **no** | **no** | yes |

## Servers, backups and watching

| Setting | What it does | Staging | Single | Cluster |
|---|---|---|---|---|
| `POSTGRES_PASSWORD` | The database's password. Letters and digits only: it goes in an address | yes | yes | yes |
| `BACKUP_HOUR` | Hour of the daily dump, UTC | yes | no | no |
| `BACKUP_EVERY_HOURS` | Hours between dumps, default 6 | no | yes | yes |
| `BACKUP_KEEP_DAYS` | Days to keep dumps: 14 on staging, 30 on production | yes | yes | yes |
| `BACKUP_MAX_AGE_HOURS`, `DISK_MIN_FREE_PERCENT` | When the watcher complains | first only | yes | yes |
| `BACKUP_DIR`, `BACKUP_PGHOST`, `BACKUP_WAIT` | Used inside the backup and watcher services | fixed | fixed | fixed |
| `CHECK_EVERY_SECONDS`, `MONITOR_FIRST_DELAY_SECONDS` | The monitor's rhythm | no | first only | no |
| `MONITOR_NAME` | The name in front of each alert | yes | fixed | yes |
| `MONITOR_PUBLISHABLE_KEY` | Lets the monitor check that Paystack and products are offered | yes | yes | **no**: the cluster's watcher does not check this |
| `MEDUSA_INTERNAL_URL` | Where the monitor finds Medusa | fixed | fixed | no |
| `WATCH_PUBLIC_URL`, `WATCH_PUBLISHABLE_KEY`, `WATCH_NAME` | Staging's server watches production from outside | yes, name not passed | no | no |
| `WATCH_EVERY_SECONDS`, `WATCH_FIRST_DELAY_SECONDS` | The cluster watcher's rhythm | no | no | defaults only |

**Storage report** ([STORAGE.md](../operations/STORAGE.md)), given on its own command line and in no compose file: `STORAGE_OWN_PROJECTS` and `STORAGE_OWN_REPOSITORIES` (comma-separated exact names of our Compose projects and image repositories; empty: nothing counts as ours), `STORAGE_LOGS_DIR` (where it can see container logs), `STORAGE_DOCKER_SOCKET` (default `/var/run/docker.sock`).

**Cluster only:** `NODE_NAME` (`node1`, `node2`, `node3`) and `NODE_IP` differ on each server. `NODE1_IP`, `NODE2_IP`, `NODE3_IP`, `PRIVATE_NET`, `CLUSTER_PASSWORD`, `SHOP_DOMAIN` are the same on all three. `ETCD_STATE` is `existing` only while replacing a server. `CADDY_EXTRA`, `ETCD_IMAGE`, `RELEASE_TAG` and `NODE_NETWORK` are for the rehearsal and special cases. `HEALTH_PORT` is fixed in the file. `NO_LIMIT_ADDRESSES` holds the internet addresses of our own servers that ask a lot (the shops' and the Bridge's), with a space between; empty is safe ([limits](../handover/PRODUCTION-CLUSTER.md#limits-for-robots)).

## GitHub (Settings, Secrets and variables, Actions)

| Name | Kind | Used by |
|---|---|---|
| `STAGING_MEDUSA_URL`, `STAGING_PUBLISHABLE_KEY` | Secret | [staging.yml](../../.github/workflows/staging.yml). Without them staging is released **unchecked** |
| `STAGING_RELEASES` | Variable | `off` stops releases to staging |
| `PROD_MEDUSA_URL`, `PROD_PUBLISHABLE_KEY` | Secret | [uptime.yml](../../.github/workflows/uptime.yml) |
| `ALERT_WEBHOOK_URL` | Secret | Both |

`GITHUB_TOKEN`, `GITHUB_REPOSITORY` and `GITHUB_API_URL` are given by GitHub to [owner-gate.mjs](../../scripts/owner-gate.mjs).

## Given on the command line to scripts

| Settings | Script |
|---|---|
| `MEDUSA_URL`, `MEDUSA_PUBLISHABLE_KEY`, `MEDUSA_ADMIN_EMAIL`, `MEDUSA_ADMIN_PASSWORD`, `BRIDGE_SECRET_KEY`, `WEBHOOK_PORT`, `PLANS_COMPANY`, `SHOP_ID`, `SHOP_KEY_FILE`, `OTHER_PUBLISHABLE_KEY`, `SALES_CHANNEL_ID`, `NEW_PUBLISHABLE_KEY`, `MATLAO_KEY`, `CETECH_KEY` | The smoke tests |
| `KEEP` | `yes`: `smoke-staff-steps.mjs` leaves its products and orders, to look at in Admin |
| `EXPECT_COMMIT`, `WAIT_MINUTES` | `check-live.mjs` |
| `FLAT` | `check-delivery.mjs` |
| `PROOF`, `WAIT_EXPIRY` | `check-momo.mjs` |
| `SELLER` | `check-storefront.mjs` |
| `ROUNDS`, `SHOPPERS` | `measure-speed.mjs` |
| `ACTION`, `CHANNEL`, `COMPANY_CODE`, `COMPANY_CODES`, `COMPANY_NAME`, `COMPANY_WAREHOUSE`, `COMPANY_COST_CENTER`, `SELL_ON`, `PLANS`, `SHOP_NAME` | Set-up scripts in `src/scripts/` |
| `LOCATION_COMPANY`, `ERPNEXT_COMPANY`, `ERPNEXT_WAREHOUSE`, `ERPNEXT_COST_CENTER`, `ERPNEXT_TAX_ACCOUNT`, `ERPNEXT_DELIVERY_ACCOUNT`, `CONFIRMED` | `set-location-erpnext.ts` |
| `BRIDGE_NEW_KEY` | `bridge-access.ts` |
| `RESET` | `staff-second-step.ts` |

## Historical

[compose.matlao-staging.yml](../../ops/compose.matlao-staging.yml) ran on Matlao's old staging server and uses `COMMERCE_IMAGE`, `COMMERCE_BACKEND_URL`, `COMMERCE_STORE_CORS`, `COMMERCE_ADMIN_CORS`, `COMMERCE_AUTH_CORS`, `COMMERCE_PAYSTACK_SECRET_KEY`, `COMMERCE_PAYSTACK_CALLBACK_URL`, `COMMERCE_TRACKING_URL`, `COMMERCE_TRACKING_STORE_KEY`, `COMMERCE_TRACKING_TOKEN`.

## Changing a setting on a server

1. The owner approves it, and types it if it is a key.
2. Dokploy, the service, Environment, Save, Deploy. On production do one server at a time ([PRODUCTION-CLUSTER.md](../handover/PRODUCTION-CLUSTER.md#everyday)).
3. Read the start of the `medusa` log. A wrong setting stops the start and says why.
