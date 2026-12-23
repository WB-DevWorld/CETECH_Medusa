# Current state audit (18 Dec 2026, corrected 22 Dec)

The tables record what was checked on the dates they name. For today's state, read [NEXT-ACTIONS.md](NEXT-ACTIONS.md) first.

Labels as in `MASTER-PROJECT-HANDOVER.md`.

## This repository

| Part | Files | State | Evidence |
|---|---|---|---|
| Medusa 2.24.0 project | `package.json`, `medusa-config.ts`, `tsconfig.json` | Built, merged | VERIFIED: on 18 Dec, after the move to the repo root, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test` (12/12), `pnpm build` passed in a clean container |
| Ghana seed: region GHS, tax lines (VAT 15, NHIL 2.5, GETFund 2.5; from ERPNext since 19 Dec), store, two companies, stock locations, delivery GHS 30 (placeholder) and free pickup, two channels and publishable keys | `src/scripts/ghana.ts`, `seed.ts`, `company.ts`, `channels.ts` | Built, tested | VERIFIED 18 Dec: migrate, seed, seed again (made nothing twice) on Postgres 17-compatible local DB and Redis 7 |
| Add a later ERPNext company | `src/scripts/add-company.ts` | Built, unit-tested | VERIFIED (`test/channels.test.ts`) |
| Paystack provider (community `medusa-payment-paystack` 2.1.1 + Matlao checks: exact amount and currency, MoMo and card only, https callback, session id in metadata) | `src/modules/matlao-paystack/` | Built, unit-tested; test charges paid on staging (18 Dec) | VERIFIED with a test key; live key never used |
| Manual "pay later" provider (outside production, with `MEDUSA_ALLOW_MANUAL_PAYMENT=true`) | `medusa-config.ts` | Built, tested | VERIFIED by smoke checkout |
| Checkout smoke test (region, basket GHS 300, delivery and pickup priced before payment, order, 3 reserved, released on cancel) | `scripts/smoke-checkout.mjs` | Passes | VERIFIED 18 Dec |
| Sample products for staging (refuses production without a flag) | `scripts/add-sample-products.mjs` | Built | DOCUMENTED (tested 14 Dec) |
| Tracking subscriber (reports Matlao-referred orders) | `src/subscribers/matlao-tracking.ts`, `src/lib/matlao-tracking.ts` | Built, tested locally against Matlao's API on 14 Dec | VERIFIED unit tests; HISTORICAL end-to-end |
| CI | `.github/workflows/commerce.yml` | Moved; now runs on every PR and push to main | First run here happens on the handover PR |
| Docker image | `Dockerfile` (was `ops/Dockerfile.commerce`) | Built on 14 Dec in ContentDomains; paths updated for root layout | Image build here not run locally (no Docker daemon); CI builds it |
| Old staging compose | `ops/compose.matlao-staging.yml` | Historical: for Matlao's old staging server only | DOCUMENTED |
| File storage | none | **No file module**: uploads would go to local disk. Product images are expected as https URLs from the PIM. | VERIFIED (no file module configured) |
| Bridge admin user + key script, route allow-list, signed order webhooks | `src/lib/bridge-access.ts`, `src/api/middlewares.ts`, `src/scripts/bridge-access.ts`, `src/lib/bridge-webhook.ts`, `src/subscribers/bridge-order-webhooks.ts` | Merged 18 Dec; tested in CI against a local Medusa (`scripts/smoke-bridge.mjs`); not deployed. See MEDUSA-FOR-THE-BRIDGE.md | VERIFIED |

## Where it runs

| Place | State |
|---|---|
| Matlao's old staging server (compose project `matlao-commerce`, internal only, alias `commerce`) | **Deployed 15 Dec** and took Matlao order DACB33D9 → Medusa order #2 (company `consolidated`, 1 reserved, simulated payment). HISTORICAL. Whether it is still running today: UNKNOWN; check with the Matlao project before switching anything. |
| CETECH_Medusa staging Dokploy project (new staging server) | **Deployed and tested 18 Dec** from `main` with `ops/compose.dokploy.yml` (Compose service `medusa`, https domain via Let's Encrypt behind Cloudflare). `/health` OK over https; seed run twice (nothing made twice); checkout smoke test passed on the server (order made, 3 reserved, released on cancel; manual provider, no real payment); 2 sample products; Store API answers with the "Matlao API" key; a fresh backup was restored into a scratch database with matching counts. Two throwaway admin users (`smoke-test@cetech.test`, `sample-loader@cetech.test`) have random passwords nobody holds. Not yet: the owner's own admin user, Paystack test key, off-site backup copy, the Bridge key, Matlao switched over. |
| CETECH_Medusa production Dokploy project (new production server) | **Deployed 19 Dec** from `main` with `ops/compose.production.yml` on the Paystack TEST key (`PAYSTACK_ALLOW_TEST_KEY=true`), autodeploy off. Seeded (Paystack only, no manual payment, no samples); both locations have ERPNext names; the owner's admin invite made; off-site backups on; restore test passed 19 Dec; alerts on; Bridge connected (drafts, order reading off). Readiness: NOT READY, no published products yet. Not launched: live key, practice order and Matlao switch-over wait for the owner's GO (NEXT-ACTIONS.md). |

## In other repositories (not yours, but you depend on them)

| Repo | Relevant state |
|---|---|
| `WB-DevWorld/ContentDomains` (Matlao) | Calls this Medusa as connected store `cetech` (PR 182). Store fees, commission, clicks, tracked sales (PR 183, migrations 0069 and 0070). Still contains a copy of the Medusa code in `services/commerce` until the Matlao team removes it after the switch. |
| `WB-DevWorld/cetech_commerce_bridge` | v0.14.2 (17 Dec). WooCommerce adapter, and a **Medusa adapter merged 17 Dec** (PR 32, replacing closed draft PR 22; `docs/MEDUSA.md` there): sets `stocked_quantity` on existing stock levels and makes draft Sales Orders from paid Medusa orders. Off until the owner switches a connection on. Products, prices, sales channels and fulfilment back are in **Bridge PR 36** (18 Dec, open, not merged, off; it also makes a nought stock level for a new variant). It waits for our staging https address and a limited admin key. Not installed on production ERPNext. (VERIFIED in their repo, 18 Dec) |
| `WB-DevWorld/CETECH-ERPNext` | Frappe 16 suite; PIM and Bridge not on production per its MIGRATION.md (production: "no CETECH apps"). ADR-0009 (Medusa as a Bridge store kind) and ADR-0010 (draft Payment Entries) accepted 17 Dec. |

## Tested vs not tested

- Tested: build, unit tests, seed idempotency, a full checkout with the manual provider, stock reservation and release, a Matlao sell-here checkout becoming a Medusa order (locally 14 Dec, staging 15 Dec), tracking reports.
- Tested since (18 to 21 Dec, staging): Paystack test charges and webhook, products, stock and tax from the Bridge, running on Dokploy, backups and a restore.
- Not tested: returns and refunds (no flow exists), load, a live payment, a rollback on staging.
