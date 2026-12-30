# Production update and launch, Monday 28 December 2026

**The opening moved from 26 to 28 December** (the owner, 24 Dec, 17:21). The file keeps its old name because other teams link to it. ERPNext makes its last production update just before the opening, and before our practice order.

> **Opening day: not set.** It was Saturday 26 December, then Monday 28 December (CM-041), and this page still uses both in places. Matlao has no fixed date and opens as soon as it is ready; CETECH's own new shop opens in January 2028, as their teams reported ([issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95), 28 Dec). The order of the steps stays.

The order of work that takes production from what it runs today (`560d7c9`, 19 Dec, Paystack test key, no products) to a shop that takes real money. The first set-up of the server is done (PRODUCTION-LAUNCH-RUNBOOK.md, steps 1 to 6 and 9); this page is what is left. Live state: [LAUNCH-STATUS.md](LAUNCH-STATUS.md).

**Rules.** Each numbered part needs the owner's typed approval on the day. The owner types every key. Never delete a volume. No server address or key goes in this repository.

**Where it runs (the owner, 23 Dec, 20:47):** the launch runs on **three new servers** that take over from each other by themselves. The owner created them on 23 Dec; Medusa is not on them yet. Parts 1 to 3 still happen on today's production server, so products and tests do not wait for the new ones; **Part 3A** then moves everything across.

There are three separate decisions. A "no" for one does not stop the others.

| Part | Needs |
|---|---|
| **Shop goods, paid with Paystack** | Parts 1 to 5 below |
| **Manual MoMo** | PR 33 and its fix, PR 39 (both merged); Matlao's waiting screen, and Matlao no longer marking a placed order as paid; Bridge 0.21.0 or later on production |
| **Matlao's own plans** | Matlao's part built; ERPNext's plan company and Items on production; a plan paid on staging with a test card (MATLAO-PLAN-PAYMENTS.md) |

## Rehearsed on 23 Dec 2026

Run on a throwaway database, not on a server: production's version (`560d7c9`) was installed, seeded and given its company names; then `main` (`e66780f`, with manual MoMo) was put on top with production settings.

| Check | Result |
|---|---|
| Migration from `560d7c9` | Passed. Adds two tables, `matlao_plan_payment` and `momo_payment` |
| Seed, first run | Added three delivery choices for each company and the pickup address. No second channel, key, region or tax rate |
| Seed, second run | Changed nothing |
| Part 2 scripts, each run twice | Passed. Both channels sell `cb` only |
| Readiness check | Only the two expected problems: no Bridge key and no published products on an empty database |
| New version starts | `/health` OK; Paystack is the only payment offered while the MoMo account is not set; plan payments answer "not switched on" |
| Delivery check with a test product, on the new version | Every choice and price right, free next-day and same-day from GHS 10,000, charged again when the basket shrinks; also with the old Delivery switched off |
| **Old version started on the updated database** | `/health` OK, products, payments and delivery prices answer. So going back to `560d7c9` needs no restore |

Not covered: production's real data, Paystack itself, and Dokploy.

## One change at a time on today's production

Today's production Medusa, ERPNext's production and, by its runbook, matlao.com's server are all managed or served by Dokploy. Its maintenance is planned by the AccessLobby team (23 Dec evening if the owner confirms, else 24 Dec evening). So:

- No Deploy, new service or setting there while the maintenance runs, until that team says it is finished. This holds for Parts 1 to 3 below, ERPNext's production update and the release of matlao.com.
- No maintenance while one of those is running.
- Afterwards, before anything else: every service runs, `/health` answers with a valid certificate, and the next off-site backup arrives.

The three new servers are managed from a separate, new Dokploy, so this does not hold them up.

## Part 1. Put `main` on production

1. Note the running commit (`560d7c9`): it is the rollback point.
2. In the `medusa-backup` terminal, take a fresh dump (GO-NO-GO-AND-ROLLBACK.md, R3, has the command).
3. Choose the commit: the last one on `main` whose "Commerce (Medusa)" run is green. Press **Deploy** on the production `medusa` service.
4. `/health` answers OK. The log has no `Medusa will not start`.

## Part 2. Set-up in the `medusa` container

```sh
cd /srv/.medusa/server
npx medusa exec ./src/scripts/seed.js
COMPANY_CODE=cetech CHANNEL="Matlao shop" ACTION=remove npx medusa exec ./src/scripts/channel-company.js
COMPANY_CODE=cb CHANNEL="CETECH Next.js shop" ACTION=only npx medusa exec ./src/scripts/channel-company.js
```

The two `channel-company` lines are CM-028 and CM-029: every online order is sold by Consolidated Businesses. Without the first, a basket can take stock from two companies and split in ERPNext. Each line is safe to run again. Pass: the log says `Matlao shop now sells: cb` and `CETECH Next.js shop now sells: cb`.

**Only when plan payments are a "go"**, after the ERPNext team gives the plan company's exact names: the two commands in MATLAO-PLAN-PAYMENTS.md section 6. The ERPNext team needs the first of them **before** it sends that company's tax lines (its production runbook, part B, step 11).

## Part 3. Products

1. The ERPNext team updates production and sends the launch goods (CETECH-ERPNext, `docs/runbooks/PRODUCTION_UPDATE_2026-12.md`).
2. They arrive as drafts. Check each: price in cedis, stock in the Consolidated Businesses store, picture, `metadata.company` = `cb`.
3. The owner publishes them.
4. `npx medusa exec ./src/scripts/launch-readiness.js` answers READY, with the Paystack test-mode warning.

5. Check delivery from outside, from a computer with this repository. It makes baskets that nobody pays and places no order:

   ```sh
   MEDUSA_URL=https://<production domain> MEDUSA_PUBLISHABLE_KEY=<the "Matlao API" key> node scripts/check-delivery.mjs
   ```

   It fails if a price is wrong, a choice is missing, or another company's delivery is offered. Add `FLAT=off` once the old Delivery is switched off.

## Part 3A. Move to the three new servers

Three equal servers, each able to do everything: PostgreSQL 17 under Patroni, Redis with Sentinel, Medusa and https, with a load balancer in front. Another thread of this project builds and tests them; its guide is `PRODUCTION-CLUSTER.md`, merged in [PR 43](https://github.com/WB-DevWorld/CETECH_Medusa/pull/43). This part is the move itself. On those servers `127.0.0.1` port 5000 always reaches the main database, and `backup` replaces `medusa-backup`.

Not covered by the takeover: losing the whole region, or two servers at once. The way back from that is the off-site dump.

### Order (no clock times: "as soon as possible", the owner, 23 Dec, 20:55)

The servers come first. Each step starts as soon as the one before it is done.

1. The owner creates the three servers with the exact settings from the thread that builds them.
2. Medusa runs on them under a temporary address, with a copy of production's data.
3. Every test below passes.
4. The move below.
5. The practice order, then the owner's go or no-go for the shop.

**The shop waits for the new servers** (the owner, 23 Dec, 20:53): it opens only after they pass every test, even if that is after 26 Dec. It does not open on today's server.

### Tests before the move

1. Each of the three servers switched off in turn, also the one in charge of the database. The shop answers again by itself; the time is written down.
2. After each: no test order lost, and the returned server rejoins by itself as an up-to-date copy.
3. A dump comes from whichever database is in charge, reaches the off-site bucket, and one is restored with equal counts.
4. An alert reaches the owner's phone for a takeover, a missing server, a copy that falls behind, and an old backup.
5. `launch-readiness.js` and `check-delivery.mjs` pass under the temporary address. That address must not contain "staging", or Medusa will not start.
6. Only what the public needs is open to the internet: not the databases, not Redis.

### The move (owner's typed approval; allow one hour, before any real order exists)

**Changed on 23 Dec, 22:45:** the owner already pointed the public name at the new load balancer, before the new servers run Medusa. The name does not answer until they do (checked from GitHub at 22:46 and 22:50). So step 1 is done, step 6 is only the comparison and the certificate, and steps 2 to 5 follow right after the first start on the new servers. No customer is affected: the shop is closed. Until step 7 the ERPNext team keeps sending paused. The way back is the name's old address.

1. As soon as the servers exist: set the public name's DNS lifetime (TTL) to 5 minutes. Note its present value in the owner's project notes, not here.
2. The ERPNext team pauses sending to production Medusa. The Matlao shop is still closed.
3. In Dokploy, **Stop** today's `medusa` service (never Delete), then take the last dump. From here nothing may be written there. To be able to take the dump, `medusa-postgres` and `medusa-backup` stay running.
4. Stop Medusa and its worker on all three new servers, then restore the dump into the main database (port 5000). **Do not seed a new database:** the dump carries the keys, companies, products and their numbers, which Matlao, the PIM and the Bridge hold.
5. The owner types the settings on the new servers. Secrets may be new; admins sign in again. Until this move the new servers keep the Paystack **test** key and no Bridge webhook.
6. Compare the row counts, then point the public name at the new servers. The certificate for the public name is made only after the name points there, so https fails for a short time. Wait until `/health` answers with a valid certificate, from outside.
7. Readiness check and delivery check on the public name. The Bridge's **Test the connection** passes. The ERPNext team resumes sending.
8. Part 4, the practice order, on the new servers.

**Going back:** until the first real order, point the name at today's server and start its `medusa` again (anything sent to the new servers since is sent again by the Bridge). **After the first real order never do that:** orders would be missing there. Repair the new servers, or restore their newest dump.

Never run both with the live key: the old one would report every payment as "paid without order".

### Rehearsed on 23 Dec 2026

On a throwaway database, not on servers: a production-like database was dumped and restored to a second one, with new `JWT_SECRET` and `COOKIE_SECRET` and an empty Redis.

| Check | Result |
|---|---|
| Rows | All 153 tables equal |
| The "Matlao API" key, the Bridge's key and an admin's password from the old database | All work on the new one; the Bridge is still refused what is not on its list |
| Two Medusa instances on one database and Redis, both migrating at the same start | Both start and answer; a sign-in on one is accepted by the other |

Not covered: automatic takeover, real servers, production's real data, Dokploy, Paystack.

### What changes for others

| Who | Change |
|---|---|
| Matlao | Nothing in its settings: same address, same key. Its release does not wait for the servers. During a takeover the shop can fail for some seconds |
| ERPNext, PIM, Bridge | Same address and key. One pause in sending during the move. No sending to a temporary address |
| Paystack | The same webhook and callback address. If the owner uses Paystack's IP whitelist, add the new servers' outgoing public addresses before the move, or Paystack refuses every payment. A live webhook that fails during a takeover is sent again: every 3 minutes four times, then hourly for 72 hours (Paystack's documentation, read 23 Dec) |
| Staff | Sign in to Medusa Admin again. Do not upload pictures in Medusa Admin: they would stay on one server. Pictures come from the PIM |
| Backups | A second database is not a backup: a mistake is copied to it at once. The dumps, the off-site copy and a proven restore stay, set up again on the new servers. Today's backups are kept |

## Part 4. Practice order (test money)

**First, all of these are on production** (24 Dec, 04:18), so that the order proves what customers will use: Medusa `ca288fa` or newer, ERPNext's update (PIM 0.30.0, Bridge 0.23.0), and a Matlao release with its PR 281 (`27e41a1` or newer; `fdbbec5` doesn't have it).

Place, pay with a Paystack test card, check, then cancel (PRODUCTION-LAUNCH-RUNBOOK.md step 8). Keep the Bridge's hourly order reading **off** until this order is cancelled. The ERPNext team then sets "Only Orders Placed From" to the launch day, so practice orders never reach the books.

**Cancelling a paid order also refunds it** (read in Medusa 2.24.0's code; 2.24.3 runs now). For the first real order this is the refund test: see part 5.

## Part 5. Go live

1. The go/no-go list, then the owner's typed **GO**. **No promotions in Medusa Admin** until the repair of issue 78 is on production: a customer who pays just as a promotion ends would get no order. There were none on 24 Dec, 14:58; look once more before GO.
2. The owner types the live Paystack key, deletes `PAYSTACK_ALLOW_TEST_KEY`, and sets the live webhook and callback in Paystack (runbook steps 7 and 10). Add Medusa's address beside any that are there, and replace none (runbook step 7). Deploy.
3. Readiness: READY, with no test-mode warning.
4. The Matlao team switches the shop on (runbook step 11). The ERPNext team switches on order reading.
5. The first real order: one low-priced item. Check Paystack, Medusa, Matlao and the draft Sales Order. Then refund it in Medusa Admin and see the refund in Paystack.

## The old GHS 30 Delivery

It stays on until Matlao shows the new choices, because Matlao's shop today looks for exactly that option. When it does:

```sh
ACTION=off npx medusa exec ./src/scripts/flat-delivery.js
```

`ACTION=on` brings it back. If Matlao is not ready by launch, the shop sells with the old option, and the price of that option is the owner's decision.

## If it goes wrong

On the new servers, for a **lost server**: do nothing first, the takeover is automatic; check the alert, `/health`, and that the server rejoined. The steps below are for a bad version, wrong payments or damaged data.

R0 to R4 in GO-NO-GO-AND-ROLLBACK.md. For this update, R1 is simple: deploy `560d7c9` again; the rehearsal shows it runs on the updated database. The new delivery choices stay visible to a caller after that. Matlao's shop as read on 23 Dec ignores them.
