# Current state audit (24 Dec 2026)

What exists and how we know. Rewritten 24 Dec 2026 from the code at `7a90af6`; the 18 Dec version is in Git's history. For what is live today and what is next, read [NEXT-ACTIONS.md](NEXT-ACTIONS.md) first. Labels: [DOCUMENTATION_MAINTENANCE.md](../../DOCUMENTATION_MAINTENANCE.md#labels).

## This repository

| Part | State | Evidence |
|---|---|---|
| Medusa server ([package.json](../../package.json) has the version) | Deployed on staging and production | VERIFIED 24 Dec: install, typecheck, tests, build, migrate, seed twice and a checkout ran from nothing on a clean machine |
| Ghana set-up: region, tax, companies, locations, delivery choices, channels, keys (`src/scripts/`) | Deployed | VERIFIED locally: a second run makes nothing twice |
| Paystack provider with our checks, for each shop | Deployed; tested with test cards on staging. **No live payment has ever run** | VERIFIED with a pretend Paystack; the staging payments are HISTORICAL (18 Dec) |
| Paid-without-order check | Deployed | VERIFIED locally; its first staging run is recorded (21 Dec) |
| Divided payments for stores of the storefront platform (CM-069) | Built 28 Dec, not merged, off | VERIFIED locally with a pretend Paystack; UNVERIFIED at the real one |
| Manual Mobile Money | Deployed. Staff's half is not tested on staging | VERIFIED locally: hold, proof, confirm, reject, expiry |
| Matlao's plan payments | Deployed, off | VERIFIED locally with a pretend Paystack |
| Customer sign-in through a shop | On at staging, off on production | VERIFIED locally |
| Bridge access and allow-list | Deployed, in use on staging | VERIFIED locally |
| Signed order messages to the Bridge | Deployed, off | VERIFIED locally |
| Three-server production | Deployed; each server was lost on purpose and came back | HISTORICAL: results in [PRODUCTION-CLUSTER.md](PRODUCTION-CLUSTER.md) |
| Uploaded files | S3 module when `S3_BUCKET` is set, otherwise the server's own disk | VERIFIED in `medusa-config.ts` |
| Tests | Unit tests, and whole journeys in CI for checkout, MoMo, Bridge, tax, plans and sign-in | VERIFIED: all pass 24 Dec |
| Old staging compose (`ops/compose.matlao-staging.yml`) | Historical | For Matlao's old server only |

## Where it runs

| Place | State |
|---|---|
| Staging | One server, from `main`, Paystack test key |
| Production | Three servers since 23 Dec, Paystack test key, no published products, not launched |
| The earlier production server | Medusa stopped 23 Dec, kept |
| Matlao's old staging server | HISTORICAL. Whether it still runs: UNKNOWN here; ask the Matlao team |

This review did not sign in to any server. What is said about servers is what the threads that work on them recorded.

## In other repositories (not yours, but you depend on them)

| Repository | What matters here |
|---|---|
| `WB-DevWorld/ContentDomains` (Matlao) | The first shop. Its live status is on its own status branch |
| `WB-DevWorld/cetech_commerce_bridge` | Sends products, prices, stock and tax; takes paid orders. Its update on production ERPNext is what the launch waits for |
| `WB-DevWorld/CETECH-ERPNext`, `WB-DevWorld/cetech_pim` | Stock, prices, books; product content |
| `WB-DevWorld/Complicated-Storefront` | CETECH's own web shop, the second one |

## Not tested

A live payment and its refund; returns (no system has a flow); load on production; staff's half of Mobile Money on staging; undoing a bad staging release on the real server; Admin pages with a keyboard or screen reader. The full list: [known issues](../knowledge/KNOWN_ISSUES_AND_TECHNICAL_DEBT.md).
