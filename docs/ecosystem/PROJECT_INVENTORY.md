# Inventory: every repository, folder and place

What exists, where, and why it matters. Seen 31 Dec 2026; the versions read are in [PROJECT_AUDIT_STATUS.md](../../PROJECT_AUDIT_STATUS.md#what-was-read).

## This repository

| Folder | What is in it | For the business | For the system |
|---|---|---|---|
| `src/modules/` | Paystack, Mobile Money, Ghana's tax, Matlao plans, shop sign-in, staff changes, outgoing messages | How money is taken and shown | Our additions to Medusa; two payment ways |
| `src/lib/` | The rules: prices again before payment, stock of a whole basket, sellers, delivery days, alerts | What a shop promises | Plain functions, tested one by one |
| `src/api/` | Our addresses, and the guards in front of Medusa's own | What shops, the Bridge and staff may ask | [API_REFERENCE.md](../architecture/API_REFERENCE.md) |
| `src/workflows/`, `src/subscribers/`, `src/jobs/` | Steps inside a checkout, answers to events, timed work | Nothing paid is forgotten | Hooks into Medusa, no fork |
| `src/scripts/` | Set-up: companies, channels, delivery, new shop | Opening a shop without code | Run by hand, most show first and write after |
| `src/admin/` | Pages for staff: Mobile Money, to-do, holidays, who changed what | Staff's daily work | Extensions of Medusa Admin |
| `ops/` | One server, three servers, backup, watching, restore | The shop stays open | Changes need the owner's yes |
| `scripts/` | Trials of the whole checkout, speed, documents check, owner gate | Proof before release | Run by GitHub on each pull request |
| `test/` | 332 tests; 327 passed and 5 were skipped on 31 Dec | | [Development guide](../development/DEVELOPMENT_GUIDE.md) |
| `patches/` | One repair of Medusa itself | | [DEPENDENCIES.md](../development/DEPENDENCIES.md) |
| `docs/` | Everything known, by subject | | [The index](../../PROJECT_KNOWLEDGE_INDEX.md) |

**Technology:** Medusa 2.24.3 on Node 24, TypeScript, PostgreSQL 17, Redis 7, Docker, Dokploy ([why](../development/DEPENDENCIES.md)). **Settings:** [CONFIGURATION.md](../development/CONFIGURATION.md); their values are only on the servers.

## The other repositories

All belong to [WB-DevWorld](https://github.com/WB-DevWorld). For us they are for reading only.

| Repository | What it is | Way in | Technology | Part in a sale |
|---|---|---|---|---|
| CETECH-ERPNext | ERPNext's image, servers, set-up scripts, and the architecture for all | `PROJECT_KNOWLEDGE_INDEX.md`, `docs/ARCHITECTURE.md` | Frappe 16.60, MariaDB | Centre |
| cetech_pim | The PIM | `docs/DECISIONS.md` (D1 to D82) | Python, Frappe app | Centre |
| cetech_commerce_bridge | The Bridge | `docs/`, `CHANGELOG.md` | Python, Frappe app | Centre |
| ContentDomains | Matlao | `PROJECT_KNOWLEDGE_INDEX.md` | Next.js, NestJS, PostgreSQL | Shop |
| Complicated-Storefront | CETECH's new shop and its platform | `PROJECT_KNOWLEDGE_INDEX.md` | Next.js, Payload, NestJS, Cloudflare | Shop |
| cetech-woocommerce-delivery-engine | Delivery plugin, and `hq/` for the planned service | `docs/AUTHORITY.md`, `docs/product/` | PHP | Shop (WooCommerce) |
| AccessLobby | Sign-in for all apps | `PROJECT_KNOWLEDGE_INDEX.md` | Keycloak, NestJS, Next.js | Sign-in |
| cetech-open-places | Cleaned list of places for delivery | `README.md` | Data files | Delivery |
| DataPlane | Figures and analysis | `README.md`, `docs/` | NestJS, Next.js, PostgreSQL | None; reads |
| Monitoring-Stack | Watching servers | `README.md` | Compose | None |
| DonLoft | File storage | `PROJECT_KNOWLEDGE_INDEX.md` | Next.js, Fastify | Later: product files |
| Tool-Tracker, POII | Tools and subscriptions; project memory | `PROJECT_KNOWLEDGE_INDEX.md` | NestJS, Next.js | None |
| cetech-pwa-pos | A till app, stopped 20 Sep 2026 | `README.md` | Next.js, Supabase | **HISTORICAL** |
| cetech-erp | First ERPNext set-up, 19 Oct 2026 | `README.md` | Compose | **HISTORICAL**, replaced by CETECH-ERPNext |
| CETECH_ERPNext_Commerce_Bridge, CETECH-ERPNext-Pim | Empty: planned new names of the Bridge and the PIM | | | None. Don't build there |
| MarketSales, Eco-Wordpress | Empty | | | None |

## Where things run

| Place | What | Who looks after it |
|---|---|---|
| Three Medusa production servers | This repository | This project |
| Shared staging server | Medusa, Matlao, ERPNext, new shop and others | AccessLobby's team; one build at a time |
| Four ERPNext servers | ERPNext, PIM, Bridge | ERPNext's team |
| Matlao's and AccessLobby's own servers | The apps | Their teams |
| WordPress hosting | WooCommerce shops | Delivery Engine's and ERPNext's teams |
| Cloudflare | The new shop on staging | Storefront's team |

Addresses and access are never in this repository. They stand in the owner's private notes.

## Knowledge outside GitHub

| Place | What it holds | How to reach it |
|---|---|---|
| The project's memory | Owner's words, private findings, state of each piece of work | Sessions of this project |
| Project files | The owner's uploaded briefs, reports, private notes beside this record | Sessions of this project |
| The owner's computer | A copy of this repository; the owner's design standard "Chameleon" | When it is on |
| GitHub issues | Agreements between teams: Medusa 95 and 53; ERPNext 116 and 157; AccessLobby 367 and 413; storefront 121 and 141 | Ours directly; others by their team's pages |
