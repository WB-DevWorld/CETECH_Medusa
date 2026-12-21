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

**Since 20 Dec 2026 (CM-024, CETECH-ERPNext ADR-0011): Consolidated Businesses (`cb`) sells every online order.**

- The Bridge sends the shop's products under `cb` (the seller of record), whichever business owns them in ERPNext, so a basket is **one checkout, one Paystack payment, one order**. Mixed baskets need nothing special.
- **Owners stay visible (CM-025, 21 Dec): Matlao is a unified marketplace.** Each product also carries `metadata.owner` (business code, e.g. `kingsales`) and `metadata.owner_name` from the Bridge; each cart line carries `owner`, `owner_name` and `matlao_source` from Matlao, and Medusa copies line metadata onto the order's line items. The Bridge reads them for ERPNext's weekly settlement. Keep products of every owner in the Matlao channel. Its selling company is `cb` alone (CM-028): the CETECH location is unlinked from it, so a Matlao basket can only be filled from the Consolidated Businesses store, and only `cb-delivery` / `cb-pickup` are offered. Run `COMPANY_CODE=cetech CHANNEL="Matlao shop" ACTION=remove pnpm exec medusa exec ./src/scripts/channel-company.ts` on each environment (staging 21 Dec; production when the owner says). Matlao checks out with `cb-delivery` or `cb-pickup` (made by the seed for every company as `<code>-delivery` / `<code>-pickup`).
- One Paystack account for both storefronts (owner confirmed 21 Dec; whose account and its details to follow). No Paystack subaccount split; the businesses are settled weekly inside ERPNext.
- The Bridge makes one draft Sales Order for the shop per order, tagged with the storefront (from `sales_channel_id`), platform "Medusa" and `display_id` as "Store order number".
- What still assumes per-company selling, to change only when the owner says so: the "CETECH Next.js shop" channel is fixed to `cetech` (`src/scripts/ghana.ts`, `fixed_channels` in store metadata) and must sell `cb` before that storefront opens; the `cetech` location, delivery options and tax lines stay in place but carry no online products.
- Before 20 Dec the rule was one checkout and one order per company, with a split payment planned (CM-008, superseded).

## Connected stores (Matlao's side, for context)

Matlao can connect many Medusa and WooCommerce stores at once, each "sell here" (checkout in Matlao) or "send out" (redirect, with per-click and/or tracked-sale commission). Each pays Matlao a monthly fee plus commission, prepaid from the store owner's Matlao wallet. That billing is Matlao's, in ContentDomains. This Medusa is connected as store `cetech`, sell here.
