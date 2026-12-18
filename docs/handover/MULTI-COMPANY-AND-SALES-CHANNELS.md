# Companies and sales channels

All HISTORICAL (owner, 14 Dec 2026 20:31–20:43) and VERIFIED in `src/scripts/`.

## Companies

| Code (`metadata.company`) | ERPNext company | Stock location | ERPNext warehouse | Cost centre |
|---|---|---|---|---|
| `cetech` | CETECH | CETECH store | `Stores - CETECH` (placeholder) | `Main - CETECH` (placeholder) |
| `cb` (was `consolidated` until 19 Dec 2026) | Consolidated Businesses | Consolidated Businesses store | `Stores - CB` (placeholder) | `Main - CB` (placeholder) |

- Location metadata keys: `company`, `erpnext_company`, `erpnext_warehouse`, `erpnext_cost_center`, `placeholder: true` (until the owner gives the real names). Addresses are "To be confirmed", city Accra.
- Each location has its own delivery (GHS 30 placeholder) and free pickup options named after the company.
- Add a later company without code: `COMPANY_CODE=acme COMPANY_NAME="Acme Ltd" COMPANY_WAREHOUSE="Stores - ACME" COMPANY_COST_CENTER="Main - ACME" SELL_ON="Matlao shop" pnpm exec medusa exec ./src/scripts/add-company.ts`.

## Channels

| Channel | Publishable key title | Companies | Storefront |
|---|---|---|---|
| Matlao shop | Matlao API | By setting `store.metadata.channel_companies` (channel id → list of codes). Default both. A later seed never overwrites it. | Matlao (ContentDomains) |
| CETECH Next.js shop | CETECH Next.js API | CETECH only, fixed; refuses others | CETECH's own Next.js storefront: **not built; who builds it is UNKNOWN** |

The Bridge (other team) puts a product into a channel only when its company is listed for that channel, and removes it when not.

## Orders

- A Matlao basket with both companies becomes **one checkout and one order per company**, so each goes back to its own ERPNext company.
- Who collects the money for a mixed basket is the owner's decision. RECOMMENDED: one Paystack charge split to each company's Paystack subaccount (not built).

## Connected stores (Matlao's side, for context)

Matlao can connect many Medusa and WooCommerce stores at once, each "sell here" (checkout in Matlao) or "send out" (redirect, with per-click and/or tracked-sale commission). Each pays Matlao a monthly fee plus commission, prepaid from the store owner's Matlao wallet. That billing is Matlao's, in ContentDomains. This Medusa is connected as store `cetech`, sell here.
