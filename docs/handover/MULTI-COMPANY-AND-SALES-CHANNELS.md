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
| Matlao shop | Matlao API | `cb` only (CM-028), by setting `store.metadata.channel_companies` (channel id → list of codes). The seed's default is both, and a later seed never overwrites the setting. | Matlao (ContentDomains) |
| CETECH Next.js shop | CETECH Next.js API | `cb` only, no longer fixed (CM-029) | CETECH's own Next.js storefront: being built by the Complicated-Storefront team |

The Bridge (other team) puts a product into a channel only when its company is listed for that channel, and removes it when not.

### A new shop (CM-051)

No change of code. On production each step waits for the owner's word. In the `medusa` container, in `/srv/.medusa/server`:

1. **See what it would make:** `SHOP_NAME="Acme Tools" COMPANY_CODE=cb /srv/node_modules/.bin/medusa exec ./src/scripts/new-shop.js`. The company must be here already (`add-company` adds one).
2. **Make it:** the same with `ACTION=make`. It makes the sales channel, lets that one company sell there with its stock location, and makes a publishable key for this channel alone. It prints the channel's id, the key (public) and what is left to do. Safe to run again: it changes nothing that is there, and a later seed keeps it.
3. **Payments:** add the shop to `PAYSTACK_SHOPS`, try the value, and deploy at a quiet time, because every shop feels a restart ([how](PAYMENTS-AND-PAYSTACK.md#a-further-shop-by-a-setting-cm-051)).
4. **Customer sign-in,** if the shop has it: [SHOP-SIGN-IN.md](SHOP-SIGN-IN.md).
5. **Products:** the Commerce Bridge sends the company's products to the new channel. Until then the key lists none.

## Orders

**Since 20 Dec 2026 (CM-024, CETECH-ERPNext ADR-0011): Consolidated Businesses (`cb`) sells every online order.**

- The Bridge sends the shop's products under `cb` (the seller of record), whichever business owns them in ERPNext, so a basket is **one checkout, one Paystack payment, one order**. Mixed baskets need nothing special.
- **Owners stay visible (CM-025, 21 Dec): Matlao is a unified marketplace.** Each product also carries `metadata.owner` (business code, e.g. `kingsales`) and `metadata.owner_name` from the Bridge; each cart line carries `owner`, `owner_name` and `matlao_source` from Matlao, and Medusa copies line metadata onto the order's line items. The Bridge reads them for ERPNext's weekly settlement. Keep products of every owner in the Matlao channel. Its selling company is `cb` alone (CM-028): the CETECH location is unlinked from it, so a Matlao basket can only be filled from the Consolidated Businesses store, and only `cb-delivery` / `cb-pickup` are offered. Run `COMPANY_CODE=cetech CHANNEL="Matlao shop" ACTION=remove pnpm exec medusa exec ./src/scripts/channel-company.ts` on each environment (staging 21 Dec; production when the owner says). Matlao checks out with `cb-delivery` or `cb-pickup` (made by the seed for every company as `<code>-delivery` / `<code>-pickup`).
- One Paystack account for both storefronts (owner confirmed 21 Dec; whose account and its details to follow). No Paystack subaccount split; the businesses are settled weekly inside ERPNext.
- The Bridge makes one draft Sales Order for the shop per order, tagged with the storefront (from `sales_channel_id`), platform "Medusa" and `display_id` as "Store order number".
- The "CETECH Next.js shop" channel sells `cb` only and is no longer fixed (CM-029; staging 21 Dec, production on the owner's word). The `cetech` location, delivery options and tax lines stay in place but are linked to no online channel.
- Before 20 Dec the rule was one checkout and one order per company, with a split payment planned (CM-008, superseded).

## Connected stores (Matlao's side, for context)

Matlao can connect many Medusa and WooCommerce stores at once, each "sell here" (checkout in Matlao) or "send out" (redirect, with per-click and/or tracked-sale commission). Each pays Matlao a monthly fee plus commission, prepaid from the store owner's Matlao wallet. That billing is Matlao's, in ContentDomains. This Medusa is connected as store `cetech`, sell here.
