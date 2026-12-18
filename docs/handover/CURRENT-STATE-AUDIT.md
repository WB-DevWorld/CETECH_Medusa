# Current state audit (18 Dec 2026)

Labels as in `MASTER-PROJECT-HANDOVER.md`.

## This repository

| Part | Files | State | Evidence |
|---|---|---|---|
| Medusa 2.24.0 project | `package.json`, `medusa-config.ts`, `tsconfig.json` | Built, merged | VERIFIED: on 18 Dec, after the move to the repo root, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test` (12/12), `pnpm build` passed in a clean container |
| Ghana seed: region GHS, tax line 20% (VAT 15 + NHIL 2.5 + GETFund 2.5), store, two companies, stock locations, delivery GHS 30 (placeholder) and free pickup, two channels and publishable keys | `src/scripts/ghana.ts`, `seed.ts`, `company.ts`, `channels.ts` | Built, tested | VERIFIED 18 Dec: migrate, seed, seed again (made nothing twice) on Postgres 17-compatible local DB and Redis 7 |
| Add a later ERPNext company | `src/scripts/add-company.ts` | Built, unit-tested | VERIFIED (`test/channels.test.ts`) |
| Paystack provider (community `medusa-payment-paystack` 2.1.1 + Matlao checks: exact amount and currency, MoMo and card only, https callback, session id in metadata) | `src/modules/matlao-paystack/` | Built, unit-tested. **Never run against a real Paystack test key.** | VERIFIED unit tests; UNKNOWN live behaviour |
| Manual "pay later" provider (outside production, with `MEDUSA_ALLOW_MANUAL_PAYMENT=true`) | `medusa-config.ts` | Built, tested | VERIFIED by smoke checkout |
| Checkout smoke test (region, basket GHS 300, delivery and pickup priced before payment, order, 3 reserved, released on cancel) | `scripts/smoke-checkout.mjs` | Passes | VERIFIED 18 Dec |
| Sample products for staging (refuses production without a flag) | `scripts/add-sample-products.mjs` | Built | DOCUMENTED (tested 14 Dec) |
| Tracking subscriber (reports Matlao-referred orders) | `src/subscribers/matlao-tracking.ts`, `src/lib/matlao-tracking.ts` | Built, tested locally against Matlao's API on 14 Dec | VERIFIED unit tests; HISTORICAL end-to-end |
| CI | `.github/workflows/commerce.yml` | Moved; now runs on every PR and push to main | First run here happens on the handover PR |
| Docker image | `Dockerfile` (was `ops/Dockerfile.commerce`) | Built on 14 Dec in ContentDomains; paths updated for root layout | Image build here not run locally (no Docker daemon); CI builds it |
| Old staging compose | `ops/compose.matlao-staging.yml` | Historical: for Matlao's old staging server only | DOCUMENTED |
| File storage | none | **No file module**: uploads would go to local disk. Product images are expected as https URLs from the PIM. | VERIFIED (no file module configured) |
| Admin users, API keys for the Bridge, webhooks | none | Not built | VERIFIED |

## Where it runs

| Place | State |
|---|---|
| Matlao's old staging server (compose project `matlao-commerce`, internal only, alias `commerce`) | **Deployed 15 Dec** and took Matlao order DACB33D9 → Medusa order #2 (company `consolidated`, 1 reserved, simulated payment). HISTORICAL. Whether it is still running today: UNKNOWN; check with the Matlao project before switching anything. |
| CETECH_Medusa staging Dokploy project (new staging server) | Project exists per the owner; **nothing deployed**. |
| CETECH_Medusa production Dokploy project (new production server) | Project exists per the owner; **nothing deployed**. Needs the owner's go. |

## In other repositories (not yours, but you depend on them)

| Repo | Relevant state |
|---|---|
| `WB-DevWorld/ContentDomains` (Matlao) | Calls this Medusa as connected store `cetech` (PR 182). Store fees, commission, clicks, tracked sales (PR 183, migrations 0069 and 0070). Still contains a copy of the Medusa code in `services/commerce` until the Matlao team removes it after the switch. |
| `WB-DevWorld/cetech_commerce_bridge` | v0.14.1 (16 Dec). WooCommerce adapter only. Medusa adapter draft PR 22 **closed without merging 17 Dec**. Products, prices, stock and orders do **not** flow between ERPNext and this Medusa yet. |
| `WB-DevWorld/CETECH-ERPNext` | Frappe 16 suite; PIM and Bridge not on production per its MIGRATION.md (16 Dec). |

## Tested vs not tested

- Tested: build, unit tests, seed idempotency, a full checkout with the manual provider, stock reservation and release, a Matlao sell-here checkout becoming a Medusa order (locally 14 Dec, staging 15 Dec), tracking reports.
- Not tested: a Paystack test charge; Paystack webhook; split payments; Bridge product publication; stock allocation from ERPNext; orders into ERPNext; fulfilment; returns; refunds; load; backups and restore; running on Dokploy.
