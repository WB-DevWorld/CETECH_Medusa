# Monitoring

What watches production CETECH Medusa, and who is told. On the three production servers since 23 Dec: layers 1 and 4, and the cluster's own watcher in place of layer 2 (since 28 Dec it also checks that each Medusa can read the shop's data; it does not check Paystack or products). Layer 3a waits for its settings. `ALERT_WEBHOOK_URL` is set there since 24 Dec, and a test alert sent from the first server reached the owner. Several layers, so that one failure cannot silence all of them.

| Layer | What | Where it runs | Sees |
|---|---|---|---|
| 1. Error alerts | Every API request that ends in a server error (5xx) is posted to `ALERT_WEBHOOK_URL` | Inside Medusa (`src/api/middlewares.ts`, `src/lib/alerts.ts`) | Crashes in checkout, payments, the Bridge's calls |
| 2. In-server monitor | `medusa-monitor` every 5 minutes: `/health`; with `MONITOR_PUBLISHABLE_KEY`, the Store API gives the Ghana region, Paystack is offered, products are listed; the newest dump is under 8 hours old; disk has 15% free | The production Compose project (`ops/monitor.mjs`) | Medusa down or unhealthy, payments switched off, empty shop, backups stopped, disk filling |
| 3a. Production from outside | Every 5 minutes: production's public `/health` (three tries), more than 14 days left on its certificate and, with `WATCH_PUBLISHABLE_KEY`, the Store API and Paystack | The **staging** server's `medusa-monitor` (`ops/monitor.mjs`), a different server | The whole production server or its network down, DNS or certificate broken |
| 3b. Backup outside check | The same, from GitHub (`.github/workflows/uptime.yml`). Scheduled every 15 minutes, but GitHub drops most runs: 19 in the four days from 18 Dec | GitHub Actions | The staging server itself being down, slowly |
| 4. Paid without order (MX-001) | Every 15 minutes, Paystack's successful payments of the last 48 hours (started by this Medusa) are compared with Medusa's orders. A payment more than 20 minutes old with no order is posted to `ALERT_WEBHOOK_URL`, repeated every 6 hours while open, and reported once when resolved. Read-only: it never makes an order or refunds. Off without `PAYSTACK_SECRET_KEY`, or with `PAYSTACK_RECONCILE=off`. Run once by hand: `medusa exec ./src/scripts/paystack-reconcile.js` | Inside Medusa (`src/jobs/paystack-reconcile.ts`, `src/lib/paystack-reconcile.ts`) | A customer who paid but has no order: stock gone at completion, a server error, a refused charge, an old reference paid |
| 5. Orders cut short (CM-055) | Every 10 minutes, orders of the last 48 hours that have no basket or no payment, older than 10 minutes. Each is posted to `ALERT_WEBHOOK_URL` once, and once more after a restart. Read-only. What to do: [staff guide](STAFF-GUIDE-ORDERS.md#5-an-order-that-was-cut-short). Run once by hand: `medusa exec ./src/scripts/lone-orders.js` | Inside Medusa (`src/jobs/lone-orders.ts`, `src/lib/lone-orders.ts`) | Medusa killed in the middle of an order: a server that crashed, or ran out of memory |

Plus **Dokploy's own notifications** (Settings, Notifications): turn on "App deploy" and "App build error", and "Server threshold" (CPU and memory) where offered, to the same channel or email.

## The three new servers

These run on the servers (`ops/cluster/watch.mjs`). The crash tests of 24 Dec caused them and they were seen in the log. The alert channel was switched on later that day and tested with one message, not with a real loss:

| Alert | First step |
|---|---|
| A takeover happened | Check `/health` and that the shop sells; find why the server left |
| A server is missing, or did not rejoin | Repair it soon: a second loss is not covered in the same way |
| The database copy falls behind, or stopped | Disk and private network of the copy |
| No fresh dump, or none off-site | As `Database backup` below. The copy is not a backup |
| `node1 shop: does not answer` on **all three** | The shop can't read its database: nobody can buy. `patronictl list` (PRODUCTION-CLUSTER.md); if a server is named Leader and this lasts over 5 minutes, restart that server's `postgres` container |
| `vote: does not answer`, after a server came back | Wait: FIXED follows within a minute |
| Disk under 20% free, on **each** server | As `Disk space` below |

The outside checks (3a, 3b) keep the same public address, so their settings do not change. They cannot see that one server is missing while the shop still answers, so the alerts above are needed too.

## The alert channel (owner chooses)

`ALERT_WEBHOOK_URL` takes any of these (the message format is chosen from the address):

- **ntfy** (`https://ntfy.sh/<long random topic>`): push notifications on a phone through the free ntfy app, no account. The topic name is the only secret, so make it long and random. RECOMMENDED for launch night: fastest to set up.
- **Discord** channel webhook, **Slack** incoming webhook, or **Google Chat** space webhook, if the team already uses one.

Set the same URL in Dokploy (Environment tab) and as the GitHub secret `ALERT_WEBHOOK_URL`. Test it before launch: the monitor posts `monitor started` on every start, so a deploy is a test.

## What an alert looks like and what to do

| Alert | Meaning | First step |
|---|---|---|
| `[CETECH Medusa production] 500 on POST /store/carts/:id/complete` + error line | A request failed inside Medusa. The same error is sent at most every 15 minutes, 20 alerts an hour in all | Open the `medusa` log in Dokploy at that time. Checkout errors: consider rollback R0 (GO-NO-GO-AND-ROLLBACK.md) |
| `FAILING: Medusa health` | Medusa does not answer inside the server | Dokploy: is `medusa` running, restarting, out of memory? Log. R1 if a deploy caused it |
| `FAILING: Paystack offered` | The Ghana region no longer offers Paystack | The key was removed or the region changed in the admin. Check `PAYSTACK_SECRET_KEY`, run the seed (it adds the provider back, never removes one) |
| `FAILING: Products for sale` | The Store API lists nothing | Bridge problem or products unpublished. Ask the Bridge team; check Medusa Admin |
| `FAILING: Database backup` | No new dump for 8 hours | `medusa-backup` log; disk space |
| `FAILING: Disk space` | Under 15% free | Dokploy, Docker cleanup; old images; never delete volumes |
| `[… external check] FAILING` | Not reachable from the internet, or certificate ending | DNS, server, Traefik/Dokploy domain, Let's Encrypt |

Each `FAILING` is repeated every 6 hours while it lasts, and a `FIXED` line follows when it passes again.

## Setting up the external check (owner, GitHub)

Repository **Settings, Secrets and variables, Actions, New repository secret**:

- `PROD_MEDUSA_URL` = `https://<production domain>` (no slash at the end)
- `PROD_PUBLISHABLE_KEY` = the "Matlao API" key (optional; adds the Paystack check)
- `ALERT_WEBHOOK_URL` = the alert channel (optional; GitHub also emails on a failed run to whoever last changed the workflow's schedule)

Until `PROD_MEDUSA_URL` is set, the workflow does nothing and stays green. Run it once by hand: **Actions, Production uptime, Run workflow**. Secrets are masked in the public logs.

## Setting up the watch from staging (owner, Dokploy)

On **staging's** `medusa` service, Environment tab: `WATCH_PUBLIC_URL` = production's https address, `WATCH_PUBLISHABLE_KEY` = production's "Matlao API" key, `ALERT_WEBHOOK_URL` = the alert channel. Deploy. The monitor posts `monitor started: … and Production from outside`, which proves the alerts arrive.

Limit: if both servers are lost together, only the GitHub check is left. An uptime service with the owner's phone number would close that; it needs an account.

## The first week

From the opening until seven days later. The aim is that a paid order never waits for somebody to notice it. Names of the people are in the owner's private notes, not here.

**Before the opening** (each is a yes or a no):
- A test alert from each of the three servers reached the phone **that week**, and one real loss did (the [tests on the real servers](PRODUCTION-CLUSTER.md#still-to-try-on-the-real-servers)). A phone's battery saver can hold alerts back: check with the screen off.
- A second person gets the alerts too, for the hours the first one sleeps.
- Staging's monitor checks production from outside with `WATCH_PUBLISHABLE_KEY` set, so it also sees "Paystack is gone" and "no products".
- Somebody can say which commit is live and which was live before it.

**Rhythm**

| When | What | Who |
|---|---|---|
| First 2 hours | The alert channel open; `day-report.sh` with `HOURS=2` every 30 minutes; the first five orders followed from payment to ERPNext one by one | This team, with one person of the shop |
| Day 1 and 2, 08:00, 13:00 and 18:00 Ghana time | `ops/cluster/day-report.sh` on each server, and Paystack's successful payments compared with it | This team |
| Day 3 to 7, 08:00 and 18:00 | The same | This team |
| Every working hour | Mobile Money payments to check, orders to pack | Shop staff |
| Every evening | Three lines to the owner: orders and money, what went wrong, what changes tomorrow | This team |
| Day 7 | One page: numbers of the week, every alert with its cause, what stays, what becomes weekly ([routine](../operations/OPERATIONS_GUIDE.md#routine)) | This team, the owner |

**What the numbers mean**

| Seen | Act |
|---|---|
| Any line under "Must be 0" is not 0 | The same hour. Money without an order: [staff guide, section 4](STAFF-GUIDE-ORDERS.md#4-paid-but-no-order) |
| Payments started, none received for 2 hours in the daytime | Buy something yourself up to the payment page. Then Paystack's status page |
| Baskets, but fewer than 1 in 50 becomes an order | Walk through the checkout on a phone |
| Server errors above 0 and rising | Read that server's `medusa` log at the alert's time |
| A service restarted, a dump older than 7 hours, disk above 70% | The same day |
| Alerts that did not get through above 0 | At once: nobody would hear the next one. Look at the outside check |
| Pages slow (outside speed test above 3 s) with more than about 50 people at once | Tell the owner; the product cache is the next step |

**Changes that week:** only repairs, one at a time, through staging, never on a Friday afternoon or in the last hour before staff go home. When something is wrong with money, R0 first ([rollback plan](GO-NO-GO-AND-ROLLBACK.md#rollback-plan)).

ERPNext, the Bridge, Matlao and the CETECH shop watch their own systems. One line a day between the teams says "well" or what is wrong.

## Not covered yet (RECOMMENDED next)

- **Error tracking with full stack traces** (Sentry or similar; Medusa documents it through the same error handler). Needs an account and a DSN from the owner.
- **Orders held by the Bridge.** Today: the Bridge's own screens.
- **Alerts on staging** need `ALERT_WEBHOOK_URL` in its Environment tab. Every message starts with the environment's name.
