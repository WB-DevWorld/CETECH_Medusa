# Contract: what the Matlao storefront needs from CETECH Medusa

**Owners.** The CETECH Medusa team (this repo) owns everything on the Medusa side of this contract and keeps it working. The Matlao team (`WB-DevWorld/ContentDomains`) owns the Matlao API and storefront that call it. Either side changing anything below updates this file in the same pull request and tells the other team before merging. (Ownership split: owner, 18 Dec 2026.)

Matlao never calls Medusa from the browser. The **Matlao API** calls Medusa server to server (`apps/api/src/shop/medusa.ts`, `stores.ts`, `shop.service.ts` in ContentDomains). It uses **only the Store API with a publishable key**; it holds no Medusa admin key. Matlao's tests use a fake Medusa that follows this contract (`apps/api/test/shop-stores.test.ts`).

Verified against ContentDomains `main` at `e5b49e3` (18 Dec 2026) and this repo's seed.

---

## 1. Connection

Matlao lists Medusa as a connected store in its environment variable `MATLAO_SHOP_STORES` (JSON list):

```json
[{"key":"cetech","kind":"medusa","mode":"sell","label":"CETECH",
  "url":"https://<medusa staging host>","publishableKey":"pk_<Matlao API key>"}]
```

Optional fields: `paymentProvider` (default the Paystack provider id), `manualPayment` (true only on staging, for simulated checkouts with the manual provider), `productUrl` (redirect stores only).

What you must provide:
- **A base URL Matlao's API can reach.** On the old staging server this was `http://commerce:9000` on a shared Docker network. On the new CETECH_Medusa servers it will be a different machine, so it must be **https** with a valid certificate: Matlao accepts plain `http` only for the internal names `commerce`, `medusa`, `localhost` and `127.0.0.1`.
- **The "Matlao API" publishable key**, linked to the "Matlao shop" sales channel. The seed creates it and prints it. The owner hands it to the Matlao team; it never goes in git.
- **Medusa's `/health`** answering 200.
- Timeouts: Matlao gives every call 15 seconds. When Medusa can't be reached at checkout, Matlao answers "Nothing was charged…" (503).

## 2. Calls Matlao makes (all with header `x-publishable-api-key`)

| # | Call | Used for | What Matlao relies on |
|---|---|---|---|
| 1 | `GET /store/regions?limit=20` | Find the Ghana region | A region with `currency_code: "ghs"`. If none, the shop shows Medusa as down. |
| 2 | `GET /store/products?region_id=…&limit=100&offset=…&fields=*variants.calculated_price,+variants.inventory_quantity,*variants.options,*options,*options.values,*images,*categories,+metadata` | The catalogue, paged up to 1,000 products | See section 3. |
| 3 | `POST /store/carts` `{region_id, email, metadata, items:[{variant_id, quantity}], shipping_address:{first_name, address_1, city, country_code:"gh"}}` | Start checkout for one seller (one company) | `cart.id`, `total`, `currency_code`. Cart metadata: `matlao_order` (Matlao's order id), `matlao_environment`, `company`. |
| 4 | `GET /store/shipping-options?cart_id=…` | Delivery and pickup choices, priced before payment | `id`, `name`, `amount` (or `calculated_price.calculated_amount`), `type.code` = `delivery` or `pickup`. Options of every location in the channel are listed; Matlao shows only the basket's company. **From 23 Dec (CM-031, additive):** each company also offers `<company>-delivery-next-day` (GHS 50, `amount` 0 when the goods reach GHS 10,000, so read `amount` after every basket change), `<company>-delivery-same-day` (GHS 80, also 0 from GHS 10,000) and `<company>-delivery-station` ("Outside Greater Accra, by bus from …", GHS 30). Show `type.description` under each, it carries the timing. The GHS 30 Delivery stays until Matlao shows these, then it is switched off (it disappears from this list; old orders keep it). **CM-060 (additive, 26 Dec, not merged):** next-day and same-day also carry `metadata.cetech_delivery` with their hours and `day_if_paid_now`, and same-day is missing while it can't arrive today. Read the list again before payment ([STOREFRONT-GUIDE.md](STOREFRONT-GUIDE.md), section 4). |
| 5 | `POST /store/carts/:id/shipping-methods` `{option_id}` | Add the chosen option | Updated `total` and `shipping_total`. **CM-044 (additive, 24 Dec):** if the address ever carries a region (`province`) other than Greater Accra, same-day and next-day are refused here and in step 6 with a 400 and a sentence to show. Matlao sends no region today, so nothing changes for it and its own area list stays the only check. |
| 6 | `POST /store/payment-collections` `{cart_id}` then `POST /store/payment-collections/:id/payment-sessions` `{provider_id, data:{email}}` | Start Paystack | The session's `data.paystackTxAuthorizationUrl` (https) is the hosted page Matlao sends the member to. Manual provider: no URL. |
| 6 | `POST /store/payment-collections` `{cart_id}` then `POST /store/payment-collections/:id/payment-sessions` `{provider_id, data:{email}}` | Start Paystack | The session's `data.paystackTxAuthorizationUrl` (https) is the hosted page Matlao sends the member to. Manual provider: no URL. **CM-052 (built, not merged):** when a price in the basket changed since the item was added, this answers 400 once with `code: total_changed` and a sentence to show. Read the basket again, show the new total, then start again. A basket whose prices still hold behaves as before. A basket without a delivery choice, or whose choice was switched off, answers 400 with `code: no_delivery`: ask for the delivery again |
| 7a | **Manual MoMo (CM-033, added 23 Dec 2026, additive).** `pp_momo_momo` as the payment session, then `GET /store/momo/:order_id?email=`, `POST /store/momo/:order_id/extend` and `POST /store/momo/:order_id/proof`. The order exists at once but is **not paid** until `status` is `confirmed`. See MANUAL-MOMO.md. **Added 25 Dec (CM-045):** a basket with more than 10 pieces of one product, or a person who already has an unpaid MoMo order, is refused with 400 `not_allowed` and a `message` to show | The 15-minute waiting screen, the one extension, "I have made payment" with transaction ID and screenshot, and the status afterwards | `momo: {status, seconds_left, can_extend, account, message, ...}` |
| 7b | **Cancel an unpaid MoMo order (CM-073, additive, 31 Dec, not merged).** `POST /store/momo/:order_id/cancel` `{email}` while `can_cancel` is true. `GET /store/momo/:order_id` also gives `can_cancel`, `order_number`, `placed_at`, `decided_at` and `cancelled_by` (`shopper`, `shop`, `time` or `null`) | "Cancel order" on the waiting screen | `momo` with `status: "rejected"` (no new state) and `cancelled_by: "shopper"`, or 409 with a `message` to show. The stock is free at once. A card order that is not paid needs no call: see [STOREFRONT-GUIDE.md](STOREFRONT-GUIDE.md#51-giving-up-an-order-that-is-not-paid) |
| 8 | `GET /store/carts/:id/tax-split[?lines=true]` (basket, checkout) and `GET /store/orders/:id/tax-split[?lines=true]` (order page, receipt). **Added 19 Dec 2026, additive.** See section 3a. | Show the Ghana tax split GRA expects | `tax_split: {currency_code, total, net, tax_total, taxes:[{code, name, rate, amount}]}`, in cedis rounded to the pesewa. `taxes` is VAT 15%, NHIL 2.5%, GETFund 2.5% in that order (as ERPNext sets them for the company), or empty when ERPNext has the company's tax off. `net + taxes = total` exactly; `total` is Medusa's own total. Show these lines on the basket, checkout, order page and receipt. The same lines, unrounded, are in `items[].tax_lines` and `shipping_methods[].tax_lines` (`code` `VAT`, `NHIL`, `GETFUND`). See GHANA-TAX.md. |
| 7 | `POST /store/carts/:id/complete` | Finish after payment (member returns, or Matlao's worker polls) | `{type:"order", order:{id, display_id, total, currency_code}}` once Paystack confirms; While not paid, **400 `not_allowed`**, "Session: … was not authorized with the provider." (corrected 24 Dec 2026, nothing changed in Medusa: this file said `{type:"cart", error}`, which Medusa also allows but does not give for a Paystack payment that was left or failed; tried with a pretend Paystack). Medusa must verify with Paystack before making the order. Matlao cancels unpaid checkouts after 24 hours and flags a paid total that differs from what the member saw. |

Matlao does **not** call Medusa for: customers or accounts (members sign in with AccessLobby; the cart carries only email), order history, returns, or fulfilment. Those gaps are listed in section 5.

## 3. Product data Matlao reads

| Medusa field | How Matlao uses it | Who sets it |
|---|---|---|
| `id`, `variants[].id` | Matlao's ids are `med-<store>-variant_…`, `med-<store>-prod_…`, `med-<store>-prod_…-variant_…`. **Ids must be stable**: bags, saved items and orders hold them. | Medusa |
| `title`, `subtitle`, `description`, `handle`, `thumbnail`, `images[].url` (https only), `categories[].name` | Product card and page | Bridge (from the PIM) |
| `options`, `variants[].options` | Variation pickers (up to 8 attributes, 40 values each) | Bridge |
| `variants[].calculated_price.calculated_amount` | Price in cedis, tax included (VAT, NHIL and GETFund are inside it, never added on top). Variants without a price are hidden. | Bridge (ERPNext price list) |
| `variants[].inventory_quantity`, `manage_inventory`, `allow_backorder` | Stock shown. Not managed or backorder allowed = shown as 99. | Bridge (online allocation) |
| `metadata.company` (lowercase code, e.g. `cetech`, `cb`; Consolidated Businesses was `consolidated` until 19 Dec 2026) | Which company sells it. Since 20 Dec (CM-024) the Bridge sends every product as `cb`, so a basket is always one checkout. **Required.** | Bridge |
| `metadata.company_name` | "From Consolidated Businesses" on the product | Bridge |
| `metadata.owner`, `metadata.owner_name` | The business that owns the goods (e.g. `kingsales`, "KingSales"), beside the selling company (CM-025). Without them Matlao uses the company. | Bridge |
| Cart line `metadata`: `owner`, `owner_name`, `matlao_source` | Sent by Matlao on `POST /store/carts/:id/line-items`; Medusa keeps them on the order's line items (checked in CI). Cart `metadata`: `company` (`cb`), `matlao_order`, `matlao_environment`. | Matlao |
| `metadata.no_pickup: true` | Hides pickup for that product | Bridge (optional) |

## 3a. Tax display (Matlao's admin setting)

Matlao's admin chooses how checkout shows tax: **final price only**, **price plus total tax**, or **price plus the VAT, NHIL and GETFund breakdown**. The setting is Matlao's; Medusa gives what all three need. Prices are always tax-included, so the amount the member pays is the same in every mode.

| Need | Where (cart and order alike) |
|---|---|
| Final price of an item | `items[].total` (and `items[].unit_price`, tax included) |
| Final total paid | `total` (cart, order) or `tax_split.total` |
| Total tax, unrounded | `tax_total`, `items[].tax_total`, `shipping_methods[].tax_total` |
| Total tax, rounded to the pesewa | `tax_split.tax_total` (cart or order), `tax_split.items[].tax_total` with `?lines=true` |
| Each tax line, unrounded | `items[].tax_lines[]` and `shipping_methods[].tax_lines[]`: `code` (`VAT`, `NHIL`, `GETFUND`), `rate` (%), `total` (amount), `subtotal` (the net it is on). Use `code`, not `description`. |
| Each tax line, rounded, per cart or order | `tax_split.taxes[]`: `code`, `name` (to show), `rate`, `amount`; with `tax_split.net` |
| Each tax line, rounded, per item and delivery line | `tax_split.items[]` and `tax_split.shipping_methods[]` with `?lines=true`: `{id, total, net, tax_total, taxes[]}`; `id` is the cart or order line's id |

Rules: amounts are cedis. Rounded figures are half up to the pesewa, and each set adds up exactly (`net + taxes = total`). Per-line figures are rounded line by line, so their sum can differ from the cart's or order's figures by a pesewa: show the cart or order figures as the totals. `taxes` is empty when ERPNext has the company's tax off; then show the price only. Which lines exist and their rates come from ERPNext (through the Bridge), so show whatever lines are there rather than a fixed three.

## 4. Sales tracking back to Matlao (send-out stores)

`src/subscribers/matlao-tracking.ts` reports orders whose cart carries `metadata.matlao_click` to `POST <MATLAO_TRACKING_URL>/api/shop/stores/:key/conversions` with `Authorization: Bearer mts_…`. It applies only when this Medusa is connected to Matlao in redirect mode and pays commission on tracked sales; for the "sell here" store `cetech` it stays off. Settings: `MATLAO_TRACKING_URL`, `MATLAO_TRACKING_STORE_KEY`, `MATLAO_TRACKING_TOKEN`. The body and answers are defined in ContentDomains `docs/API-CONTRACT.md`, "What connected stores pay".

## 5. Gaps both teams know about

1. **Fulfilment:** Matlao's admin "dispatch" and "collected" steps change only Matlao's order. The Medusa order stays unfulfilled. Decide with the Bridge team whether ERPNext's Delivery Note drives Medusa fulfilment (RECOMMENDED: yes, through the Bridge), and whether Matlao should read the status back.
2. **Delivery price check:** on the 15 Dec staging order, the GHS 30 delivery line on the Medusa order was not checked.
3. **Mixed baskets:** settled 20 Dec (CM-024). Consolidated Businesses sells everything, so products all carry `company: cb` and a mixed basket is one checkout and one payment. Since 21 Dec (CM-025) Matlao sends one cart per basket whoever owns the goods, with the owner on each line, and can show `owner_name` instead of the company.
4. **Returns and refunds** start nowhere yet.
5. **A real storefront that keeps `matlao_click`** in cart metadata is only described, not built (applies to redirect stores).

## 5a. Refusals Matlao can show as they are

- Adding or raising a basket line whose product is not in the cart's sales channel (CM-026) answers `type: not_allowed` with a message that names the product, for example `Not sold in this shop: "Matte paint 4L". Remove it from your basket to continue.` (since 21 Dec, MX-006; it used to list variant ids). The message still starts with `Not sold in this shop`.
- An order paid for a product that left the shop after it was in the basket is completed and marked for staff with order metadata `lines_not_in_shop` (`item_id`, `title`), MX-002. Matlao may show "we are checking availability" for such an order.

- Sold out (CM-073, not merged): two of Medusa's own sentences are replaced, with `code: insufficient_inventory` on both. When something is put in a basket: "There is not enough stock for this. Choose a lower number, or take the item out of your basket." When the order is made: "There is not enough stock left for an item in this order, so the order could not be made. If you have already paid, don't pay again: contact us and we will put it right." When a payment starts, or items share stock: "Not enough stock for your basket: …", with the products' names (until now "Not enough in stock …"). All three are 400. **Matlao knows sold-out goods by the words "not enough stock"**, so they stay until Matlao reads the code; a test holds them.

## 5b. Matlao's own paid plans

A separate, server-to-server address with its own secret, not the Store API: [MATLAO-PLAN-PAYMENTS.md](MATLAO-PLAN-PAYMENTS.md) (CM-032). Nothing in sections 1 to 5a changes.

## 6. Change rules

- Additive changes (new metadata, new options) are safe; tell the Matlao team.
- Renaming or removing anything in sections 2–3, changing id formats, the region currency, the channel or the key: **breaking**. Agree it with the Matlao team first and give a switch-over date.
- When moving Medusa to a new server, products and orders don't carry over unless you migrate the database. New ids break Matlao bags and saved items; on staging that is acceptable, in production it isn't.
