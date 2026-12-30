# Matlao's paid plans through Medusa (CM-032)

**Decided by the owner, 23 Dec 2026.** A member who buys, renews or upgrades a Matlao plan pays through Medusa. BPA CETECH GLOBAL LTD sells the plans; Consolidated Businesses still sells the shop's goods. Plan money goes into the same Paystack account as the shop's, so Paystack's payouts mix the two, and ERPNext tells them apart by order.

**Status:** the Medusa side is built and switched off. Matlao merged its part, also off (its PR 261). The ERPNext part below is a request to that team; its state is theirs to report.

| Matlao decides | Medusa does | ERPNext does |
|---|---|---|
| Plans, prices, who is on which plan, when it ends, reminders | Takes one exact amount through Paystack, keeps the order, makes refunds | Books the income to BPA CETECH GLOBAL LTD |

Each Matlao invoice is one payment and one Medusa order. A renewal is a new invoice that the member pays after a reminder, as today. No card is charged automatically.

## 1. What happens

1. The member chooses a plan. Matlao makes its invoice and asks Medusa for the payment (call A).
2. Matlao sends the member to `payment_url`, Paystack's own page.
3. Paystack tells Medusa. Medusa verifies the amount and currency with Paystack and makes the order.
4. Medusa sends Matlao a signed message. Paystack also sends the member's browser back to Matlao with `?reference=`.
5. On either one, Matlao asks Medusa (call C) and starts the plan only when the answer is `paid` for the invoice's exact amount.

If a message is lost, Matlao's five-minute worker makes call C for each waiting invoice, and that finishes the order.

## 2. The calls

Address: Medusa's https address. Every call carries `Authorization: Bearer <MATLAO_PLANS_SECRET>` and comes from Matlao's server, never the browser. Amounts are whole pesewas.

**A. `POST /matlao/plan-payments`** starts a payment.

```json
{"invoice_id":"3f2b8c1e-5d7a-4e8a-9c21-7d4e5f6a8b90","plan":"Plus","interval":"monthly","kind":"upgrade",
 "amount_minor":3317,"currency":"GHS","email":"member@example.com","name":"Ama Mensah"}
```

`plan` is Basic, Plus, Pro, Max or Ultra. `interval` is `monthly`, `quarterly` or `annual`. `kind` is `new`, `upgrade`, `renewal` or `reactivation`. `name` is optional. Any other field is refused.

A **wallet top-up** (CM-069) uses the same call, with the top-up's id as `invoice_id`: `plan` is `Wallet`, `interval` is `once` and `kind` is `top_up`, all three or the call is refused. Everything else, the messages too, is as for a plan.

Asking again with the same invoice is safe: it answers the same payment and never makes a second Paystack page. The same invoice with another plan or amount answers 409; make a new invoice.

**B. `GET /matlao/plan-payments/:invoice_id`** reads what Medusa holds. It changes nothing.

**C. `POST /matlao/plan-payments/:invoice_id/check`** asks Paystack now and makes the order if it is paid.

All three answer:

```json
{"plan_payment":{"invoice_id":"3f2b…","status":"paid","plan":"Plus","interval":"monthly","kind":"upgrade",
 "amount_minor":3317,"currency":"GHS","payment_url":null,"reference":"abc123","payment_mode":"live",
 "order":{"id":"order_…","display_id":42},"captured_minor":3317,"refunded_minor":0}}
```

`payment_mode` is `test` or `live`: whether **this** payment was test or real money, also after Medusa's key has changed. It is `null` when Medusa doesn't know (a payment started before this field existed). Start a plan only when it equals Matlao's own mode; send anything else to staff review.

| `status` | Meaning | Matlao |
|---|---|---|
| `awaiting_payment` | Not paid | Show `payment_url`; check again later |
| `confirming` | Paystack has the money, the order is not finished | Say "confirming your payment"; check again. Do not ask the member to pay again |
| `paid` | Order made, exact amount taken | Start the plan, once |
| `refused` | Paystack charged another amount or currency | Send to staff review |
| `partially_refunded`, `refunded`, `cancelled` | Changed after it was paid | Send to staff review |

| Answer | Meaning |
|---|---|
| 400 | A field is wrong; `message` says which |
| 401 | Wrong or missing secret |
| 404 | No payment for this invoice, or the plan is not set up in Medusa |
| 409 | The invoice was already sent with another plan or amount |
| 503 | Plan payments are off in Medusa |
| Other 5xx, or no answer | Not known. Send call A again with the same invoice |

## 3. The message to Matlao

`POST` to `MATLAO_PLANS_WEBHOOK_URL`, up to 3 tries:

```json
{"id":"<uuid>","topic":"plan.paid","occurred_at":"2026-12-23T10:00:00.000Z","invoice_id":"3f2b…"}
```

Topics: `plan.paid`, `plan.refunded`, `plan.cancelled`. It holds no amount or personal details on purpose: it only says which invoice to read back.

Check it before use: `X-Medusa-Signature` = base64( HMAC-SHA256( `MATLAO_PLANS_SECRET`, `X-Medusa-Timestamp` + `.` + raw body ) ). Refuse a timestamp more than 5 minutes off. The same `id` may arrive more than once. Answer 2xx when taken, 5xx to have it sent again.

## 4. Request to the Matlao team (ContentDomains)

Read against `apps/api/src/billing/` at `d64bc6a` (23 Dec 2026).

1. Add `medusa` as a choice of `MATLAO_BILLING_PROVIDER`, beside `paystack` and `woocommerce`, with a `MATLAO_PLANS_SECRET` setting. It must not need Matlao's own Paystack key.
2. In `choose`, replace `startPaystack` with call A for this provider. Keep the quote, invoice, proration and local-currency rules; send the final amount in cedis. Store `provider='medusa'`, `payment_url` and `reference` on the invoice (a migration, because `provider` lists its allowed values).
3. Check that `payment_url` is Paystack's own page with the existing `isPaystackCheckoutUrl`.
4. Add the return address, for example `GET /api/billing/medusa/return?reference=…`: find the invoice by `reference`, make call C, then go to `/plans/?payment=paid`, `pending` or `review`.
5. Add the message address, for example `POST /api/billing/medusa/webhook`: check the signature on the raw body, make call C, then apply.
6. In `reconcileInvoice` and the five-minute cycle, use call C for these invoices. Apply only `paid`, with `amount_minor`, `captured_minor` and `currency` equal to the invoice, through the existing `applyPayment`, which already works once per invoice.
7. An invoice replaced or closed in Matlao can still be paid on Paystack's page. Medusa takes that money and makes the order, and Matlao's existing "paid after it was replaced" review handles it. Staff refund it in Medusa Admin.
8. Wallet top-ups come through call A (CM-069). Bookings and Data & Intelligence plans still charge Paystack directly. Paystack can send events to several addresses ([its guide](https://paystack.com/docs/payments/webhooks/), read 27 Dec), so Medusa's live address is no reason to keep them off any more. Matlao then needs its own address beside Medusa's, and each side must leave alone the payments it doesn't know. Not tried.

## 5. Request to the ERPNext and Bridge team

**Before any real wallet top-up:** a non-stock Item `MATLAO-PLAN-WALLET`, and the accountant's word on two things. A top-up is money held for the member, so how is it booked without counting it as income twice? And is tax due at the top-up or when it is spent? Until then Medusa shows 20% inside the price, as for a plan.

1. Confirm that BPA CETECH GLOBAL LTD exists as a Company in ERPNext, and give its exact name, warehouse and cost centre. The Bridge needs all three on every line, even for a service.
2. Make five non-stock Items: `MATLAO-PLAN-BASIC`, `MATLAO-PLAN-PLUS`, `MATLAO-PLAN-PRO`, `MATLAO-PLAN-MAX`, `MATLAO-PLAN-ULTRA`. Until they exist the Bridge holds each plan order as "Needs a Person". The interval is on the order line's metadata (`matlao_interval`).
3. Send the company's tax lines for `bpa` (`POST /admin/bridge/tax-lines`), on or off. Until then Medusa shows 20% (VAT, NHIL, GETFund) inside the price.
4. Add the "Matlao plans" sales channel to the Medusa connection with its own Sales Channel, and **no** sales surface, so no goods are sent to it.
5. Plan orders have no street or town and no delivery. Say if a draft Sales Order needs either, and make sure none waits for a Delivery Note.

## 6. Switching it on (staging first; production only on the owner's typed approval)

In the `medusa` container (`cd /srv/.medusa/server`), once per server, with the real ERPNext names:

```sh
COMPANY_CODE=bpa COMPANY_NAME="BPA CETECH GLOBAL LTD" COMPANY_WAREHOUSE="<warehouse>" COMPANY_COST_CENTER="<cost centre>" \
  npx medusa exec ./src/scripts/add-company.js
COMPANY_CODE=bpa npx medusa exec ./src/scripts/matlao-plans.js
```

Leave `SELL_ON` out: the company sells nothing in the shop. Then the owner types these in Dokploy and deploys:

| Setting | Value |
|---|---|
| `MATLAO_PLANS_SECRET` | `openssl rand -hex 32`; the same value in Matlao |
| `MATLAO_PLANS_RETURN_URL` | Matlao's return address (4.4) |
| `MATLAO_PLANS_WEBHOOK_URL` | Matlao's message address (4.5) |

Medusa does not start when the secret is set and another of these is missing or unsafe. **To switch off**, empty the secret and deploy: no new payments start and calls answer 503. A payment already on Paystack's page still becomes an order, but Matlao is not told until it is on again.

**Accept on staging** with Paystack's test card, from Matlao: buy, upgrade part-way, renew, pay with the browser closed, refund in part and in full; then one draft Sales Order for BPA CETECH GLOBAL LTD in ERPNext.

## 7. How it is held together

- `src/lib/matlao-plans.ts` (rules), `matlao-plans-run.ts` (Medusa), `src/api/matlao/plan-payments/`, `src/subscribers/matlao-plan-payments.ts`.
- One table, `matlao_plan_payment`: invoice, plan, amount, cart. Its unique invoice id stops a second charge.
- The plans are products with no price and no stock in the "Matlao plans" channel, which has no publishable key. They are not typed-in shop goods: Matlao sends each price.
- A plan paid without an order raises the same alert as a shop payment, marked "(Matlao plan)".
- CI runs the whole path against a pretend Paystack and a pretend Matlao (`scripts/smoke-plans.mjs`). **No plan has been paid through the real Paystack yet, not even in test mode.**
