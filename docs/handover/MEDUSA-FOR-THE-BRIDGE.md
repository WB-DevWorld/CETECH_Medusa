# Medusa for the Commerce Bridge

What CETECH Medusa gives the Commerce Bridge's Medusa adapter (`cetech_commerce_bridge/medusa/`, Bridge PRs 32, 34 and 36), and how to switch it on. Written for both teams. Built 18 Dec 2026; on staging since 18 Dec and on production.

## 1. The Bridge's own admin user and key

Free Medusa has no scoped API keys: a secret key can do everything the admin user who made it can do. So the Bridge gets:

- **Its own admin user**, `commerce-bridge@bridge.invalid`, marked `metadata.commerce_bridge = true`. It has **no password**: nobody can sign in to the dashboard as it.
- **A secret API key made for that user**, by a script. Medusa keeps only a hash of it.
- **An allow-list** (`src/lib/bridge-access.ts`, applied to every `/admin` request by `src/api/middlewares.ts`). A request made with the Bridge's key, or with any secret key titled "Commerce Bridge…", may use only the addresses below. Anything else answers **403** `{"type":"not_allowed"}`. People in the dashboard and other keys are not affected.

### Making, replacing and revoking the key (the owner)

**In Medusa Admin: Settings, Commerce Bridge** (under Extensions). Only a person signed in to the dashboard can use it; API keys, the Bridge's included, are refused (`src/api/admin/bridge-access/`).

- **Make the Bridge's key** (or **Make a new key** when one exists) makes a secret key for the Bridge's own user, and shows its value **once**. Copy it into the Bridge's Store Connection (**Medusa Secret API Key**, What the Key May Do: Read and Write). Making a new key never switches off the key the Bridge uses now.
- **Revoke** next to a key switches it off at once. To rotate: make a new key, type it into the Bridge, press the Bridge's Test the connection, then revoke the old key here.
- The page also lists what the key may do.

Or from the terminal, in the Medusa container: `cd /srv/.medusa/server && /srv/node_modules/.bin/medusa exec ./src/scripts/bridge-access.js` (prints `BRIDGE_SECRET_KEY=sk_…` once; makes a key only when there is none; `BRIDGE_NEW_KEY=yes` in front makes another).

Never make the Bridge's key under Settings, Secret API Keys: that key would carry your own full rights. Use Settings, Commerce Bridge. (If one is made there anyway and titled "Commerce Bridge", the allow-list still holds it.)

### What the key may do

The key is sent as HTTP Basic, the key as the user name and an empty password (as the Bridge does).

| Method | Address under `/admin/` | Used by the Bridge for |
|---|---|---|
| GET | `regions` | connection test: the store's currency |
| GET | `stores` | `metadata.channel_companies` |
| GET | `stock-locations` | company, warehouse, cost centre of each location |
| GET | `sales-channels`, `shipping-profiles` | new products |
| GET | `shipping-options/so_…` | which location an order's delivery sends from |
| GET | `inventory-items`, `inventory-items/iitem_…` | stock levels |
| GET | `reservations` | where each order line is held |
| GET | `orders`, `orders/order_…` | paid orders; one order with its fulfilments |
| GET | `products`, `products/prod_…` | products by `external_id` or SKU |
| POST | `inventory-items/iitem_…/location-levels/sloc_…` | set `stocked_quantity` |
| POST | `inventory-items/iitem_…/location-levels` | a nought stock level for a variant it made |
| POST | `orders/order_…/fulfillments` | what ERPNext delivered (see 3) |
| POST | `orders/order_…/fulfillments/ful_…/shipments` | mark that fulfilment shipped, with its tracking number |
| POST | `orders/order_…/fulfillments/ful_…/mark-as-delivered` | mark that fulfilment delivered |
| POST | `products` | make a product (draft or published) |
| POST | `products/prod_…` | change words, pictures, channels, metadata. **Never `variants` or `status`** (403) |
| POST | `products/prod_…/variants`, `…/variants/variant_…` | make or change a variant and its price |
| POST | `products/prod_…/options/opt_…` | add a value to a product's choice |
| GET | `bridge/tax-lines` | read back each company's tax lines (GHANA-TAX.md) |
| GET | `bridge/shop-results` | what shoppers can do with a product in each shop (CM-059; see below) |
| POST | `bridge/tax-lines` | set one company's tax lines and on/off state from ERPNext (GHANA-TAX.md) |
| GET | `product-categories`, `product-categories/pcat_…` | categories it already sent |
| POST | `product-categories`, `product-categories/pcat_…` | make a category, or change its name, words or place in the tree. **A change never carries `is_active`, `is_internal` or `handle`** (403): a person decides what shoppers see |
| POST | `customer-groups` | make a group for a trade group in ERPNext |
| POST | `customer-groups/cusgroup_…/customers` | put a customer in a group it made, or take them out |
| POST | `price-lists` | make a price list with exactly one rule: `customer.groups.id`, with groups the Bridge made; or `sales_channel_id`, for a list of type `sale` with `starts_at` and `ends_at` (403 otherwise). The basket may take up to a minute to follow a new list |
| GET | `price-lists/plist_…` | the prices of a list it made. `fields=id,*prices,prices.price_set.variant.id` answers each price's variant as `variant_id` |
| POST | `price-lists/plist_…/prices/batch` | add, change and take off prices of a list it made |
| GET, POST | `bridge/exchange-rate` | the day's dollar rate (SELLERS-AND-CURRENCIES.md); 404 until the store has a dollar region |
| GET | `bridge/delivery-settings` | read back each company's delivery days and hours (CM-064) |
| POST | `bridge/delivery-settings` | set one company's delivery days and hours from ERPNext (answers: [API reference](../architecture/API_REFERENCE.md#for-the-commerce-bridge)) |

Medusa marks each group and list the Bridge makes (`metadata.commerce_bridge`). One without the mark, such as one a person made, is closed to the key, and so are prices of another list. A group or list that already exists needs the mark added by a person before the Bridge can use it.

Refused, for example: any DELETE, `products/batch`, order cancel or archive, payments (capture, refund), customers, users, API keys, stores, stock locations, lists of customer groups or price lists. If the Bridge needs another address, ask this team: it is added to `BRIDGE_RULES` with a test.

### What shoppers can do with a product

`GET /admin/bridge/shop-results?external_id=PIM-1,PIM-2` answers what "sent" cannot: whether a shopper can buy it now, in each shop (CM-059, [shop-results.ts](../../src/lib/shop-results.ts)). At most 50, by `external_id` or by `product_id`, not both. It only reads, so it is safe to ask again. `missing` names what Medusa doesn't have.

| `state` in a shop | Means | `next.where` |
|---|---|---|
| `not_in_shop` | the product isn't in that shop | `erpnext` |
| `hidden_draft` | Medusa has it; a person must look it through and publish it. Without a price, that comes first | `medusa` or `erpnext` |
| `cannot_be_bought` | shoppers see it, but there is no price or no version to sell | `erpnext` |
| `sold_out` | shoppers see it as sold out | `erpnext` |
| `for_sale` | shoppers can buy it: published, in that shop, with a price in cedis and stock | none |

`reasons[].code` is one of:

| `code` | Means |
|---|---|
| `no_variants` | the product has no version to sell |
| `no_price` | no price in this currency, for the SKUs in `skus` |
| `no_stock` | nothing left for this shop, for the SKUs in `skus` |

A `state` or a `code` can be added later; none is renamed or changes its meaning. Test by them, never by the words, and take one you don't know as "not known".

`currency` on each shop says what the answer was worked out in (`ghs` today). `handle` is the last part of the product's address in a shop. `label` and `next.message` are words for staff, and `admin_path` opens the product in Medusa Admin. It does not open the shop's own page, which may show a change some minutes later.

| Answer | Means |
|---|---|
| 200 | the answer; a product Medusa doesn't have is in `missing`, not an error |
| 400 | the question can't be read, for example no id, both kinds of id, or more than 50 |
| 401 | no key, or a key that is wrong or revoked |
| 403 | the key is good, but Medusa doesn't let the Bridge call this. **A Medusa from before CM-059 answers this too, never 404**, because the Bridge's key is refused every address that isn't on its list |
| 503 | Medusa could not check the key just now: ask again |

## 2. Signed order messages (webhooks)

Medusa tells the Bridge at once when an order changes, so it need not wait for its hourly read. Off until both are set in Medusa's environment (Dokploy):

- `BRIDGE_WEBHOOK_URL`: the Bridge's receiving address, https. With the Bridge's door that is `https://<ERPNext site>/api/method/cetech_commerce_bridge.receiving.door.receive?store=<External Instance>`.
- `BRIDGE_WEBHOOK_SECRET`: 32 characters or more (`openssl rand -hex 32`). The owner types the same secret on the Bridge's side.

**Topics** (Medusa's own event names): `order.placed`, `order.canceled`, `order.completed`, `order.archived`, `order.fulfillment_created`, `order.fulfillment_canceled`, `payment.captured`, `payment.refunded`.

**Request:** `POST`, `content-type: application/json`, headers:

| Header | Value |
|---|---|
| `X-Medusa-Topic` | the topic |
| `X-Medusa-Event-Id` | a UUID; the same on every retry of one message |
| `X-Medusa-Timestamp` | seconds since 1970, UTC |
| `X-Medusa-Signature` | base64 of HMAC-SHA256(secret, `<timestamp>.<raw body>`) |

**Body** (no names, emails, phones or addresses; the Bridge reads the order with its key):

```json
{
  "id": "6f1c…", "topic": "payment.captured", "occurred_at": "2026-12-18T10:06:00.000Z",
  "order": { "id": "order_…", "display_id": 12, "status": "pending", "payment_status": "captured",
             "fulfillment_status": "not_fulfilled", "sales_channel_id": "sc_…", "currency_code": "GHS",
             "created_at": "…", "updated_at": "…", "canceled_at": null },
  "payment_id": "pay_…"
}
```

`payment_id` comes with `payment.*` topics, `fulfillment_id` with `order.fulfillment_*`.

**The receiver should:** recompute the signature over the raw body and compare in constant time; refuse a timestamp more than 5 minutes from now; keep one message per event id; answer 2xx quickly. Medusa tries a message up to 3 times (about 2 s and 4 s apart) on a network error, 429 or 5xx; any other answer (401, 404, a redirect) is final and logged. Messages wait in a line of their own and go out one at a time, in order; a Bridge that is away delays only this line (CM-066). After a restart of Medusa a message can come a second time, with the same event id. A lost message is put right by the Bridge's hourly read. Test vector: secret `secret`, timestamp `1700000000`, body `{"a":1}` → `SfJOU3QHdD+koCQrtjuUuaR+6Zy74HHM2KIlUK5BFoY=`.

**On the Bridge's side:** the receiver for these messages is built (Bridge 0.15.2, `medusa/receiver.py`). It stays off until the same secret is typed on both sides.

## 3. Fulfilment intake

Nothing extra was needed. Bridge PR 34/36 calls Medusa's own `POST /admin/orders/:id/fulfillments` with the order lines, the stock location and `metadata.erpnext_delivery_note`. CI checks this end to end with the Bridge's key (`scripts/smoke-bridge.mjs`): a shop order of 3, fulfilled at the CETECH store, leaves the level at stocked 7, reserved 0, and the Delivery Note is on the fulfilment. Medusa then sends `order.fulfillment_created` (2).

Notes: the Bridge can also mark a fulfilment shipped, with its tracking number, and delivered (`…/shipments`, `…/mark-as-delivered`; its PR 79, switched off there). CI checks both with the Bridge's key. It cannot cancel a fulfilment.

**Asking again (CM-068).** When no answer came, send the same request again. If the order already has a live fulfilment with the same `erpnext_delivery_note`, `location_id`, lines and quantities, Medusa answers 200 with the order and makes nothing. Changes to one order take turns: a request that waited 10 seconds gets 400 `not_allowed`, "Another change to this order is being made", and can be sent again.

## 4. Conventions the Bridge relies on

**Order identity (CM-024).** Every order carries `sales_channel_id` (Medusa sets it from the publishable key; it is in the order read and in the signed messages), which the Bridge maps to the storefront. `display_id` is the "Store order number" in ERPNext. It comes from one Postgres sequence (`SERIAL`) for the whole Medusa database, shared by every sales channel, so it is unique across both storefronts and never changes once given. Numbers can have gaps (draft orders use the same sequence). Staging and production have separate sequences, so the same number exists in both; a restore from backup keeps the sequence. Do not wipe the database or reset the sequence. A WooCommerce order or a future second Medusa (marketplace) can reuse a number, so ERPNext should match on platform + connection + number, not the number alone. `custom_display_id` is unused.

**Which channels sell a product (CM-026).** Set them with `POST /admin/products/:id` and `sales_channels: [{id}, …]`. This is the whole list: a channel left out is removed, and `[]` takes the product off every storefront. The batch routes under `/admin/sales-channels` are not in the key's allow-list, and neither is `status` (a person publishes). A Matlao cart refuses a product that isn't in the Matlao channel, even when it was put in a bag earlier, so removing it from the channel is enough to stop sales there. Today both channels accept `cb` products (CM-028, CM-029).

**How a product is sold.** `variant.metadata.cetech_order_rule` is `{"min": 10, "step": 5}`: at least 10, and only amounts that 5 divides. Whole numbers; 0 or a missing part is no rule. Medusa refuses other amounts in the basket and before a payment. **Send it only once a shop says that it shows the rule,** because Matlao makes its basket at checkout and its customers would first hear of it there.

**What the buyer was promised.** Medusa copies six details from `cetech_specifications` to `metadata.cetech_sold_as` of the order line when an order is made: `condition`, `condition_grade`, `known_faults`, `warranty`, `warranty_by`, `warranty_covers`. The version's detail wins over the product's, and `value: null` on the version leaves it out. Later changes to the product don't reach the order.

**Where goods may be sold (proposed name).** `metadata.cetech_countries` on the product, or on the version, whose rule replaces the product's: `{"only": ["gh"]}` or `{"not": ["us"]}`, with two-letter country codes. Missing means everywhere. When a payment starts, Medusa compares it with the country of the delivery address, also for goods that are collected, and refuses with `not_sold_to_country`, or `country_needed` without an address. A rule it can't read refuses the sale. Address changes after the payment has started are not looked at.

**Can it be returned (proposed name).** `metadata.cetech_returns` on the product or the version: `yes`, `no` or `only_unopened`; missing means nobody looked. Medusa adds it to `cetech_sold_as` as `{"code": "returns", "value": "no"}`. It is about goods with nothing wrong: `no` never removes help with faulty or wrong goods.

**Owner of each line (CM-025).** Products carry `metadata.company` (the seller, `cb`) plus `metadata.owner` and `metadata.owner_name`, which the Bridge sets. Order line items carry `metadata.owner`, `owner_name` and `matlao_source` as Matlao sent them on the cart (`*items` in the order read includes them). Use the line's `owner` for the weekly settlement; the order is still one draft Sales Order for the shop.

Unchanged; see `MULTI-COMPANY-AND-SALES-CHANNELS.md` and `ERPNEXT-PIM-COMMERCE-BRIDGE-INTEGRATION.md`: location metadata (`company`, `erpnext_company`, `erpnext_warehouse`, `erpnext_cost_center`, optional `erpnext_tax_account`, `erpnext_delivery_account`), product `metadata.company`/`company_name`, `external_id` = PIM code, variant SKU = ERPNext Item code, `store.metadata.channel_companies`.

**Delivery paid to the rider (CM-040; built, not on any server yet).** An order from CETECH's own shop can carry a delivery line of 0 whose option has `type.code` `<company>-delivery-rider` and `metadata.paid_to: "rider"`. The option belongs to the same stock location as the seller's other choices. Nothing is owed to the shop for delivery; the customer pays the rider. The line's name ends in "paid to the rider"; the Bridge puts it on the Sales Order as a comment, so those words stay (issue 80).

### Setting a location's ERPNext names

The names must be exactly those of the ERPNext site the Bridge runs on (staging and production differ), so they are never written in code. In the Medusa container:

```sh
cd /srv/.medusa/server && LOCATION_COMPANY=cetech ERPNEXT_COMPANY="<company>" ERPNEXT_WAREHOUSE="<warehouse>" \
  ERPNEXT_COST_CENTER="<cost centre>" ERPNEXT_TAX_ACCOUNT="<optional>" /srv/node_modules/.bin/medusa exec ./src/scripts/set-location-erpnext.js
```

`LOCATION_COMPANY` is the location's `company` short word and must be listed in `store.metadata.channel_companies`. Only the given keys change; running it again changes nothing; the seed never overwrites them. `CONFIRMED=yes` also clears `placeholder` once the owner confirms these are the real names. The Bridge's connection test then says whether the location can be used.

## 5. How it is checked

- `test/bridge-access.test.ts`: every address the Bridge's client uses is allowed; deletes, batches, cancels, refunds, users, keys and odd paths are refused.
- `test/bridge-webhook.test.ts`: signing, the test vector, retries, no customer details.
- CI (`.github/workflows/commerce.yml`): makes the Bridge's user and key on a fresh database, then `scripts/smoke-bridge.mjs` does what the Bridge does with it, checks the refusals, and receives and checks the signed messages.

Tested in CI against a local Medusa only. **Not tested** against the real Bridge or staging.
