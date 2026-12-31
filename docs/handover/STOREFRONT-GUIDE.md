# Building a shop on CETECH Medusa

For any team whose shop sells through this Medusa. It is the general promise; the Matlao shop also has its own [contract](MATLAO-STOREFRONT-CONTRACT.md), which wins for Matlao where the two differ.

Tried on 24 Dec 2026 against `main` at `6a3b246` on a local server and a pretend Paystack, with the "Matlao shop" and "CETECH Next.js shop" keys. `scripts/check-storefront.mjs` repeats most of it on any server (section 8). What was not tried is marked. No real Paystack payment was part of it.

## 1. Connecting

- Call Medusa **from your server**, never from the browser. The owner puts the address and your shop's publishable key on that server.
- Send the key as `x-publishable-api-key` on every `/store` call. It decides the sales channel, so it decides which products you see. One shop, one key. Take the shop from the address the visitor used, never from what the browser sends.
- Without a key, or with a wrong one, the answer is 400 `not_allowed`.
- Give each call 15 seconds. In production one lost server can pause saving for 6 to 30 seconds (rehearsed, PRODUCTION-CLUSTER.md).

## 2. Market and catalogue

| Call | Rely on |
|---|---|
| `GET /store/regions?fields=id,currency_code,*countries` | One region today: Ghana, `ghs`. A country that is in no region can't be sold to |
| `GET /store/products?region_id=…&limit=…&offset=…&fields=…` | `products` and the full `count`. **Without `region_id` there are no prices.** In every list, `limit` is at most 500 (CM-049); a larger one is refused with 400 |
| the same with `&handle=…` | One product, or an empty list for an unknown handle (not 404) |
| `GET /store/product-categories`, `GET /store/collections` | They answer. The Bridge does not send categories yet, so expect them empty |

The fields we test with are `PRODUCT_FIELDS` in `scripts/check-storefront.mjs`.

- Prices are in cedis, not pesewas, and include tax. Show `variants[].calculated_price.calculated_amount`.
- **Quantity prices:** `variants[].prices` lists the steps (`amount`, `min_quantity`, `max_quantity`). Medusa charges the right step by itself: at a step from 10 pieces, 9 cost the single price, 10 the lower one, and going back to 5 the single price again. The Bridge sends one price per variant today.
- A variant can be bought when `manage_inventory` is false, `allow_backorder` is true, or `inventory_quantity` is above 0.
- `metadata.company` is the seller, `metadata.owner_name` the business that owns the goods.
- Ids stay the same; titles and handles can change. Keep ids in baskets and saved lists.
- Read every page until you have `count` products. Don't stop at a fixed number.

### Trade prices

For a customer in a group (CM-052, built, not on any server yet). Both calls come from **your server**, with your key and the customer's token (`Authorization: Bearer …`, from [SHOP-SIGN-IN.md](SHOP-SIGN-IN.md)):

- `GET /store/customers/me/groups` gives `{"groups": [{"name": "Installers"}]}`, empty for a customer without a group, and 401 without a valid token.
- `GET /store/quantity-prices?region_id=…&ids=prod_1,prod_2` (at most 20) gives `{"currency_code": "ghs", "products": [{"id", "variants": [{"id", "prices": [{"min_quantity": 1, "max_quantity": 9, "amount": 90}]}]}]}`. The last step has `max_quantity: null`. A product your shop doesn't sell is left out.

The steps are what the basket charges for one line of that many pieces, sales included; the lower price wins as Medusa decides it. **Without a token, or with one that is no longer valid, you get the public steps**, so ask for the groups before you write "your price". `variants[].prices` stays the public list and knows no sale. Never keep these answers for another visitor.

## 3. Basket

| Call | Rely on |
|---|---|
| `POST /store/carts` `{region_id, email?, metadata?, items?, shipping_address?}` | The channel comes from your key. A product that is not in your shop is refused here too, by name (CM-026), so an old saved bag can fail as a whole: offer to remove the item and try again |
| `POST /store/carts/:id/line-items` `{variant_id, quantity, metadata?}` | Line `metadata` is kept on the order |
| `POST /store/carts/:id/line-items/:line` `{quantity}` | Prices follow the new quantity |
| `DELETE /store/carts/:id/line-items/:line` | Always works |

Keep the cart id in a cookie the page's scripts can't read. Whoever has it can read the basket, with the customer's address.

## 4. Delivery, tax and total

1. Set `email` and `shipping_address` (`first_name`, `last_name`, `address_1`, `city`, `phone`, `country_code`).
2. `GET /store/shipping-options?cart_id=…`. Show `name`, `amount` and `type.description`, which carries the timing. `type.code` starts with the seller's short word, for example `cb-pickup`.
   Next-day and same-day choices also carry `metadata.cetech_delivery.closed`: the public holidays without delivery from today to 30 days ahead, as `[{"date": "2027-01-01", "name": "New Year's Day"}]`, Ghana dates, empty when there are none (CM-048). Count such a day like a Sunday when you show a delivery day. Sundays are not in the list. If the field is missing, count Sundays only.
   For the same rules as values, `metadata` also has `free_from`, and once [delivery-facts.ts](../../src/scripts/delivery-facts.ts) has run on that server `metadata.cetech_delivery` also has the area and what is promised. It also has `short_name` and `description_fr` for the page, and `seller`, the company's code (CM-063). `description_fr` is missing when the English text was changed by hand: then show the English one. Public holidays are a separate list there, `closed` (CM-048). An empty basket without an address already gets the list. Next-day and same-day always say their rules (CM-060): `order_by` (same-day: paid before it; next-day: that whole minute still counts) and, on same-day, `free_before` ("HH:MM", the hour when the delivery is free for this basket), `counted_from` (`"payment"`), `closed_weekdays` (`["sunday"]`) and `timezone`. Two more came with CM-064: `included` (whether the minute named still counts: `false` on same-day, `true` on next-day) and `open`, single days **with** delivery in the form of `closed`, `[]` when there are none. Read `open` before `closed` and `closed_weekdays`: it wins over both. All these values can change without a release, and differ between shops, once ERPNext sends them. **`day_if_paid_now` is the day it arrives when paid at this moment,** as `"2027-01-02"`: show it, and don't work it out yourself. It is missing, like `closed`, while the company has no holiday list yet: then name no day. Same-day is not in the list while it can't arrive today, so **a choice can disappear while a page is open.** Read the list again before the payment starts, show the new day if it moved, and let the customer choose again if their choice is gone. Never close the checkout: a basket that already holds same-day can still be paid, and then goes on the next delivery day. With manual MoMo the day counts from staff's confirmation, so say that it can move.
3. `POST /store/carts/:id/shipping-methods` `{option_id}`. Choosing again replaces the first choice.
4. **After every change of the basket, read the choices and the cart again.** Delivery is free from GHS 10,000 of goods for some choices.
5. `GET /store/carts/:id/tax-split` gives `net`, `taxes[]` and `total`, which add up to the pesewa. Show whatever lines come; the list can be empty.

**Send the region as `shipping_address.province`,** for example `Greater Accra`. With another region, Medusa refuses same-day and next-day delivery (400 "Same-day and next-day delivery are only for Greater Accra...", a sentence you can show), when they are chosen and again when the payment starts (CM-044). Without a region Medusa can't tell and lets them through, so a shop that sends none must check the area itself. The list in step 2 still names them for every address: hide what doesn't fit.
**Delivery paid to the rider** (CM-040, CETECH's own shop; off until your page can show it). A choice whose `type.code` ends in `-delivery-rider` has `amount` 0, but it is **not free**: the customer pays the rider. Rely on this:

- Never show "Free" or "GHS 0" for it, at the choice, in the summary or on the order. Show "Paid to the rider". A pickup, or a fee that is 0 from GHS 10,000, is free.
- It is listed only when `shipping_address.province` is exactly `Greater Accra`. So let the customer pick the region from a list; a typed "Accra" will not match.
- When the address leaves Greater Accra, Medusa takes the choice off the basket. Ask for a delivery choice again before payment. Choosing it for another region is refused with 400.
- The basket and the order keep only the name, in `shipping_methods[].name`, not the code. The name always contains `paid to the rider`; the shop and the Bridge rely on those words, so they don't change without asking both.

Never write a delivery price or a tax rate into the shop.

## 5. Payment and order

1. `GET /store/payment-providers?region_id=…` says what can be paid with now. Offer only what is in it and what your shop has built. Never offer `pp_system_default` to customers: it is the pretend payment on test servers.
2. `POST /store/payment-collections` `{cart_id}`, then `POST /store/payment-collections/:id/payment-sessions` `{provider_id, data: {email}}`. Changing the basket removes the payment session, so do both again for the new amount.
   **Once a customer has been sent to a payment page, leave that basket alone.** The page may still be open, and money paid there for the old amount belongs to no order. Let the customer go on with a copy, and still ask about the first basket (step 6).
   **If this answers 400 with `code: total_changed`**, a price in the basket or an offer has changed since the item was added (for example, the customer left a trade group). Read the basket again, show the new total and let the customer decide. Once a payment has started, the customer gets the order at that price, even if the price or offer changes meanwhile (issue 78). Starting the payment again looks the prices up again. Compare `payment_collection.amount` in the answer with the total the customer saw: after a double click or a lost answer, the "once" may have gone to the other request.
   **`code: no_delivery`** (400) means that the basket has no delivery choice, or that staff have switched the chosen one off. Show the choices again.
3. **Paystack** (`pp_matlao-paystack_paystack`): send the customer to the session's `data.paystackTxAuthorizationUrl`. The address they return to is a server setting for each shop. In a shop whose address is not set, Medusa refuses Paystack (CM-035, [PAYMENTS-AND-PAYSTACK.md](PAYMENTS-AND-PAYSTACK.md)).
4. When they return, `POST /store/carts/:id/complete`. **Coming back proves nothing; this answer does:**

| Answer | Meaning | Tell the customer |
|---|---|---|
| 200, `type: "order"` | The order exists | The order number, `order.display_id` |
| 400, `not_allowed`, "Session: … was not authorized with the provider." | **Not paid (yet).** The usual answer for a payment that was left, failed or is still on its way | "Payment not confirmed yet", with a way to try again |
| 200, `type: "cart"`, with `error` | Not paid, or the payment needs another step. Medusa's code allows it; we have not seen it with Paystack | The same |
| 400, `invalid_data` | Something is missing, for example the delivery choice or a payment | What to do next, in your words |
| No answer, or 5xx | **Unknown.** The payment may have gone through | "We are checking your payment." Never "nothing was charged" |

5. Calling `complete` again is safe. **Ask again also after a declined payment** (CM-061): the customer can still pay on the same Paystack page, and then this answer gives the order. Two at the same moment, and a third later, all gave the same order.
6. Also call it from your server for baskets whose payment was started and never finished: some customers pay and close the page. Medusa's team is alerted to a payment without an order, but only your shop can finish it quickly.
7. **MoMo by hand** (`pp_momo_momo`) gives an order **before** any money arrives. See [MANUAL-MOMO.md](MANUAL-MOMO.md), and keep the order as "waiting for payment" until it is `confirmed`. A basket outside its limits (10 pieces of one product, one unpaid order for each person) is refused with 400 `not_allowed` and a `message` to show; offer Paystack then.

`GET /store/orders/:id` answers anyone with your key and the id. **You** must check that the visitor may see the order, for example by the basket cookie. Don't put a bare order id in a link and trust it.

### 5.1 Giving up an order that is not paid

Give the customer a way out of every order that waits, and tell them where their items are.

- **Card or Paystack.** Until it is paid there is no order in Medusa and no stock is held, only the basket, with its items still in it. Call `complete` first: if it gives an order, the money came and there is nothing to give up. If it answers "not authorized", close it on your side and let the customer go on with a copy of the basket. Medusa can't close Paystack's page. **Money paid there later still makes the order**, so go on asking about the first basket (step 6), and tell the customer not to pay on the old page.
- **MoMo by hand.** The order exists and holds stock. `POST /store/momo/:order_id/cancel` (CM-073) ends it and frees the stock; see [MANUAL-MOMO.md](MANUAL-MOMO.md). Then make a new basket from its items.
- **Sold out meanwhile.** Medusa checks the stock again when items go into the new basket.

**Sold-out products stay in `GET /store/products`,** with `inventory_quantity` 0. Whether to hide them, or to show them last with a label, is your shop's choice.

**The customer's messages are yours.** Medusa sends no email. For "paid" and "cancelled", use the order's number and time, and link to that order.

## 6. Refusals

A refusal is `{type, message}`, sometimes with `code`. Decide by `type` and `code`, never by the words.

| When | Status, `type` | What to do |
|---|---|---|
| More than is in stock | 400 `not_allowed`, `code: insufficient_inventory` | Can be shown as it is (CM-073); better, say how many are left. The basket has not changed. From `complete` it means that an item sold out while the customer was paying: they may have paid, so never ask them to pay again |
| Not sold in this shop | 400 `not_allowed`, "Not sold in this shop: …" | Can be shown as it is. Offer to remove the item |
| No delivery choice, or one that is no longer offered | 400 `not_allowed`, `code: no_delivery` | Show the delivery choices again |
| A price or offer changed before paying | 400 `not_allowed`, `code: total_changed` | Read the basket again, show the new total, let the customer start the payment again |
| A product has no price any more | 400 `not_allowed`, `code: no_price`, when the payment starts | Can be shown as it is. Offer to remove the item |
| Basket is already an order | 400 `invalid_data` on a change | Start a new basket |
| Unknown basket, product or order | 404 `not_found` | Start a new basket, or a "not found" page |

## 7. Not there yet

| What | State |
|---|---|
| Other countries, dollars | One region today. Waits for prices, the seller and delivery abroad |
| Customer sign-in and order history | Built and switched off (CM-036): a shop signs its customers in through AccessLobby, see [SHOP-SIGN-IN.md](SHOP-SIGN-IN.md). Until your shop's key is set, customers order as guests |
| Returns and refunds from the shop | No flow. Staff refund in the admin (STAFF-GUIDE-ORDERS.md) |
| Sent and delivered status | Only once the Bridge sends ERPNext's deliveries |

## 8. Prove your shop's side works

```
MEDUSA_URL=https://<server> MEDUSA_PUBLISHABLE_KEY=<your key> SELLER=cb node scripts/check-storefront.mjs
```

It checks the key, market, first 100 products, one basket, delivery, tax and total. It makes one basket that nobody pays and no order, so it is safe on production. It does not check a payment. `SELLER` is the company that sells in your shop. Run it when your key arrives, and after each Medusa update.

**Speed.** One Medusa on a small test machine, with 1,700 products, was well inside our budgets for one customer and over them for ten working without a pause (docs/quality/README.md). So keep the catalogue for about a minute on your server instead of asking on every page view. Never keep a basket, a delivery price or a payment answer. Put the shop and the region in the key of everything you keep.

## 9. Changes

We may add fields and choices at any time, so ignore what you don't know. Renaming or removing anything here is agreed with every shop first. To ask for something, open an issue in this repository or write it in your status file.
