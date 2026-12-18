# Architecture

Established decisions are marked **(decided)**; proposals **(RECOMMENDED)**. The end-to-end flow from ERPNext to the Matlao storefront is in `MASTER-PROJECT-HANDOVER.md` section 3.

## Boundaries (decided, owner 18 Dec 2026)

```mermaid
flowchart TB
  subgraph T1["ERPNext / PIM / Bridge team"]
    ERP[ERPNext] --- PIM[PIM] --- BR[Commerce Bridge]
  end
  subgraph T2["CETECH Medusa team (this repo)"]
    M1["Medusa 1: CETECH's shop backend"]
    M2["Medusa 2: marketplace (later, RECOMMENDED)"]
  end
  subgraph T3["Matlao team (ContentDomains)"]
    MAPI[Matlao API] --- MWEB[Matlao storefront]
  end
  BR <-->|"admin API, webhooks"| M1
  MAPI -->|"Store API contract"| M1
  MAPI -.-> M2
  M2 -. "daily commission journal only" .-> ERP
  WOO["WooCommerce stores (per company)"] <--> BR
  MAPI -->|"connected stores (redirect or sell)"| WOO
  POS["ERPNext POS (physical shop)"] --- ERP
```

## Inside Medusa 1 (decided, built)

- One store, one region (Ghana, GHS, tax-inclusive).
- One stock location per ERPNext company; location metadata carries company, warehouse and cost centre.
- Products tagged with `metadata.company`; channels decide which companies each storefront sees.
- Payment: Paystack provider with Matlao's checks; manual provider only outside production.
- Modules: Redis event bus, cache, locking and workflow engine when `REDIS_URL` is set.
- Subscriber: Matlao tracking (off unless configured).

## Interfaces

| Interface | Direction | Status |
|---|---|---|
| Store API with "Matlao API" key | Matlao → Medusa | Built (contract in `MATLAO-STOREFRONT-CONTRACT.md`) |
| Conversions report | Medusa → Matlao | Built, off for the sell-here store |
| Admin API with a scoped key | Bridge → Medusa (products, prices, allocation, fulfilment) | Not built on the Bridge side |
| Order webhooks, signed | Medusa → Bridge | Not built (RECOMMENDED) |
| Paystack hosted page, verify, webhook | Medusa ↔ Paystack | Built; never tested with a real test key |

## Deployment shape

Dokploy project "CETECH_Medusa" on separate staging and production servers (decided). Inside: Medusa, Postgres 17, Redis 7, private network, one https domain (RECOMMENDED). See `DEPLOYMENT-AND-INFRASTRUCTURE.md`.
