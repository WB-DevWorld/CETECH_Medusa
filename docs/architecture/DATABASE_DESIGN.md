# Database design

Checked on 24 Dec 2026 by building the database from `573801e` and reading it. **VERIFIED** unless marked.

## The short version

One PostgreSQL 17 database holds everything Medusa knows. It had 153 tables. Medusa owns 151 of them. This project adds **four** (two on that day, `staff_change` on 25 Dec and `store_core` on 28 Dec). Our other information sits in Medusa's own `metadata` fields, by the conventions below, which makes those conventions as important as a table.

- Medusa's tables are reached through Medusa's modules and queries. Two exceptions read them with SQL: `SESSION_FACTS_SQL` in [paystack-reconcile.ts](../../src/lib/paystack-reconcile.ts) and `LONE_ORDERS_SQL` in [lone-orders.ts](../../src/lib/lone-orders.ts). They are read-only, and CI runs them against the real tables, so a Medusa update that changes them is noticed.
- Redis holds events, workflow state, cache, locks and the counts of wrong staff passwords. Nothing in Redis is the only record of an order or a payment.
- Medusa's own tables are described at [docs.medusajs.com](https://docs.medusajs.com).

## Our tables

```mermaid
erDiagram
  ORDER ||--o| MOMO_PAYMENT : "order_id"
  CART ||--o| MATLAO_PLAN_PAYMENT : "cart_id"
  MOMO_PAYMENT {
    text id PK
    text order_id UK
    text status
    timestamptz expires_at
    boolean extended
    text transaction_id
    text confirmed_transaction_id UK
    text proof
    text proof_type
    timestamptz submitted_at
    timestamptz decided_at
    text decided_by
    text reason
  }
  MATLAO_PLAN_PAYMENT {
    text id PK
    text invoice_id UK
    text plan
    text interval
    text kind
    integer amount_minor
    text currency
    text cart_id UK
  }
```

Both, and `staff_change` below, also have `created_at`, `updated_at` and `deleted_at`. Rows are marked deleted, not removed, and the unique rules ignore marked rows. The lines to `ORDER` and `CART` are ids only: modules in Medusa do not share database keys, so the database does not enforce them.

### `momo_payment` ([model](../../src/modules/momo/models/momo-payment.ts))

One row for each order paid by manual Mobile Money. The database allows only these states:

```mermaid
stateDiagram-v2
  [*] --> awaiting_payment: order placed, 15 minutes
  awaiting_payment --> submitted: transaction ID and screenshot sent
  awaiting_payment --> expired: time ran out, order cancelled
  awaiting_payment --> rejected: staff
  submitted --> confirmed: staff saw the money, payment captured
  submitted --> rejected: staff, with a reason, order cancelled
```

`proof` holds the screenshot itself as base64 text (PNG, JPEG or WebP, at most 3 MB). It is **personal data**, deleted by the daily job `momo-proof-cleanup` 90 days after the order is closed (CM-039). Closed means completed, cancelled or fully refunded, counted from the last change; an open order keeps its picture and the job's log says how many there are.
`transaction_id` is what the shopper typed, and several orders may have the same one. `confirmed_transaction_id` is filled when staff confirm; it is unique, so one ID confirms one order (CM-050). It is empty again when the ID goes to another order because the first was cancelled.

`proof` holds the screenshot itself as base64 text (PNG, JPEG or WebP, at most 3 MB). It is **personal data**, to be deleted 90 days after the order is closed (CM-039); the job that does it is not built yet ([R-11](../project/RISKS_AND_MITIGATIONS.md)).

### `matlao_plan_payment` ([model](../../src/modules/matlao-plan-payment/models/plan-payment.ts))

Which basket pays which Matlao invoice. The unique invoice makes a repeated request safe. Amounts are whole pesewas, unlike Medusa's own amounts, which are in cedis.

### `staff_change` ([model](../../src/modules/staff-change/models/staff-change.ts))

One row for each change made in Admin by a person, or by a key that is not the Bridge's (CM-049): `actor_id`, `actor_type`, `method`, `route` (the address without ids), `object_id` (the ids from the address, or of what was made), `status`, and `created_at` for when. What was typed or answered is never kept. The `staff-changes-clean` job really removes rows after 180 days; a copy stays in dumps up to 30 days longer.

### `store_core` ([model](../../src/modules/store-core/models/store-core.ts))

The newest version of `core` seen on a sales channel of the storefront platform (CM-071): `id` is the channel's, `version` a whole number kept as text. Written with SQL in one step ([store-core.ts](../../src/lib/store-core.ts)), so that two servers never disagree. Never delete a row: an older `core` would count again.

## Information kept in `metadata`

| On | Field | Meaning | Written by |
|---|---|---|---|
| Product | `company`, `company_name` | The company that sells it (`cb` for shop goods) | Bridge |
| Product, variant | `owner`, `owner_name` | The business that supplied it | Bridge |
| Product | `no_pickup` | May not be collected; set on Matlao plans | `matlao-plans.ts` |
| Product | `matlao_plan` | It is a Matlao plan, not goods | `matlao-plans.ts` |
| Cart and order line | `owner`, `owner_name`, `matlao_source` | Carried through to ERPNext | Shop |
| Cart, order | `matlao_click` | A buyer Matlao sent here | Shop |
| Order | `lines_not_in_shop` | Lines sold after the product left the shop (MX-002) | Our subscriber |
| Stock location | `company` | Which company it belongs to | Seed |
| Stock location | `erpnext_company`, `erpnext_warehouse`, `erpnext_cost_center`, `erpnext_tax_account`, `erpnext_delivery_account` | What the Bridge writes on the Sales Order | `set-location-erpnext.ts` |
| Stock location | `delivery_holidays` | The company's public holidays (CM-048) | Staff, Settings > Delivery holidays |
| Stock location | `erpnext_delivery` | The last document of delivery days and hours from ERPNext (CM-064), as it was sent | The Bridge, through `/admin/bridge/delivery-settings` |
| Delivery choice (optional), order's delivery | `cetech_delivery` | Hours, days of the week and closed days (CM-048, CM-060). A value on the choice replaces the usual one; an order keeps what held when it was made | Our order hook |
| Stock location | `placeholder` | `true` until a person confirms the names | Seed, then that script |
| Store | `channel_companies` | Channel id to the companies it sells | Seed, `channel-company.ts`, `add-company.ts` |
| Store | `fixed_channels` | Channels that scripts may not widen | Seed |
| Sales channel | `core` | A store of the storefront platform: who gets the money of its sales, signed (CM-071) | The platform |
| User | `commerce_bridge` | The Bridge's own user | `bridge-access.ts` |
| Payment `data` | `reference`, `method` | The MoMo transaction ID, for ERPNext | Staff's Confirm |

Names that other systems match exactly, so they are never renamed without their team: tax codes `VAT`, `NHIL`, `GETFUND`; tax rate codes `GH-CO-<company>`; delivery codes `<company>-delivery`, `-pickup`, `-delivery-next-day`, `-delivery-same-day`, `-delivery-station`. Renaming one is a data change ([LL-014](../knowledge/LESSONS_LEARNED.md#ll-014)).

## Migrations

- **Create the database and bring it up to date:** `pnpm migrate`. On servers it runs by itself at start. With three servers, [migrate.mjs](../../ops/cluster/migrate.mjs) uses a lock so that one does it while the others wait.
- **They only go forward.** Undoing code does not undo the database. Add first, and remove only in a later release ([CONTINUOUS-DELIVERY.md](../handover/CONTINUOUS-DELIVERY.md#limits)).
- **Change one of our tables:** edit the model, then `pnpm exec medusa db:generate <module>`, read the file it makes, run the tests and `pnpm migrate` twice. The `momo` module has no snapshot file, so read its next generated migration with extra care.
- **Before a change on production:** a fresh dump ([OPERATIONS_GUIDE.md](../operations/OPERATIONS_GUIDE.md#backup-and-recovery)).
