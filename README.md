# CETECH Medusa

The Medusa v2 commerce backend behind the **Matlao shop**: CETECH's sellable catalogue, prices, carts, stock holds, orders, returns and Paystack payments, for the companies CETECH runs (CETECH and Consolidated Businesses).

> **Launch, 26 December 2026.** Other teams: our [live launch status](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md) says what is ready, what we need from you and what you are waiting for from us. It is updated about every 15 minutes. The steps for the day are in [`LAUNCH-26-DECEMBER.md`](docs/handover/LAUNCH-26-DECEMBER.md).

Products come from **ERPNext and the PIM through the Commerce Bridge**. Matlao (the hair and beauty app, repo `WB-DevWorld/ContentDomains`) reads them through Medusa's Store API and checks out against it. Paid orders go back to ERPNext through the Bridge.

```
PIM + ERPNext  --(Commerce Bridge)-->  CETECH Medusa  --(Store API)-->  Matlao storefront
      ^                                     |
      +------(orders, via the Bridge)-------+
```

- Agents: start with [`AGENTS.md`](AGENTS.md), then [`docs/handover/`](docs/handover/).
- How it is built and run: [`docs/MEDUSA.md`](docs/MEDUSA.md).
- How a change reaches staging and production: [`docs/handover/CONTINUOUS-DELIVERY.md`](docs/handover/CONTINUOUS-DELIVERY.md).
- What this project learned, for other teams (history, lessons, what we would do differently): [`docs/knowledge/`](docs/knowledge/README.md).
- Building another shop on this Medusa: [`docs/handover/STOREFRONT-GUIDE.md`](docs/handover/STOREFRONT-GUIDE.md).
- The API Matlao relies on: [`docs/handover/MATLAO-STOREFRONT-CONTRACT.md`](docs/handover/MATLAO-STOREFRONT-CONTRACT.md).
- Several sellers, cedis and dollars, for the other teams: [`docs/handover/SELLERS-AND-CURRENCIES.md`](docs/handover/SELLERS-AND-CURRENCIES.md).
- What the Commerce Bridge may call, and the signed order messages: [`docs/handover/MEDUSA-FOR-THE-BRIDGE.md`](docs/handover/MEDUSA-FOR-THE-BRIDGE.md).

## Quick start (local)

```
cp .env.template .env            # fill DATABASE_URL, REDIS_URL, secrets
pnpm install
pnpm migrate && pnpm seed        # seed prints the publishable keys
pnpm exec medusa user -e you@example.test -p <password>
pnpm dev                         # http://localhost:9000/app is the admin
```

Checks: `pnpm typecheck`, `pnpm test`, `pnpm build`; `node scripts/smoke-checkout.mjs` runs a real checkout against a running server (it refuses production).

## History

Built in `WB-DevWorld/ContentDomains` (`services/commerce`) from 14 Dec 2026 and moved here on 18 Dec 2026. The first commits on `main` are those commits replayed with their authors, dates and messages; PR numbers in them refer to ContentDomains.
