# CETECH Medusa

The Medusa v2 commerce backend behind the **Matlao shop**: CETECH's sellable catalogue, prices, carts, stock holds, orders, returns and Paystack payments, for the companies CETECH runs (CETECH and Consolidated Businesses).

<<<<<<< HEAD
> **Launch, 28 December 2026.** Other teams: our [live launch status](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md) says what is ready, what we need from you and what you are waiting for from us. It is updated about every 15 minutes. The steps for the day are in [`LAUNCH-26-DECEMBER.md`](docs/handover/LAUNCH-26-DECEMBER.md).
=======
> **Launch, Monday 28 December 2026.** Other teams: our [live launch status](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md) says what is ready, what we need from you and what you are waiting for from us. It is updated about every 15 minutes. The steps for the day are in [`LAUNCH-26-DECEMBER.md`](docs/handover/LAUNCH-26-DECEMBER.md).
>>>>>>> origin/main

Products come from **ERPNext and the PIM through the Commerce Bridge**. Matlao (the hair and beauty app, repo `WB-DevWorld/ContentDomains`) reads them through Medusa's Store API and checks out against it. Paid orders go back to ERPNext through the Bridge.

```
PIM + ERPNext  --(Commerce Bridge)-->  CETECH Medusa  --(Store API)-->  Matlao storefront
      ^                                     |
      +------(orders, via the Bridge)-------+
```

**Everything written about this project starts at [`PROJECT_KNOWLEDGE_INDEX.md`](PROJECT_KNOWLEDGE_INDEX.md).** The most used pages:

| You want to | Read |
|---|---|
| Understand it | [Overview](docs/project/PROJECT_OVERVIEW.md), [architecture](docs/handover/ARCHITECTURE.md), [data flows](docs/architecture/DATA_FLOWS.md) |
| Change it | [CONTRIBUTING.md](CONTRIBUTING.md), [development guide](docs/development/DEVELOPMENT_GUIDE.md), [settings](docs/development/CONFIGURATION.md). Agents: [AGENTS.md](AGENTS.md) first |
| Know what is live and what is next | [Next actions](docs/handover/NEXT-ACTIONS.md) |
| Run it | [Operations guide](docs/operations/OPERATIONS_GUIDE.md), [how a change reaches production](docs/handover/CONTINUOUS-DELIVERY.md) |
| Build a shop on it | [Storefront guide](docs/handover/STOREFRONT-GUIDE.md), [API reference](docs/architecture/API_REFERENCE.md); [Matlao's contract](docs/handover/MATLAO-STOREFRONT-CONTRACT.md) |
| Connect the Commerce Bridge | [What it may call, and our signed messages](docs/handover/MEDUSA-FOR-THE-BRIDGE.md) |
| Sell with several sellers, in cedis and dollars (planned) | [For the other teams](docs/handover/SELLERS-AND-CURRENCIES.md) |
| Report a security problem | [SECURITY.md](SECURITY.md) |
| Learn from it | [Lessons](docs/knowledge/README.md) |

## Quick start (local)

Needs Node 24, PostgreSQL 17 and Redis 7 ([details](docs/development/DEVELOPMENT_GUIDE.md)).

```
corepack enable
cp .env.template .env            # fill DATABASE_URL, REDIS_URL, secrets
pnpm install --frozen-lockfile
pnpm migrate && pnpm seed        # seed prints the publishable keys
pnpm exec medusa user -e you@example.test -p <password>
pnpm dev                         # http://localhost:9000/app is the admin
```

Checks: `pnpm typecheck`, `pnpm test` (also checks the documents), `pnpm build`; `node scripts/smoke-checkout.mjs` runs a real checkout against a running local server.

## History

Built in `WB-DevWorld/ContentDomains` (`services/commerce`) from 14 Dec 2026 and moved here on 18 Dec 2026. The first commits on `main` are those commits replayed with their authors, dates and messages; PR numbers in them refer to ContentDomains.
