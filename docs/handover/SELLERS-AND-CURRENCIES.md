# Several sellers, cedis and dollars

**For the ERPNext, PIM and Commerce Bridge team, the Matlao team and the Complicated Storefront team.** Our answer to the ERPNext team's expected fields of 24 December 2026. Please answer in your own repository's status file, or in an issue or pull request here; we read both.

**State on 28 December 2026: Medusa's side runs on staging and production, switched off** ([pull request 105](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105)). It starts for a product when the Bridge sends `cetech_sellers` for it, and no product has been sent that way yet. Dollars also wait for a way to pay them. The fields may still change until they work on staging. Until then Matlao sells in cedis with Consolidated Businesses as the seller.

## Who sells where (the owner, 24 December)

| Shop | Cedis | US dollars |
|---|---|---|
| Matlao | Consolidated Businesses (`cb`); CETECH Ghana (`cetech`) can also sell directly | Intl Buyers Company (`intl`) |
| CETECH shop | CETECH Ghana (`cetech`), to customers in Ghana | Intl Buyers Company (`intl`) |

**The customer's country sets the currency, and the currency decides the seller.** In both shops, customers in Ghana see and pay cedis, and customers abroad see and pay dollars. One product can have several sellers, with one shared stock count.

**Intl Buyers Company's own products on Matlao (the owner, 25 December).** Most are priced in dollars, and some are dropshipped. Everyone can buy them:

| Customer | Sees and pays | Payment |
|---|---|---|
| In Ghana | Cedis, at the day's rate | Paystack |
| Abroad | Dollars | Flutterwave, once it has confirmed that in writing |

This replaces the earlier rule that a customer on Matlao chooses the currency. It is decided for Matlao only; the CETECH shop keeps cedis from CETECH Ghana in Ghana. **Open:** the points under "To settle for Intl Buyers Company's products" below, the tax on dollar sales (accountant), and whether a customer abroad may pay dollars for a delivery in Ghana (a lawyer and the owner; until then in cedis).

## The fields (ERPNext team, not final)

`variant.metadata.cetech_sellers`, sent by the Bridge. First key: sales channel id. Second key: currency.

```json
{"sc_...": {"ghs": {"company": "cb", "company_name": "Consolidated Businesses"}, "usd": {"company": "intl", "company_name": "Intl Buyers Company"}}}
```

**A SKU for each company (CM-057, agreed with the ERPNext team on 26 December):** a seller may also carry `sku`, that company's own code, such as `{"company": "cb", "company_name": "Consolidated Businesses", "sku": "CB-000123"}`. Letters, digits and `. _ / -`, at most 64. Medusa copies it to the line's `cetech_seller`. A code it can't read is left out and the item still sells. The variant's own `sku` stays the shared code by which the Bridge finds the Item.

`metadata.cetech_seller` on each basket and order line, written by Medusa. `metadata.cetech_rate` on the dollar region: `{from, to, rate, date, valid_until, source}`.

**What a shop reads (CM-057):** the product addresses give a shop's key only its own channel's part of `cetech_sellers`, `cetech_media_by_channel` and `cetech_words_by_channel`. The last holds the title, texts and search words that one shop alone has (agreed with the ERPNext team on 26 December, [issue 204](https://github.com/WB-DevWorld/CETECH-ERPNext/issues/204)): `{sales channel id: {language: {"title", "short_description", "long_description", "seo_title", "meta_description", "search_words"}}}`, only the boxes that differ. `cetech_delivery_wish` is trimmed the same way when it is an object by channel; one word for every shop is left as it is. An item sold only in other shops comes with an empty entry for the asking shop. The Bridge's key reads everything.

## Settled with the teams (24 December, 02:21 to 02:45)

Where this differs from "Our answer" below, this is the newer word. Tested means on a local Medusa with a pretend payment.

**For the ERPNext, PIM and Bridge team**

| Point | Answer |
|---|---|
| Two linked locations in one shop | **Medusa itself doesn't need one location for each basket.** Tested: a basket with one item stocked at the Consolidated Businesses store and one at the CETECH store became one order with one delivery choice, and each item was reserved at its own store. So dividing the order by seller on your side removes the problem of 21 December. What remains is for the shops: with two linked locations the customer is offered both stores' delivery choices, and Medusa marks all of them `insufficient_inventory: true`, because neither store holds the whole basket. The shop must pick whose choices to show. Until the shops handle that, keep one linked location |
| The rate's address | As you proposed: `POST` and `GET /admin/bridge/exchange-rate`, `{from, to, rate, date, valid_until, source}`, all text, answering `{exchange_rate, changed}`. `valid_until` is the last day, as `YYYY-MM-DD`. It takes `usd` to `ghs` only and answers 409 if Medusa already holds a later day's rate. Your key can't write `/admin/regions/...`, so please send it here instead |
| After `valid_until` | Agreed: no dollar payment that depends on the rate may start. Nothing uses the rate yet |
| `cetech_charge` on the payment | The shape suits us. Not built, and not needed while dollars are to be paid as dollars (owner, 25 December) |
| Empty `cetech_sellers` | Treated as missing |
| Same cedi price in both shops, one cedi seller for each item | Agreed. No second product |
| Cedi orders abroad on the CETECH shop | Already impossible on both shops: we have delivery choices in Ghana only, and an order needs one. When delivery abroad is added, we will add this rule for the CETECH shop only |
| Names and tax for `intl` | Noted. Dollar checkout stays closed until the accountant answers |

**For the Matlao team** (your list of 02:30)

| Point | Answer |
|---|---|
| Can delivery choices be read after the new address step? | **Yes, tested.** After `POST /store/carts/:id/delivery-address`, `GET /store/shipping-options?cart_id=...` answers for the new country. Today that is an empty list outside Ghana. The step takes off a delivery choice that doesn't serve the new country, so ask for the choice again |
| Delivery codes `intl-delivery-...` and `intl-pickup`, in dollars | Agreed on the names. Not made yet: they need countries, carriers and prices |
| Refuse when the seller or currency no longer matches | Yes, when an item is added or raised **and when a payment starts**. At payment start, an item nobody sells answers 400 `Not sold in this shop...`. If only the seller changed, it answers 400 `The seller of an item in this basket has changed...` once and corrects the basket: read it again, show it, then start the payment. We don't refuse after payment, because the customer has paid by then |
| `cetech_seller` set by the server only | Yes, and it is returned on the order's lines |
| Exact cedi amount and rate before payment | Not needed for now: customers in Ghana pay the product's own cedi price, and dollars are to be paid as dollars (owner, 25 December) |
| Who sees dollars | Customers outside Ghana only, since the owner's decision of 25 December |
| MoMo for dollars | Not offered: the dollar region has no payment method at all today |
| No second cedi region | Agreed |

## What Medusa does (built, off)

**Seller and tax: on for a product as soon as its variant has `cetech_sellers`.** Without the field, nothing changes.

- Medusa writes `metadata.cetech_seller` (`{company, company_name}`) on each line of the basket, from the variant, the shop and the currency. It replaces any seller a storefront sends, and it is copied to the order.
- An item with no seller for the shop and currency can't be added or raised. The answer is 400, starting `Not sold in this shop`, as for a product outside the shop's channel. The sellers are checked once more when a payment starts.
- Tax uses the seller's own tax lines (`/admin/bridge/tax-lines`). A seller without tax lines gets Ghana's default. Delivery tax follows the company of the delivery choice, as today.
- Not covered: a line that staff add to an existing order has no `cetech_seller`, so it takes the tax of the product's `metadata.company`.

**Dollars: off until `src/scripts/dollars.ts` runs on a server.** It adds dollars to the store and makes a dollar region holding every country except Ghana, **without a payment method**. So a dollar basket can be filled but not paid. The Ghana region doesn't change. With the region there:

- `POST /store/carts/:id/delivery-address` with `{country_code, first_name, last_name, company, address_1, address_2, city, province, postal_code, phone}` takes any country, except Ghana for a dollar basket: that is refused with 400 `Dollars are for customers outside Ghana...`, and the shop starts a new basket in cedis. A dollar payment with a delivery or billing address in Ghana is refused the same way. Send the whole address: a field left out becomes empty. It answers `{cart}` with the new totals, address and delivery choice. A delivery choice that doesn't serve the new country is taken off. Before the region exists it answers 404, and an order's basket is refused.
- `POST /admin/bridge/exchange-rate` with `{"from": "usd", "to": "ghs", "rate": "12.50", "date": "2026-12-24", "valid_until": "2026-12-27", "source": "ERPNext"}`, using the Bridge's key, keeps the rate in `metadata.cetech_rate` of the dollar region. It answers `{exchange_rate, changed}`, 400 for a wrong field, 404 without a dollar region, and 409 when Medusa holds a later day's rate. `GET` reads it back. No price or payment uses the rate.

**Not built:** paying for dollar orders, delivery choices and prices in dollars or for each seller, and different cedi prices in the two shops.

**To settle for Intl Buyers Company's products** (asked 25 December):

- **The cedi price.** We propose that ERPNext works it out from the dollar price and the day's rate, and the Bridge sends it each day as the normal cedi price. `cetech_sellers` then names `intl` under both `ghs` and `usd`. Medusa needs no change for that.
- **A price that changes while a basket is open: built (CM-052).** When the payment starts, Medusa looks the prices up again. If the total changed, it refuses once with 400 and the code `total_changed`; the shop shows the new total, and the next try starts the payment. Tested on a local server in cedis and in dollars, for a product that `intl` sells.
- **Tax in cedis.** Medusa keeps one tax setting for each company, whatever the currency.
- **Dropshipped goods.** Who confirms that the supplier has the item, who ships it, how long it takes and what the delivery costs. Medusa can sell an item without counting its stock. Such goods need delivery choices of their own: the ones on Matlao today are for goods in Accra.

**To switch on, on staging first:** the ERPNext team confirms the fields and that the Bridge accepts two regions; `add-company.ts` for `intl` without `SELL_ON`; `dollars.ts`; `intl`'s tax lines; then `cetech_sellers` on one product.

**Several sellers in cedis on Matlao, on staging:** `COMPANY_CODE=cetech CHANNEL="Matlao shop" ACTION=seller` with `channel-company.ts`. It adds CETECH Ghana to the channel's `channel_companies` and leaves its stock location linked to no channel. Don't type it into the store's metadata by hand: the next seed would then link the location, and baskets could be split again. `ACTION=remove` undoes it.

## Our answer

*First written at 02:20, before the build.*

The design fits. We tried the main parts on a throwaway Medusa 2.24.0 with a pretend payment.

**What doesn't fit yet**

1. **Two sellers in the same shop and currency.** The field holds one seller for each shop and currency. The owner's note says CETECH Ghana can also sell on Matlao, where Consolidated Businesses already sells in cedis. For one item, only one of them fits.
   - *Our proposal:* keep your field as it is. If both must sell the same item in cedis on Matlao, make a second product for the second seller, with its own SKU and `cetech_sellers`, linked to the same stock record. We tested two products sharing one stock count, and it works.
   - *Until the owner decides otherwise:* one cedi seller for each item on Matlao, so no second product is needed. This is our recommendation, not yet the owner's answer. It can be extended later.
2. **A different cedi price in each shop.** A variant normally has one cedi price for all shops. Consolidated Businesses on Matlao and CETECH Ghana on the CETECH shop would therefore charge the same. If the prices differ, send the second price with the rule `{"sales_channel_id": "sc_..."}`. In our test the basket used it, but the product page still showed the other price. We must fix that first, so please tell us if you need it.
3. **The rate on the region.** Your key can't change regions, and we don't want to allow it, because the same address also changes countries and payment methods. We will give you a small address of its own, like the one for tax lines. It will save `metadata.cetech_rate` on the dollar region, where the shops can read it.

**Your six points**

| # | Answer |
|---|---|
| 1. Dollar region | Yes. The shop picks the region by currency, not by country. Medusa's normal address change refuses a country outside the basket's region, so we will add our own address step for both shops. |
| 2. Stock location | Partly. Link **one** location, the one holding the shared stock, to every shop. Keep the Intl Buyers location for its ERPNext names, but don't link it to a shop. With two linked locations, one basket was split into two orders on 21 December. Each seller's delivery choices will sit on the shared location. |
| 3. Seller on the order line | Yes. The server writes `metadata.cetech_seller` as `{company, company_name}`. In our test it replaced a false seller sent by the shop, and it stayed on the order. |
| 4. Tax by the line's seller | Yes, tested. Delivery tax will follow the seller of the delivery choice. Please send tax lines for `intl` as you do for `cb`. |
| 5. Dollars charged in cedis | It fits, but we won't build it until the owner decides how dollar orders are paid. The payment stays in dollars. The cedi amount, rate and rate date are fixed when the payment starts, Paystack's cedi amount is checked against them, and refunds use the same rate. |
| 6. Daily rate | Yes, through the new address in point 3 above. Please send `rate` as text, such as `"12.50"`, meaning cedis for one dollar (`from: "usd"`, `to: "ghs"`). |

**Rules we suggest writing down**

- If `cetech_sellers` is missing, everything works as today, from `metadata.company`. This protects the opening.
- If it is present but has no entry for the shop and currency, Medusa refuses to add the item. Medusa itself checks only for a price, so we will add this check. Please also remove the price.
- Send the whole `cetech_sellers` value each time, because Medusa replaces it. Your other metadata keys are kept.
- Take an order's company from `cetech_seller` on its lines, not from the stock location.
- Channel ids differ between staging and production.
- `intl` is fine as the short code. Tax lines will be accepted for it once its company is set up in Medusa.

**What we need from you**

1. An answer to point 2 above: do the two shops need different cedi prices?
2. Which location holds the shared stock? We suggest the Consolidated Businesses store, which both shops use today. An ERPNext warehouse belongs to one company, so please confirm that this works in your books.
3. ERPNext company, warehouse and cost centre names for Intl Buyers Company.
4. Tax on a dollar sale delivered in Ghana, and on any sale delivered abroad. With today's settings, Medusa adds no tax lines for addresses abroad.
5. On the CETECH shop, must cedi orders be refused for addresses outside Ghana? The owner's note says CETECH Ghana sells there to customers in Ghana.
6. If the rate is old, for example after a weekend, how many days may we still use it?

**Still open before dollar checkout**

- Paystack's help page says only businesses in Kenya and Nigeria can accept dollars (https://support.paystack.com/en/articles/2130690). The owner must choose how dollar orders are paid.
- There are no delivery countries, carriers or prices abroad yet.

## For the two shops

- **Matlao:** nothing before the opening. Later: choose the region by the customer's country, start a new basket when the currency changes, show the seller from `cetech_sellers` for your channel and currency, and hide buying when there is none.
- **Complicated Storefront:** your code picks the region from the customer's country, and that is right: Ghana sees cedis, every other country dollars.
