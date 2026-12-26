# API reference

Every address this repository adds to Medusa, in one place. Medusa's own Store and Admin addresses are at [docs.medusajs.com](https://docs.medusajs.com). Taken from the code at `573801e`, 24 Dec 2026. The automatic check fails if a route in `src/api/` is missing here.

**The promises** shops and the Bridge rely on are in their contracts, which win over this page: [storefront guide](../handover/STOREFRONT-GUIDE.md), [Matlao's contract](../handover/MATLAO-STOREFRONT-CONTRACT.md), [the Bridge](../handover/MEDUSA-FOR-THE-BRIDGE.md).

## Who may call what

| Addresses | Proof needed | Checked by |
|---|---|---|
| `/store/...` | `x-publishable-api-key: pk_...`, one key for each shop | Medusa |
| `/store/customers/me`, a customer's own orders | The above and a customer token | Medusa |
| `/admin/...` | A staff session or token, or a secret key | Medusa, then `bridgeGuard` |
| `/admin/...` with the Bridge's key | Only the addresses in [bridge-access.ts](../../src/lib/bridge-access.ts); 403 for others, 503 when it can't be checked | `bridgeGuard` |
| `/matlao/...` | `Authorization: Bearer <shared secret>`; 503 while switched off | `matlaoGuard` |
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
| POST | `/store/carts/:id/delivery-address` | Sets the whole delivery address of a basket, in any country (for a dollar basket, any but Ghana) ([details](../handover/SELLERS-AND-CURRENCIES.md#what-medusa-does-built-off)) | 404 while the store has no dollar region; the basket of an order is refused |
| GET | `/store/orders/:id/tax-split` | The same for an order | |
| GET | `/store/momo/:order_id?email=` | The waiting screen: amount, account to pay, time left, status. The email must match the order | |
| POST | `/store/momo/:order_id/extend` | Body `{email}`. The one extra 15 minutes, offered with 5 minutes or fewer left | 409 |
| POST | `/store/momo/:order_id/proof` | Body `{email, transaction_id, screenshot}`; a data URL or base64, PNG, JPEG or WebP, at most 3 MB | 400 wrong field; 409 time over, already sent, or ID used before |
| POST | `/auth/customer/shop` | Body `{note}`. Trades a shop's signed note for a customer token. Exists only when `SHOP_SIGN_IN_KEYS` is set ([details](../handover/SHOP-SIGN-IN.md)) | 400 or 401 |

### Medusa addresses that behave differently here

| Address | Difference | Why |
|---|---|---|
| `POST /store/carts`, `.../line-items`, `.../line-items/:id` | A product that is not in the shop's channel is refused with 400 "Not sold in this shop: ..." when a basket is made or a line added or raised. Lowering and removing always work | CM-026, [sales-channel-guard.ts](../../src/workflows/hooks/sales-channel-guard.ts) |
| `POST /store/payment-collections/:id/payment-sessions` | For Paystack, the shop is read from the basket's channel. What the request says about it is overwritten | CM-035 |
| `POST /store/payment-collections/:id/payment-sessions` | A basket with a promotion is worked out again first. If its total changes, 400 "An offer in this basket has changed or ended": read the basket, show the new total, then start the payment again | Issue 78, [middlewares.ts](../../src/api/middlewares.ts) |
| `POST /store/carts/:id/complete` | A promotion that ended or ran out after the payment started no longer stops the order. The use is counted, also above the limit | Issue 78, [paid-promotions.ts](../../src/lib/paid-promotions.ts) |
| `POST /store/payment-collections/:id/payment-sessions` | When a variant's `cetech_sellers` changed while the basket was open, the payment is refused with 400: once if only the seller changed, always if nobody sells the item here any more. Without that field nothing changes | CM-037, [cart-sellers.ts](../../src/lib/cart-sellers.ts) |
| `GET /store/products`, `/store/product-variants`, and one of either | Of `cetech_sellers`, `cetech_media_by_channel` and `cetech_words_by_channel`, a shop reads only its own channel's part | CM-057, [shop-view.ts](../../src/lib/shop-view.ts) |
| `POST /store/orders/:id/transfer/request` | Always 400 | CVE-2026-154363, CM-036 |
| `POST /auth/customer/emailpass/register` | Refused: customers have no passwords here | CM-036 |
| Customer accounts | Only for a person who came in through a shop's signed note | [shop-customers-only.ts](../../src/workflows/hooks/shop-customers-only.ts) |

## For staff (used by the Admin pages)

| Method | Address | What it does | Refusals |
|---|---|---|---|
| GET | `/admin/momo?status=` | Newest 200 Mobile Money payments | |
| POST | `/admin/momo/:id/confirm` | The money arrived: captures the payment | 409 unless `submitted` |
| POST | `/admin/momo/:id/reject` | Body `{reason}`, shown to the shopper. Cancels the order and frees the stock | 400 no reason; 409 already decided |
| GET | `/admin/momo/:id/proof` | The screenshot, never cached | 404 |
| GET | `/admin/orders/:id/tax-split` | The tax box on the order page | |
| GET | `/admin/bridge-access` | The Bridge's user, its live keys (never a value) and what it may call | People only |
| POST | `/admin/bridge-access/keys` | Makes a key. **Its value is shown once** | People only |
| POST | `/admin/bridge-access/keys/:id/revoke` | Ends a key at once | 404 for any other key |

## For the Commerce Bridge

| Method | Address | What it does |
|---|---|---|
| GET | `/admin/bridge/tax-lines?company=` | The tax lines Medusa holds for each company |
| POST | `/admin/bridge/tax-lines` | Sets one company's lines from ERPNext ([fields and answers](../handover/GHANA-TAX.md)) |
| GET, POST | `/admin/bridge/exchange-rate` | The day's dollar rate, kept on the dollar region. 404 while the store has no dollar region ([fields and answers](../handover/SELLERS-AND-CURRENCIES.md#what-medusa-does-built-off)) |

## For Matlao's plan payments

Off until `MATLAO_PLANS_SECRET` is set. [Fields, states and answers](../handover/MATLAO-PLAN-PAYMENTS.md).

| Method | Address | What it does |
|---|---|---|
| POST | `/matlao/plan-payments` | Starts the payment of one invoice, or gives back the one that exists |
| GET | `/matlao/plan-payments/:invoice_id` | What Medusa holds. Changes nothing |
| POST | `/matlao/plan-payments/:invoice_id/check` | Asks Paystack now, and makes the order if it is paid |

## Messages coming in

| Address | From | Notes |
|---|---|---|
| `POST /hooks/payment/matlao-paystack_paystack` | Paystack | The signature is checked. Amount and currency are compared before an order counts as paid |

## Messages going out

| To | Setting | When | Safety |
|---|---|---|---|
| Commerce Bridge | `BRIDGE_WEBHOOK_URL` | An order is placed, cancelled, completed or archived; a fulfilment is made or cancelled; a payment is captured or refunded | HMAC-SHA256 over time and body, base64; 5-minute limit; 3 tries; no customer details |
| Matlao, plans | `MATLAO_PLANS_WEBHOOK_URL` | A plan is paid, refunded or cancelled | The same signing; names only the invoice |
| Matlao, tracking | `MATLAO_TRACKING_URL` | A buyer Matlao sent here orders, or is refunded | Bearer token |
| Alert channel | `ALERT_WEBHOOK_URL` | Server errors, payments without an order, MoMo to check, a lost server | No customer details; the same error at most every 15 minutes |

A lost message never loses an order: the receiver always reads the fact back from Medusa.
