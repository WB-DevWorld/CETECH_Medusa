# API reference

Every address this repository adds to Medusa, in one place. Medusa's own Store and Admin addresses are at [docs.medusajs.com](https://docs.medusajs.com). Taken from the code at `573801e`, 24 Dec 2026. The automatic check fails if a route in `src/api/` is missing here.

**The promises** shops and the Bridge rely on are in their contracts, which win over this page: [storefront guide](../handover/STOREFRONT-GUIDE.md), [Matlao's contract](../handover/MATLAO-STOREFRONT-CONTRACT.md), [the Bridge](../handover/MEDUSA-FOR-THE-BRIDGE.md).

## Who may call what

| Addresses | Proof needed | Checked by |
|---|---|---|
| `/store/...` | `x-publishable-api-key: pk_...`, one key for each shop | Medusa |
| `/store/customers/me`, a customer's own orders | The above and a customer token | Medusa |
| `/admin/...` | A staff session or token, or a secret key | Medusa, then `staffGuard` (CM-067) and `bridgeGuard` |
| `/admin/...` with the Bridge's key | Only the addresses in [bridge-access.ts](../../src/lib/bridge-access.ts); 403 for others, 503 when it can't be checked | `bridgeGuard` |
| `POST /admin/uploads`, `/admin/uploads/presigned-urls` | A staff session, and only for lists (CSV). Any other file: 400, with words that send staff to the PIM (CM-046) | Medusa, then `noProductFiles` |
| `/matlao/...` | `Authorization: Bearer <shared secret>`; 503 while switched off | `matlaoGuard` |
| `/shops/<shop>/totals` | `Authorization: Bearer <that shop's own secret>`; 503 while switched off, 401 for any other secret or key | The route itself |
| `/hooks/...` | Paystack's signature | The Paystack module |
| `/health`, `/release` | None | |

Errors have the shape `{"type": "...", "message": "..."}`. `message` is plain English and may be shown to a shopper.

## Open addresses

| Method | Address | Answer |
|---|---|---|
| GET | `/health` | `OK` (Medusa's own) |
| GET | `/release` | `{"commit": "<40 characters>"}`, or `unknown` where the server was not built from the `staging` branch. Production answers `unknown` |

## For shops

| Method | Address | What it does | Refusals |
|---|---|---|---|
| GET | `/store/carts/:id/tax-split` | Net, VAT, NHIL and GETFund of a basket, adding up to the total. `?lines=true` adds each line | |
| POST | `/store/orders/lookup` | A guest's order by its number and phone, for a shop's server only: [SHOP-SIGN-IN.md](../handover/SHOP-SIGN-IN.md) | Issue 76 |
| POST | `/store/order-claims` | Body `{note}`. Puts a guest's order into the account they made later, for a shop's server only: [SHOP-SIGN-IN.md](../handover/SHOP-SIGN-IN.md#putting-a-guests-order-into-the-account-they-make-later-cm-058) | 401, 404 (one answer for everything about the order), 409 no customer yet, 503 off (CM-058) |
| GET | `/store/sold?ids=&days=` | Pieces sold in the key's own shop: paid orders, without cancelled, fully refunded or returned ones. `ids` names up to 100 products; without it, the best sellers. `days` is 7, 30, 90 or 365; without it, all time. Counted once an hour | 503 until `SOLD_COUNTS` is `true`; 400 for a key of several shops |
| GET | `/store/quantity-prices?ids=&region_id=` | The caller's own quantity steps, as the basket charges them, for up to 20 products of the key's shop ([details](../handover/STOREFRONT-GUIDE.md#trade-prices)). Send the customer's token for their group's prices; without one, the public steps | 400 for no or too many `ids`, an unknown region, or a key of several shops |
| GET | `/store/customers/me/groups` | `{groups: [{name}]}`: the names of the signed-in customer's own groups | 401 for a guest |
| POST | `/store/carts/:id/delivery-address` | Sets the whole delivery address of a basket, in any country (for a dollar basket, any but Ghana) ([details](../handover/SELLERS-AND-CURRENCIES.md#what-medusa-does-built-off)) | 404 while the store has no dollar region; the basket of an order is refused |
| GET | `/store/orders/:id/tax-split` | The tax split of an order | |
| GET | `/store/orders/:id/payment-mode` | `payment_mode`: `test` or `live`, and `null` when nobody knows (manual Mobile Money, or nothing paid). Nothing else of the payment | 404 for no such order |
| GET | `/store/momo/:order_id?email=` | The waiting screen: amount, account to pay, time left, status. The email must match the order | |
| POST | `/store/momo/:order_id/extend` | Body `{email}`. The one extra 15 minutes, offered with 5 minutes or fewer left | 409 |
| POST | `/store/momo/:order_id/cancel` | Body `{email}`. The shopper cancels an order that is not paid yet; its stock is free at once. The same answer when asked twice (CM-073) | 409 proof was sent, paid, or already ended; `message` says what to do |
| POST | `/store/momo/:order_id/proof` | Body `{email, transaction_id, screenshot}`; a data URL or base64, PNG, JPEG or WebP, at most 3 MB | 400 wrong field; 409 time over, already sent, or another order was confirmed with the ID |
| POST | `/auth/customer/shop` | Body `{note}`. Trades a shop's signed note for a customer token. Exists only when `SHOP_SIGN_IN_KEYS` is set ([details](../handover/SHOP-SIGN-IN.md)) | 400 or 401 |

### Medusa addresses that behave differently here

| Address | Difference | Why |
|---|---|---|
| `POST /store/carts`, `.../line-items`, `.../line-items/:id` | A product that is not in the shop's channel is refused with 400 "Not sold in this shop: ..." when a basket is made or a line added or raised. Removing always works, and so does lowering, except below the smallest amount. **Refusals have a fixed `code`** beside the words, so a shop can write its own: `not_in_this_shop`, `below_minimum`, `wrong_step`, `insufficient_inventory` | CM-026, [sales-channel-guard.ts](../../src/workflows/hooks/sales-channel-guard.ts) |
| `POST /store/carts/:id/shipping-methods`, `POST /store/payment-collections/:id/payment-sessions` | Same-day and next-day delivery are refused with 400 "Same-day and next-day delivery are only for Greater Accra. ..." when the address has a region (`province`) and it is another one. Without a region they are accepted. The list of choices is not changed | CM-044, [delivery-area.ts](../../src/workflows/hooks/delivery-area.ts) |
| `POST /store/payment-collections/:id/payment-sessions` | For Paystack, the shop is read from the basket's channel. What the request says about it is overwritten | CM-035 |
| `POST /store/payment-collections/:id/payment-sessions` | The whole basket is looked at once more. A product that was stopped, taken back to a draft or deleted, an amount that isn't sold any more, or too little stock is refused with 400 and the same codes as above, before the shopper pays | [middlewares.ts](../../src/api/middlewares.ts) |
| Order lines | `metadata.cetech_sold_as` holds the condition, faults and warranty that the product had when the order was made, as `[{code, name, value, unit}]`. Missing when the product has none | [sold-as.ts](../../src/workflows/hooks/sold-as.ts) |
| `GET /store/products`, `/store/products/:id`, `/store/product-variants`, `/store/product-variants/:id` | The price also follows a price list for the shop of the publishable key, as the basket does. Not for a key of several shops | Issue 64, [middlewares.ts](../../src/api/middlewares.ts) |
| `POST /store/payment-collections/:id/payment-sessions` | Every basket's prices are looked up again first. If the total changes, 400 once with `code: total_changed` ("The price of an item in this basket has changed" or "An offer in this basket has changed or ended"): read the basket, show the new total, then start the payment again. A product without a price: 400 `no_price` until it is taken out. A basket to be delivered without a delivery choice, for example because staff switched that choice off: 400 `no_delivery` until the customer chooses again. A basket whose prices still hold, and has no promotion, is only read. Prices set by hand on a line stay | CM-052 and issue 78, [middlewares.ts](../../src/api/middlewares.ts) |
| `POST /store/carts/:id/complete` | A promotion that ended or ran out after the payment started no longer stops the order. The use is counted, also above the limit | Issue 78, [paid-promotions.ts](../../src/lib/paid-promotions.ts) |
| Every `/store` address that takes a basket, order or payment id | An id of another shop is 404 `not_found`, the same as an id nobody has. The shop is the key's sales channel | [shop-scope.ts](../../src/lib/shop-scope.ts) |
| `GET /store/orders` | A customer's list holds the orders of the calling shop only | As above |
| `/store/customers/me` | `orders` is never returned; use the list | As above |
| `POST /store/carts`, `/store/carts/:id` | An address may be named by `id` only when it is this basket's own; otherwise 404 | As above |
| `POST /store/payment-collections/:id/payment-sessions` | When a variant's `cetech_sellers` changed while the basket was open, the payment is refused with 400: once if only the seller changed, always if nobody sells the item here any more. Without that field nothing changes | CM-037, [cart-sellers.ts](../../src/lib/cart-sellers.ts) |
| `GET /store/products`, `GET /store/product-variants` | Of `cetech_sellers`, `cetech_media_by_channel` and `cetech_words_by_channel`, a shop reads only its own channel's part | CM-057, [shop-view.ts](../../src/lib/shop-view.ts) |
| `POST /store/orders/:id/transfer/request` | Always 400 | CVE-2026-154363, CM-036 |
| `POST /store/returns` | Always 400 | Staff open a return in Admin, after the customer has written to the shop. CM-049 |
| `POST /store/payment-collections/:id/payment-sessions/:session_id` | Always 400: start the payment again instead | [middlewares.ts](../../src/api/middlewares.ts) |
| `POST /auth/user/emailpass`, and `/reset-password`, `/register` and `/update` below it | Too many wrong passwords or requests for a new one: 429 with `Retry-After` in seconds and a `message` to show. [The numbers](../../SECURITY.md#limits-on-staff-sign-in) | CM-049, [sign-in-limit.ts](../../src/lib/sign-in-limit.ts) |
| Every `GET /store/...` with `limit` | At most 500. A larger one, or one below 0: 400, `type: "invalid_data"`. Read the next page with `offset` | CM-049, [store-list-limit.ts](../../src/lib/store-list-limit.ts) |
| `GET /store/shipping-options` | Next-day and same-day choices carry `metadata.cetech_delivery` (hours, closed days, `day_if_paid_now`; the last two only once the company has a holiday list), also when `fields` doesn't ask for metadata. Same-day is left out while it can't arrive today, if the same company's next-day is offered | CM-048, CM-060, [delivery-promise.ts](../../src/lib/delivery-promise.ts) |
| `POST /auth/customer/emailpass/register` | Refused: customers have no passwords here | CM-036 |
| `POST /auth/user/emailpass/register` | Only for an address with an open invitation, and with a password of 12 characters or more that is not easy to guess; else 400. Any other kind of person: 400 | CM-067 |
| `/admin/...` with a staff sign-in | 403 when `STAFF_SECOND_STEP=required` and this sign-in had no code. The profile stays open | CM-067 |
| `POST /admin/orders/:id/cancel`, `…/fulfillments` (make, cancel, ship, deliver), `POST /admin/payments/:id/refund` | One at a time for each order; a request that waits 10 seconds gets 400. A cancellation whose refund is not confirmed is refused with 400. The same parcel asked for again gives 200 and the order | CM-068 |
| Customer accounts | Only for a person who came in through a shop's signed note | [shop-customers-only.ts](../../src/workflows/hooks/shop-customers-only.ts) |

## For staff (used by the Admin pages)

| Method | Address | What it does | Refusals |
|---|---|---|---|
| GET | `/admin/momo?status=` | Newest 200 Mobile Money payments. `same_id` names other orders with the same transaction ID | |
| POST | `/admin/momo/:id/confirm` | The money arrived: captures the payment | 409 unless `submitted`, or another order was confirmed with the ID |
| POST | `/admin/momo/:id/reject` | Body `{reason}`, shown to the shopper. Cancels the order and frees the stock | 400 no reason; 409 already decided |
| GET | `/admin/momo/:id/proof` | The screenshot, never cached | 404 |
| GET | `/admin/delivery-holidays` | Each selling company's public holidays (CM-048), for the page Settings, Delivery holidays | |
| POST | `/admin/delivery-holidays` | Body `{company, date, name, deliveries, was?}`. Adds a holiday, or changes the one on the day `was`. `deliveries` is `true`, `false` or `null` (not chosen, counts as no) | 400 bad or taken date; 404 unknown company |
| DELETE | `/admin/delivery-holidays?company=&date=` | Removes a holiday | 400; 404 unknown company |
| GET | `/admin/orders/:id/next-step` | Where one order stands, the one thing to do next, and who does it (CM-059) | 404 |
| GET | `/admin/to-do` | What waits for a person: payments to check, products to publish, and what is with ERPNext now (CM-059) | |
| GET | `/admin/orders/:id/tax-split` | The tax box on the order page | |
| GET | `/admin/bridge-access` | The Bridge's user, its live keys (never a value) and what it may call | People only |
| POST | `/admin/bridge-access/keys` | Makes a key. **Its value is shown once** | People only |
| POST | `/admin/bridge-access/keys/:id/revoke` | Ends a key at once | 404 for any other key |
| GET | `/admin/staff-changes?offset=&object_id=` | Who changed what in Admin, newest first, 50 at a time (CM-049). Nothing can change or delete a record | 403 for the Bridge's key |

## For the Commerce Bridge

| Method | Address | What it does |
|---|---|---|
| GET | `/admin/bridge/tax-lines?company=` | The tax lines Medusa holds for each company |
| POST | `/admin/bridge/tax-lines` | Sets one company's lines from ERPNext ([fields and answers](../handover/GHANA-TAX.md)) |
| GET, POST | `/admin/bridge/exchange-rate` | The day's dollar rate, kept on the dollar region. 404 while the store has no dollar region ([fields and answers](../handover/SELLERS-AND-CURRENCIES.md#what-medusa-does-built-off)) |
| GET | `/admin/bridge/shop-results?external_id=` | For each product and each shop: hidden draft, for sale, sold out or can't be bought, why, and who does what next. Up to 50 products; `product_id` works too. It changes nothing ([answers](../handover/MEDUSA-FOR-THE-BRIDGE.md#what-shoppers-can-do-with-a-product)) |
| GET | `/admin/bridge/delivery-settings` | The delivery days and hours Medusa holds from ERPNext for each company, `null` where nothing was sent (CM-064) |
| POST | `/admin/bridge/delivery-settings` | Keeps one company's document from ERPNext ([its form](https://github.com/WB-DevWorld/cetech_commerce_bridge/blob/main/docs/COMPANY_SETTINGS_FOR_SHOPS.md)). 200 `{company, kept, as_of}`; `kept` is `false` when a newer one is held. 400 with `type` `invalid_form`, `unknown_version`, `unknown_company` or `as_of_in_future`: the last good one stays in force |
| DELETE | `/admin/bridge/delivery-settings?company=` | People only, not the Bridge's key. Forgets the document: the shop's own holiday list and the usual hours count again |

## For Matlao's plan payments

Off until `MATLAO_PLANS_SECRET` is set. [Fields, states and answers](../handover/MATLAO-PLAN-PAYMENTS.md).

| Method | Address | What it does |
|---|---|---|
| POST | `/matlao/plan-payments` | Starts the payment of one invoice, or gives back the one that exists |
| GET | `/matlao/plan-payments/:invoice_id` | What Medusa holds. Changes nothing |
| POST | `/matlao/plan-payments/:invoice_id/check` | Asks Paystack now, and makes the order if it is paid |

## For a shop's own dashboard server

Off until `SHOP_TOTALS_SECRETS` holds a secret for the shop (CM-054). From a server only: the secret must never reach a browser.

| Method | Address | What it does |
|---|---|---|
| GET | `/shops/:shop/totals?from=&to=` | What the shop took, day by day. `:shop` is `cetech-shop` or `matlao-shop`. Days are in UTC, which is Ghana's time, both included, at most 92. `from` alone is one day; without either, today |

```json
{"shop": "cetech-shop", "timezone": "UTC", "from": "2026-12-24", "to": "2026-12-24", "days": [{"day": "2026-12-24", "lines": [
  {"payment": "paystack", "mode": "live", "orders": {"placed": 3, "paid": 3, "cancelled": 1}, "money": [{"currency": "GHS", "paid": 450.5, "refunded": 120}]},
  {"payment": "momo", "mode": "not_marked", "orders": {"placed": 1, "paid": 0, "cancelled": 0}, "money": []}
]}]}
```

- **Each thing counts on its own day:** an order on the day it was placed, on the day all of its payment was in, and on the day it was cancelled; money on the day it was taken or given back. So "paid" on a day may be about an order placed earlier.
- **Lines are never to be added up without looking.** `mode` is `live` or `test` for Paystack. Mobile Money by hand (`momo`) can't say which: `not_marked`. `other` is any other way of paying. Amounts are in whole units (cedis, dollars), apart by currency.
- **A past day can still change in one case:** an order that staff made as a draft counts as placed on the day the draft was made, once it becomes an order. So read the last days again, not only yesterday.
- An order cancelled after paying stays in `placed` and `paid`, and its money is in `refunded`. A part payment is in the money, and not yet in `paid`.
- A Mobile Money refund counts when Medusa records it. A person sends the money, maybe later.
- Matlao's plan payments are not shop orders and are left out. No customer details and no order numbers.

## Messages coming in

| Address | From | Notes |
|---|---|---|
| `POST /hooks/payment/matlao-paystack_paystack` | Paystack | The signature is checked first: without a right one the answer is 401 and nothing is queued. Any other provider gets 404. Amount and currency are compared before an order counts as paid |

## Messages going out

| To | Setting | When | Safety |
|---|---|---|---|
| Commerce Bridge | `BRIDGE_WEBHOOK_URL` | An order is placed, cancelled, completed or archived; a fulfilment is made or cancelled; a payment is captured or refunded | HMAC-SHA256 over time and body, base64; 5-minute limit; 3 tries; no customer details |
| CETECH's own shop | `CETECH_ORDER_WEBHOOK_URL` | An order is placed in its channel ([issue 67](https://github.com/WB-DevWorld/CETECH_Medusa/issues/67)) | As the Bridge's, with a secret of its own; no customer details |
| CETECH's own shop | `CETECH_ORDER_WEBHOOK_TOPICS` | One of its orders is paid, ready to collect, sent, cancelled or refunded: [below](#messages-to-cetechs-own-shop) | The same, to the same address. Sent again for about a day until it is taken |
| Matlao, plans | `MATLAO_PLANS_WEBHOOK_URL` | A plan is paid, refunded or cancelled | The same signing; names only the invoice |
| Matlao, tracking | `MATLAO_TRACKING_URL` | A buyer Matlao sent here orders, or is refunded | Bearer token |
| Alert channel | `ALERT_WEBHOOK_URL` | Server errors, payments without an order, MoMo to check, a lost server | No customer details; the same error at most every 15 minutes |

A lost message never loses an order: the receiver always reads the fact back from Medusa.

### Messages to CETECH's own shop

Signed and shaped like `order.placed`, which did not change: `{id, topic, occurred_at, order}`, with the order's id, number and states. No customer details and no amounts. Each has to be named in `CETECH_ORDER_WEBHOOK_TOPICS` (CM-053).

| `topic` | When | Also in the message |
|---|---|---|
| `order.paid` | All of a payment is in: Paystack's together with the order, Mobile Money when staff confirm it. Not for a part of it | `payment_id` |
| `order.ready_to_collect` | Staff have set the goods aside: the Commerce Bridge made a fulfilment with `metadata.cetech_ready_to_collect`. Once for each such fulfilment, so an order may have two. Not for one made in Medusa Admin, and not when it was cancelled or handed over before the message could go. A cancelled fulfilment sends nothing; the one made after it is told again | `fulfillment_id`. The last day, if there is one, is in the order: `metadata.cetech_collect_by` of that fulfilment. `no_notification: true` as below |
| `order.sent` | A parcel is marked as sent, once for each parcel | `fulfillment_id`; `tracking`, a list of `{number, url}` where either may be null, empty without tracking; `no_notification: true` when staff chose not to tell the customer |
| `order.canceled` | The order is cancelled, also when a Mobile Money order is rejected or runs out. `order.payment_status` says what happened to the money: `canceled` (nothing was taken) or `refunded`. No `order.refunded` follows | |
| `order.refunded` | A refund on the payment, in part or whole | `payment_id`, `refund_id` |

- **Drop repeats by `id`.** These ids follow from what happened, so a second try, or an event that Medusa repeats, has the same one.
- **They may arrive in any order**, `order.paid` before `order.placed` too.
- Any 2xx is taken. A message that is not taken, whatever the answer, goes out again after 15 seconds, 30 seconds, 2, 10 and 30 minutes, then every hour for about a day; after that there is only a line in the log. Other messages go on meanwhile, so **they can arrive out of order**: go by `occurred_at`, or read the order.
