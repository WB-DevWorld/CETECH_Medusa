# Production update and launch, 26 December 2026

The order of work that takes production from what it runs today (`560d7c9`, 19 Dec, Paystack test key, no products) to a shop that takes real money. The first set-up of the server is done (PRODUCTION-LAUNCH-RUNBOOK.md, steps 1 to 6 and 9); this page is what is left. Live state: [LAUNCH-STATUS.md](LAUNCH-STATUS.md).

**Rules.** Each numbered part needs the owner's typed approval on the day. The owner types every key. Never delete a volume. No server address or key goes in this repository.

There are three separate decisions. A "no" for one does not stop the others.

| Part | Needs |
|---|---|
| **Shop goods, paid with Paystack** | Parts 1 to 5 below |
| **Manual MoMo** | PR 33 and its fix, PR 39 (both merged); Matlao's waiting screen, and Matlao no longer marking a placed order as paid; Bridge 0.21.0 on production; someone named to check payments |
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

## Part 4. Practice order (test money)

Place, pay with a Paystack test card, check, then cancel (PRODUCTION-LAUNCH-RUNBOOK.md step 8). Keep the Bridge's hourly order reading **off** until this order is cancelled. The ERPNext team then sets "Only Orders Placed From" to the launch day, so practice orders never reach the books.

**Cancelling a paid order also refunds it** (checked in Medusa 2.24.0's code). For the first real order this is the refund test: see part 5.

## Part 5. Go live

1. The go/no-go list, then the owner's typed **GO**.
2. The owner types the live Paystack key, deletes `PAYSTACK_ALLOW_TEST_KEY`, and sets the live webhook and callback in Paystack (runbook steps 7 and 10). Paystack keeps **one** live webhook address, and it is Medusa's. Deploy.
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

R0 to R4 in GO-NO-GO-AND-ROLLBACK.md. For this update, R1 is simple: deploy `560d7c9` again; the rehearsal shows it runs on the updated database. The new delivery choices stay visible to a caller after that. Matlao's shop as read on 23 Dec ignores them.
