# ERPNext, PIM and Commerce Bridge: what they are, and what they need from Medusa

**You don't build any of these.** Another team owns ERPNext (`WB-DevWorld/CETECH-ERPNext`), the PIM (`WB-DevWorld/cetech_pim`) and the Commerce Bridge (`WB-DevWorld/cetech_commerce_bridge`). That team received a handover on 17 Dec 2026 telling it that Medusa exists, that the Bridge will connect to it, and that it does not build Medusa. This page is the mirror of that: what you need to know about them and what you owe them.

## What each one is (DOCUMENTED in their repos, 16–17 Dec)

- **ERPNext** on Frappe 16, deployed by Dokploy; production on four servers. Two companies: CETECH and Consolidated Businesses, each with its own warehouses and cost centres. ERPNext POS runs the physical shop. Since 17 Dec (ADR-0010) a paid online order gets a **draft** Payment Entry that a person submits (replacing "references only" of 20 Nov).
- **PIM** (`cetech_pim`): Frappe app in the same site. Product families, attributes, products, CT codes / ERPNext Item identity, media, text and translations, approval, a sealed publication snapshot. Public surface `cetech_pim/api.py`. Never names a store.
- **Commerce Bridge** (`cetech_commerce_bridge`): Frappe app in the same site. Store connections and keys, store ids, a send list with retries (1, 5, 15, 60, 240 minutes, then a person), take-in of incoming messages, stock, prices, orders (into **draft** Sales Orders), customers, delivery notes, Google feed, markets. A `woocommerce/` adapter and, since 17 Dec (PR 32, v0.14.2), a `medusa/` adapter, off by default. Rules: nothing is sent to a store unless it is Live, has a key the owner typed, and the owner switched it on; a connection needs a row in `CETECH-ERPNext/docs/CONNECTIONS.md`.

## Who owns what data

| Data | Source of truth | Reaches Medusa how | Medusa's role |
|---|---|---|---|
| Product content, images, attributes | PIM | Bridge creates/updates Medusa products and variants (admin API) | Read-only copy for selling |
| Item identity, SKU | PIM → ERPNext Item | Bridge, as variant `sku` | Keep SKUs unique; never invent SKUs |
| Prices (base, trade) | ERPNext price lists | Bridge sets variant prices in the GHS region | Read-only copy. Online coupons/promotions live in Medusa only |
| Stock | ERPNext (stock on hand) | Bridge sets `stocked_quantity` per location to an **online allocation** | Owns online holds and reservations |
| Company, warehouse, cost centre | ERPNext | Stock location metadata (`company`, `erpnext_company`, `erpnext_warehouse`, `erpnext_cost_center`, `placeholder`), product `metadata.company` | Keep them on locations; never change them by hand |
| Carts, checkout, holds | Medusa | — | Owns |
| Orders as placed | Medusa | Bridge reads paid orders → one **draft** Sales Order per company | Owns; exposes them |
| Payment outcome | Paystack | Reference on the Sales Order | Owns the Paystack session and verification |
| Fulfilment, delivery notes, invoices | ERPNext | Bridge sends a fulfilment per Delivery Note (PR 34/36, off) | Accepts fulfilments (core route, allowed for the Bridge's key) |
| Returns | Start in Medusa (RECOMMENDED) | ERPNext records return, credit note, restock | Initiate, refund through Paystack |
| Customers | Matlao (members) / the shop | Matched in ERPNext by email or phone | Carts carry email only today |

## The stock rule (decided 17 Dec, ADR-0009; built in Bridge 0.14.2)

```
online allocation = actual − non-Medusa reservations − POS open reserve − buffer
```

Medusa's own paid orders, once they are mirrored into ERPNext as Sales Orders, must be **left out** of that formula, otherwise the same unit is held twice (once by Medusa's reservation, once by the ERPNext order). Bridge 0.14.1 subtracts "open web orders" from stock; for Medusa, its own orders must be added back. The owner decided on 17 Dec: Medusa's own open orders are added back (the level's `reserved_quantity`), less 2 per item (or the family's "Units Kept Back"), never below nought.

## What you owe the Bridge team

**Built 18 Dec and deployed: 1, 3 and 4 (3's messages are switched off). See `MEDUSA-FOR-THE-BRIDGE.md`.** 2 is documented there; staging for 5 exists since 18 Dec.

1. **A limited admin API key** for the Bridge (owner types it into the Bridge), on staging first. Built: own user, key script, route allow-list.
2. **Stable conventions**, documented here and in `MULTI-COMPANY-AND-SALES-CHANNELS.md`: `metadata.company`, `metadata.company_name`, location metadata keys, channel names, and `store.metadata.channel_companies`.
3. **Signed webhooks** for `order.placed`, `order.canceled`, refunds (RECOMMENDED, so the Bridge doesn't poll only), plus a "changed since" read they can rely on. Agree the format with them; build it here.
4. **Fulfilment intake:** accept a fulfilment (with tracking) for a Medusa order when ERPNext delivers.
5. A staging Medusa they can test against, reachable from their staging site.

## The Bridge's Medusa adapter (merged 17 Dec as PR 32, replacing PR 22)

**Since then (read in their code at 0.18.0, 21 Dec):** PR 36 is merged, stock reaches Medusa within about a minute, and the receiver for our signed messages is built (off). Still missing there: refunds, categories, packs, customer-group prices, private-file pictures. The rest of this section is the state on 18 Dec.

What was on Bridge `main` on 18 Dec (their `docs/MEDUSA.md`): a Medusa store kind with a secret key (`sk_`, sent as HTTP Basic), a read-only connection test, stock figures sent as `stocked_quantity` to **existing** stock levels only, and paid orders (`authorized` or `captured`) read into one Store Order per company and made into draft Sales Orders, reference "Medusa order N, ABBR". On `main` it never creates anything at Medusa and never deletes. Not in it: signed Medusa webhooks and refunds. **Bridge PR 36** (18 Dec, open, built on fulfilment PR 34) adds products, variants, GHS prices (tax included), pictures (https only), `external_id` = PIM code, `metadata.company`/`company_name`, sales channels from `store.metadata.channel_companies`, a nought stock level per new variant, and a fulfilment per submitted Delivery Note. New products are drafts unless they tick "published at once"; product status is never sent; nothing is deleted. Admin routes it writes: `products`, `products/:id`, `products/:id/variants[/:id]`, `products/:id/options/:id`, inventory levels, `orders/:id/fulfillments`. Not yet: categories, packs, private-file pictures, customer-group prices. It needs on each stock location `erpnext_company`, `erpnext_warehouse`, `erpnext_cost_center`, `company`, and optionally `erpnext_tax_account`, `erpnext_delivery_account`. A variant SKU must be the ERPNext Item code (or a PIM code). Watch: Medusa releases a reservation only on fulfilment, so until fulfilment goes back, mark delivered orders fulfilled in Medusa.

### What the closed draft PR 22 did (for reference)

`feat/medusa-adapter` (closed 17 Dec, not merged): `medusa/client.py` (Medusa v2 admin API, secret key as Basic auth; read products and variants by SKU, locations, inventory levels and orders; its only write set `stocked_quantity`), stock through the send list (off by default), paid Medusa orders → draft SOs per company with warehouse and cost centre from the location metadata, idempotent by Medusa order id. It's theirs to restart or not. Don't reopen it.

## How to raise a request with them

Write the request (what, why, the contract change) and ask the owner to pass it to the ERPNext/PIM/Bridge team, or open an issue `[change] …` in `WB-DevWorld/CETECH-ERPNext` if the owner allows it. Don't push to their repositories.
