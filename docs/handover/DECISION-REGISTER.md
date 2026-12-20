# Decision register

M-numbers are from the Matlao project's decision log (ContentDomains `docs/handoff/DECISIONS_LOG.md`). New decisions made in this repo start at **CM-001**.

| Id | Date (2026) | Decision | Source | Status |
|---|---|---|---|---|
| M-113 | 14 Dec ~19:04 | Medusa v2 is the online commerce core (Option B): catalogue for sale, prices and promotions, carts, holds, orders, returns, regions, B2B; Matlao is the UI. Medusa maintained by Medusa's team (no forks). | Owner, Matlao project | Decided |
| M-113 | 14 Dec 19:49 | ERPNext and PIM set up master data; Medusa sells; Bridge moves data. Medusa is never a second place where products, prices or stock are entered. | Owner | Decided |
| M-117 | 14 Dec 20:21 | Build: shop first, marketplace Medusa later (maybe from a copy). | Owner | Decided |
| M-117 | 14 Dec 20:31–20:36 | Two ERPNext companies (CETECH, Consolidated Businesses), more later; both go to the **same** Medusa; own warehouses and cost centres per company. | Owner | Decided |
| M-117 | 14 Dec | Channels: "CETECH Next.js shop" = CETECH only; "Matlao shop" = companies by setting (default both). | Owner | Built; CETECH-only rule superseded by CM-024 (code change pending) |
| M-117 | 14 Dec | Mixed basket = one order per company. | Thread design, follows owner's per-company rule | Built; moot under CM-024 (one company sells) |
| M-117 | 14 Dec 20:43 | Matlao sells from many Woo and Medusa stores at once, each sell-here or send-out. | Owner | Built (Matlao side) |
| M-117 | 14 Dec 20:51–21:00 | Connected stores pay a monthly fee + commission; send-out pays per click, tracked sales, or both; percent or fixed. | Owner | Built (Matlao side; tracking subscriber here) |
| M-117 | 14 Dec | Paystack via the reviewed community plugin plus Matlao checks; MoMo and card; test keys only. | Thread default | Built |
| M-117 | 14 Dec | Ghana region in cedis, tax-inclusive, one 20% tax line until an accountant says otherwise. | Thread default | Built |
| M-117 | 14 Dec | Delivery GHS 30 flat and free pickup, priced before payment (Act 772). | Thread default (placeholder) | Built |
| M-117 | 14 Dec | Staging: separate compose project, own Postgres/Redis, internal only. | Agreed with Matlao staging thread | Superseded by CM-002 |
| — | 14 Dec 19:08 | Reuse native UI (Medusa admin, Paystack hosted pages, vendor panels) where brand and UX aren't harmed. | Owner | Standing |
| — | 20 Nov | No Payment Entry in ERPNext for online payments; reference only. | Owner (ERPNext side) | Superseded 17 Dec |
| ADR-0009 | 17 Dec | Medusa is a store kind of the Bridge. Paid Medusa orders → draft Sales Orders per company. Stock to Medusa = Bridge figure with Medusa's own open orders added back, less 2 per item. | Owner, CETECH-ERPNext ADR-0009 | Decided, built in Bridge 0.14.2 (off) |
| ADR-0010 | 17 Dec | Draft Payment Entry in ERPNext for each paid online order, submitted by a person. | Owner, CETECH-ERPNext ADR-0010 | Decided, built in Bridge (off) |
| CM-001 | 18 Dec | The Medusa work moves to `WB-DevWorld/CETECH_Medusa` with its own team. That team owns the Medusa backend and the API Matlao uses; it does not build ERPNext, PIM or the Bridge. | Owner | Decided |
| CM-002 | 18 Dec | Staging and production run as Dokploy project "CETECH_Medusa" on CETECH's staging and production servers. | Owner | Decided, not deployed |
| CM-003 | 18 Dec | The Matlao project keeps the Matlao app and storefront and reads products from this Medusa. | Owner | Decided |
| CM-004 | 18 Dec | Code moved with history (commits replayed), Medusa project at the repo root; old staging compose kept as `ops/compose.matlao-staging.yml` until retired. | This thread | Done |
| CM-005 | 18 Dec | Staging Store API and admin on one https staging subdomain under CETECH's domain (the name is in the owner's project notes, not in this public repo). | Owner | Decided |
| CM-006 | 18 Dec | Each company's warehouse, cost centre and address stay placeholders (`placeholder: true`) until the owner gives real ones. | Owner (default) | Decided |
| CM-007 | 18 Dec | Delivery stays a flat GHS 30; free pickup. | Owner | Decided |
| CM-008 | 18 Dec | Mixed basket: one Paystack charge split between the companies (Paystack split to company subaccounts). Until built, one checkout per company. | Owner | **Superseded by CM-024**; never built, do not build |
| CM-009 | 18 Dec | This team builds the CETECH Next.js storefront, later. | Owner | Decided, not started |
| CM-010 | 18 Dec | This team builds the marketplace Medusa, after the shop is live. | Owner | Decided, not started |
| CM-011 | 18 Dec | The final price the customer pays comes from ERPNext (price list, tax included). Medusa never adds tax on top; its tax line only shows the tax inside that price. | Owner | Decided (matches the seed) |
| CM-012 | 18 Dec | Stop the old staging copy on Matlao's server once the new staging works (Matlao team stops it, without deleting volumes). | Owner | Decided, waits for new staging |
| CM-013 | 18 Dec | Paystack test key not given yet: staging uses the manual (simulated) provider until the owner types one. | Owner (default) | Standing |
| CM-014 | 18 Dec | Dokploy shape: one Compose service from `ops/compose.dokploy.yml` (Medusa, its own Postgres 17 and Redis 7), migrations on every start, domain only on `medusa`, Isolated Deployments on. | This team | Built |
| CM-015 | 18 Dec | The Bridge's access: its own password-less admin user and a secret key made by `src/scripts/bridge-access.ts`, held by a route allow-list to exactly the reads and writes of Bridge PRs 32/34/36 (no deletes, batches, cancels, payments, users or keys; a product change may not carry `variants` or `status`). | This team (Medusa OSS has no scoped keys) | Built, merged |
| CM-016 | 18 Dec | Signed order webhooks to the Bridge: thin messages (ids and states, no customer details), HMAC-SHA256 over `timestamp.body`, base64, 5-minute window, 3 tries; off until `BRIDGE_WEBHOOK_URL` and `BRIDGE_WEBHOOK_SECRET` are set. The Bridge's hourly read stays the safety net. | This team | Built, merged; Bridge receiver not built (their side) |
| CM-017 | 18 Dec | Fulfilment intake uses Medusa's own `POST /admin/orders/:id/fulfillments` as Bridge PR 34/36 calls it; nothing custom. | This team | Tested in CI |
| CM-018 | 18 Dec | The Bridge's key can also be made, replaced and revoked in Medusa Admin (Settings, Commerce Bridge), by a signed-in person only, always for the Bridge's own user. A new key never revokes the current one; revoking is a separate press. | Owner asked for a screen; this team | Built |
| CM-019 | 18 Dec | Production has its own compose file (`ops/compose.production.yml`, `MEDUSA_ENV=production`), autodeploy off; staging's file is unchanged. The server refuses unsafe settings at boot, and a live Paystack key anywhere but production (`src/lib/launch-checks.ts`). | This team | Built |
| CM-020 | 18 Dec | Launch path: rehearse on production with a Paystack test key (`PAYSTACK_ALLOW_TEST_KEY=true`, Bridge order sync off, rehearsal order cancelled), then switch to the live key on the owner's GO. | This team (RECOMMENDED to the owner) | Built, awaits the owner |
| CM-021 | 18 Dec | Monitoring: 5xx alerts from Medusa and an in-server monitor to one webhook (`ALERT_WEBHOOK_URL`), plus an external check (GitHub Actions, secrets only). Production dumps every 6 hours, 30 days, plus the off-site volume backup. | This team | Built |
| CM-022 | 19 Dec | Ghana tax shown as separate lines (VAT 15%, NHIL 2.5%, GETFund 2.5%), each on the net, prices tax-inclusive, through our tax provider `tp_ghana_ghana`. Rounded split: per order, each tax rounded once to the pesewa, net = total − taxes, so the lines add up to the total paid (GHANA-TAX.md). | ERPNext team asked, owner forwarded; this team | Built |
| CM-023 | 19 Dec | ERPNext is the only source of tax (owner, 18 Dec): the Bridge sets each company's lines and on/off state with `POST /admin/bridge/tax-lines` (read back with GET); Medusa has no switch of its own. Its key may use only those two tax addresses. Consolidated Businesses' short word is `cb` (was `consolidated`). | Owner; ERPNext team; this team | Built |
| CM-024 | 20 Dec | **The shop sells every online order** (CETECH-ERPNext ADR-0011, "the shop company sells"). Consolidated Businesses (`cb`) is the seller of every online order on both storefronts, mixed baskets included. The businesses (KingSales, FLAIROC, Matlao Supplier, Majestic Mane, DesignJenius, Fullfix, Cosmic Electronics, and CETECH Ghana for its goods on the shared shelves) supply the shop inside ERPNext; customers never deal with them. One Paystack account, one payment, one receipt per order; no Paystack subaccount split (CM-008 dropped); who gets what is settled weekly inside ERPNext. The Bridge sends the shop's products under `cb`; the real owner stays in ERPNext. Tax lines unchanged (CM-022/023); only `cb`'s lines are used for orders. Each order becomes one draft Sales Order for the shop tagged with the storefront (sales channel), platform "Medusa" and `display_id` as "Store order number". | Owner (ADR-0011), via the ERPNext team's note | Decided. **Open: the owner to confirm one Paystack account in Consolidated Businesses' name for both storefronts.** Nothing changes on staging or production until the owner says so. |

## Proposed, not decided (RECOMMENDED)

- Marketplace as a separate Medusa (Mercur or own build); sellers' stock and money outside ERPNext.
- Plans, wallet and Promote as custom Medusa modules (from the 14 Dec design).
