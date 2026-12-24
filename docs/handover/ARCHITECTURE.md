# Architecture

The parts of CETECH Medusa, who owns what around it, and why it is shaped this way. Rewritten 24 Dec 2026 from the code at `573801e`. Decisions are in the [register](DECISION-REGISTER.md); labels in [DOCUMENTATION_MAINTENANCE.md](../../DOCUMENTATION_MAINTENANCE.md#labels).

- How facts move through it: [DATA_FLOWS.md](../architecture/DATA_FLOWS.md)
- Tables and metadata: [DATABASE_DESIGN.md](../architecture/DATABASE_DESIGN.md)
- Addresses: [API_REFERENCE.md](../architecture/API_REFERENCE.md)

## Boundaries (decided, owner 18 Dec 2026)

```mermaid
flowchart TB
  subgraph T1["ERPNext, PIM and Bridge team"]
    ERP[ERPNext] --- PIM[PIM] --- BR[Commerce Bridge]
  end
  subgraph T2["This repository"]
    M1["CETECH Medusa"]
  end
  subgraph T3["Matlao team"]
    MAPI[Matlao API] --- MWEB[Matlao shop]
  end
  subgraph T4["Complicated Storefront team"]
    SHOP["CETECH's own web shop"]
  end
  BR <-->|"Admin API with a limited key; signed messages"| M1
  MAPI -->|"Store API, its own key and channel"| M1
  SHOP -->|"Store API, its own key and channel; sign-in notes"| M1
  M1 <-->|"payment page, verify, webhook"| PS[Paystack]
  AL[AccessLobby] --- SHOP
  WOO["WooCommerce shops"] <--> BR
```

A second Medusa for other sellers' goods (a marketplace) is **decided for later and not started** (CM-010).

## Principles

1. **One owner for each fact.** ERPNext: stock on hand, prices, tax, books. PIM: product content and where it may be sold. Medusa: baskets, holds, online orders, payment state. AccessLobby: who a person is.
2. **Medusa is extended, never changed.** Everything of ours is a module, hook, subscriber, job, route or middleware.
3. **Shops differ by set-up, not by code.** A shop is a sales channel with its key, its companies, its Paystack return page and label.
4. **Rules run on the server.** A shop is never trusted for a price, a product's availability, or who is paying.
5. **Side work never breaks the sale.** Alerts and messages may fail; the order does not.
6. **Off until switched on.** A feature waits behind a setting, and unsafe settings stop the start.

## Inside Medusa

One store, one region (Ghana, cedis, prices with tax inside). One stock location for each ERPNext company.

### Modules

| Module | What it does | Decision |
|---|---|---|
| `matlao-paystack` | Paystack, wrapped around a community plugin: exact amount and currency, card and Mobile Money only, each shop's own return page and label | M-117, CM-035 |
| `momo`, `momo-provider` | Manual Mobile Money: the table, and the payment provider `pp_momo_momo` | CM-033 |
| `matlao-plan-payment` | Which basket pays which Matlao invoice | CM-032 |
| `ghana-tax` | VAT, NHIL and GETFund as separate lines (`tp_ghana_ghana`) | CM-022, CM-023 |
| `shop-sign-in` | Customers who arrive with a shop's signed note | CM-036 |

Medusa's own Redis modules (events, workflows, cache, locks) are used when `REDIS_URL` is set, and its S3 file module when `S3_BUCKET` is set.

### Checks inside Medusa's workflows (hooks)

| Hook | What it does |
|---|---|
| `sales-channel-guard` | Refuses a product outside the shop's channel when a basket is made or a line added or raised (CM-026). Also refuses an amount that a product isn't sold in (`cetech_order_rule`), lowering included. It does not run at completion: the shopper may already have paid. The whole basket is looked at once more when a payment starts (`stillSold` in [middlewares.ts](../../src/api/middlewares.ts)) |
| `sold-as` | Keeps condition, faults and warranty on each order line (`metadata.cetech_sold_as`) as they stood when the order was made. A failure is logged and never stops the order |
| `shop-prices` | A price list for one sales channel counts in every basket, and a new list for a shop or a customer group reaches every server within a minute, not only the one it was made on (issue 64) |
| `shop-customers-only` | A customer account is made only for a person a shop signed for (CM-036) |
| `paid-promotions` | A promotion that ended or ran out after the payment started no longer stops the order; the use is counted, also above the limit (issue 78). Leans on private parts of the promotion module, so run `scripts/smoke-promotions.mjs` after each Medusa update |

### After an event (subscribers)

| Subscriber | What it does |
|---|---|
| `bridge-order-webhooks` | Signed messages to the Bridge. Off until set |
| `shop-order-webhook` | The same signed message to CETECH's own shop when one of its orders is placed. Off until set |
| `company-tax-rules` | Puts a new or changed product on its company's tax lines |
| `matlao-plan-payments` | Tells Matlao a plan was paid, refunded or cancelled |
| `matlao-tracking` | Reports sales Matlao sent here. Off until set |
| `momo-hold` | Starts the 15 minutes of a Mobile Money order |
| `order-lines-outside-channel` | Marks an order whose product left the shop between basket and payment, and alerts (MX-002) |

### On a clock (jobs)

| Job | How often | What it does |
|---|---|---|
| `momo-expire` | Every minute | Cancels Mobile Money orders whose time ran out without proof |
| `momo-proof-cleanup` | Daily, 03:20 UTC | Deletes a Mobile Money screenshot 90 days after its order closed (CM-039) |
| `paystack-reconcile` | Every 15 minutes | Finds payments without an order and alerts. Never repairs by itself (MX-001) |

### In front of every request (middleware)

In [middlewares.ts](../../src/api/middlewares.ts): the Bridge's allow-list, Matlao's shared secret, the shop for a Paystack payment, the closed order-transfer address, a larger limit for screenshots, and alerts on server errors.

### In the Admin

Two pages (MoMo payments; Settings, Commerce Bridge) and a tax box on the order page, in [src/admin/](../../src/admin/).

## Interfaces

| Interface | Direction | State, 24 Dec 2026 |
|---|---|---|
| Store API, one key for each shop | Shops to Medusa | Deployed on staging and production |
| Admin API with a limited key | Bridge to Medusa: products, prices, stock, tax; orders read; fulfilment | Built on both sides. In use on staging; on production the connection is made and waits for ERPNext's update |
| Signed order messages | Medusa to Bridge | Built on both sides, off (MX-012) |
| Payment page, verify, webhook | Medusa and Paystack | Tested with test cards on staging. No live payment has run |
| Plan payments | Matlao and Medusa | Built on both sides, off |
| Tracked sales | Medusa to Matlao | Built, off |
| Sign-in notes | CETECH's shop to Medusa | On staging; off on production |

## Deployment shape

```mermaid
flowchart TB
  U["Shoppers, shops, Paystack, Bridge"] --> LB["Load balancer"]
  LB --> N1 & N2 & N3
  subgraph N1["Server 1"]
    C1[Caddy] --> A1["Medusa, worker"] --> H1[HAProxy]
  end
  subgraph N2["Server 2"]
    C2[Caddy] --> A2["Medusa, worker"] --> H2[HAProxy]
  end
  subgraph N3["Server 3"]
    C3[Caddy] --> A3["Medusa, worker"] --> H3[HAProxy]
  end
  H1 & H2 & H3 --> DB[("Main PostgreSQL and Redis<br/>on one server, live copies on the others")]
  DB --> S3[("Off-site dumps")]
```

- **Production:** three equal servers that take over from each other (CM-034): [PRODUCTION-CLUSTER.md](PRODUCTION-CLUSTER.md). The earlier single server is stopped and kept.
- **Staging:** one server with Medusa, PostgreSQL and Redis: [DEPLOYMENT-AND-INFRASTRUCTURE.md](DEPLOYMENT-AND-INFRASTRUCTURE.md).
- **The path from a change to production:** [CONTINUOUS-DELIVERY.md](CONTINUOUS-DELIVERY.md).

## Known limits

- One region and one currency. Dollars are planned (CM-037).
- One Medusa answers one shopper well inside the speed budgets, but went over them with ten who never pause, on a small test machine (MX-008). Production has three servers and has not been measured.
- The free edition has no roles for staff and no limited keys; the Bridge's limits are ours.
- Returns exist in no system (MX-005).
- Two lines for the same stock (a pack and its single piece) are added up when a basket is made or a line is added or raised, and the whole basket is looked at again when a payment starts ([issue 63](https://github.com/WB-DevWorld/CETECH_Medusa/issues/63)). A basket holds no stock, so two shoppers paying in the same minutes for the last pieces is still possible.
