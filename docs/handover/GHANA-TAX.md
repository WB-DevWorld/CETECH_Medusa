# Ghana tax in Medusa: VAT, NHIL and GETFund, set from ERPNext

Asked by the ERPNext team on 18 Dec 2026 (their notes "show the Ghana tax split" and "ERPNext owns the tax rates, the Bridge sends them"). Built 19 Dec 2026 (CM-022, CM-023).

**ERPNext is the only source of tax.** The Commerce Bridge copies each company's tax lines and its on/off state from ERPNext into Medusa. Nobody types tax into Medusa, and Medusa has no switch of its own.

## What Medusa does

- Since 1 Jan 2026 GRA charges **VAT 15%, NHIL 2.5% and GETFund 2.5%, each on the same net amount** (20% of the net in all).
- Prices reach Medusa **with the tax already in them** (the Ghana region and the store's cedis are tax-inclusive). Medusa takes the lines out of the price and never adds them on top. **The customer pays exactly the price the Bridge sent.**
- The Ghana tax region uses our own tax provider, `tp_ghana_ghana` (`src/modules/ghana-tax`), because Medusa's own provider gives only one line. It puts **each company's lines on every item and delivery line** of that company.
- Each company's lines live on one tax rate in the Ghana region, code `GH-CO-<company>`, whose rules name the company's products and delivery options (by `metadata.company`). A product the Bridge makes or changes goes onto its company's rate at once (`src/subscribers/company-tax-rules.ts`).
- Until the Bridge has sent a company's lines, its products use the region default `GH-VAT-LEVIES`, 20%, shown as VAT 15, NHIL 2.5, GETFund 2.5 (the same as ERPNext's Ghana template).
- Order emails: **Medusa sends none** (no notification module is configured). Matlao sends the buyer's messages and shows the split (storefront contract, call 8). The admin order page shows a "Ghana tax" card.

## The Bridge's calls

Both need the Bridge's secret key (`Authorization: Basic base64(<key>:)`). They are the only tax addresses its key may use; `/admin/tax-regions` and `/admin/tax-rates` stay closed to it (403).

### `POST /admin/bridge/tax-lines`

Sets one company's lines. Body (JSON):

| Field | Type | Rule |
|---|---|---|
| `company` | text | The company's short word, as in the stock location's `metadata.company` and `store.metadata.channel_companies`: `cetech`, `cb`. Case and spaces are ignored. |
| `enabled` | true/false | `false` = ERPNext has the company's tax off: its products and delivery carry no tax lines. |
| `included_in_price` | `true` | Must be `true`; Medusa holds every price with the tax in it. |
| `lines` | list, 0 to 10 | Each `{code, name, rate}`. `code`: 1 to 32 letters, digits, `-` or `_`, stored upper case, each once. `name`: 1 to 60 characters, shown to customers. `rate`: a percentage on the **net** (not compounded), above 0, at most 100, up to 4 decimal places. At least one line when `enabled` is true; may be empty when false. |
| `source` | object, optional | Short texts kept for the record (keys up to 40, values up to 140 characters), e.g. `erpnext_company`, `template`. |

No other field is accepted. Medusa takes out of the price the sum of the rates (20 for VAT 15 + NHIL 2.5 + GETFund 2.5), or 0 when `enabled` is false.

Answer `200`:

```json
{
  "changed": true,
  "tax_lines": {
    "company": "cetech",
    "set_by_bridge": true,
    "enabled": true,
    "included_in_price": true,
    "lines": [{"code": "VAT", "name": "VAT", "rate": 15}, {"code": "NHIL", "name": "NHIL", "rate": 2.5}, {"code": "GETFUND", "name": "GETFund", "rate": 2.5}],
    "total_rate": 20,
    "source": {"erpnext_company": "CETECH Ghana", "template": "Inclusive - Ghana Standard Sales 2026 - CETECH"},
    "products": 12,
    "delivery_options": 2,
    "updated_at": "2026-12-19T09:00:00.000Z"
  }
}
```

`changed` is `false` when the same body is sent again (only the company's new products or delivery options, if any, are brought in; then it is `true`). `products` and `delivery_options` count what the lines apply to. Send it again after adding delivery options; products are picked up by themselves.

### `GET /admin/bridge/tax-lines` and `GET /admin/bridge/tax-lines?company=cb`

`200 {"tax_lines": [ ... ]}`: one entry per company (or the one asked for), in the shape above. A company the Bridge has not set yet shows `"set_by_bridge": false` with the default lines, `"source": null`, `"updated_at": null`.

### Error answers

| Status | When | Body |
|---|---|---|
| 400 | Any field wrong or unknown (`type: "invalid_data"`) | `{"type": "invalid_data", "message": "<what to fix>"}`, e.g. `included_in_price must be true: …`, `company "acme" is not in the store's channel_companies (cetech, cb).`, `lines[1].rate must be a percentage above 0 and at most 100.`, `Each line code once only: VAT twice.` |
| 404 | `GET ?company=` names an unknown company | `{"type": "not_found", "message": "…"}` |
| 401 | No key or a revoked key | Medusa's own answer |
| 403 | The Bridge's key on any other tax address | `{"type": "not_allowed", "message": "The Commerce Bridge's key may not …"}` |

Nothing is changed when the answer is not 200.

## Orders

Each order item and delivery line keeps its lines in `tax_lines` (on `GET /admin/orders/:id`, fields `*items.tax_lines`, `*shipping_methods.tax_lines`): `code` (`VAT`, `NHIL`, `GETFUND` as ERPNext sent them), `rate`, `total` (the amount, full precision), `subtotal` (the net it was charged on). Use `code`; `description` is not reliable on lines that share one rate (Medusa 2.24 writes the last line's name into all of them). Placed orders never change when ERPNext's rates change later; open baskets take the new lines when they next change.

## Rounding

Medusa keeps tax at full precision and rounds nothing: for GHS 215.00 the net is 179.1666…, VAT 26.875, NHIL and GETFund 4.47916… each, adding up to 215.00 exactly.

For people, the split (`/store/carts/:id/tax-split`, with `?lines=true` also per item and delivery line, each rounded on its own, `/store/orders/:id/tax-split`, `/admin/orders/:id/tax-split`, the admin card) is rounded **per order, to 2 places (the pesewa), half up**: each tax line's amounts are summed over the whole basket (items and delivery) at full precision, then rounded once; the **net is the total minus those rounded taxes**, so net + taxes = the total paid, exactly.

| | Rounded one by one | Medusa split |
|---|---|---|
| Net | 179.17 | **179.16** |
| VAT 15% | 26.88 | 26.88 |
| NHIL 2.5% | 4.48 | 4.48 |
| GETFund 2.5% | 4.48 | 4.48 |
| Adds up to | 215.01 | **215.00** = total paid |

**How ERPNext books it (ERPNext team, 18 Dec 2026):** each tax from the order's `tax_lines` by `code`, summed over items and delivery, rounded once per order to 2 places half up, to the VAT, NHIL and GETFund accounts; these match the customer's figures and the total never changes. ERPNext rounds each line's net on its own, so its income can differ from Medusa's net (total minus tax) by a pesewa; that goes to the company's Round Off account, never a tax account. Over 5 pesewas stops the order for a person. For 215.00: VAT 26.88, NHIL 4.48, GETFund 4.48, income 179.17, round off −0.01; Medusa's 179.16 is income plus round off.

**The codes `VAT`, `NHIL` and `GETFUND` are fixed:** the Bridge books by them. Medusa keeps the codes the Bridge sends (upper case) and its default uses these three; a test guards both (`test/ghana-tax.test.ts`). Changing them needs the ERPNext team first.

## Set-up and upgrade

The seed makes the Ghana tax region with `tp_ghana_ghana`. On a database seeded before 19 Dec 2026 (staging), running the seed again moves the region to `tp_ghana_ghana` and renames Consolidated Businesses' short word from `consolidated` to `cb` (channels setting, its location and delivery options); a later seed changes nothing. CI checks it all (`scripts/smoke-tax.mjs`, with the Bridge's own key).
