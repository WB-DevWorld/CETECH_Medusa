# Manual Mobile Money (CM-032)

The owner asked on 23 Dec 2026 for a "pay on your phone" option, for the shop to have before 26 Dec. The shopper sends the money from their own phone (USSD or the MoMo app) to the shop's MoMo account. They then give the transaction ID and a screenshot, and staff confirm the payment. Paystack (card and Paystack Mobile Money) stays as it is.

## How it works

1. **Checkout.** The shopper picks "Pay with MoMo on your phone". The shop completes the cart with the payment provider `pp_momo_momo`. The order is placed at once, so its stock is held, but the payment is only authorised: no money has been checked.
2. **The waiting screen.** The order is held for **15 minutes** from when it was placed. It shows the amount, the account name, number and network, and a countdown. When **5 minutes or fewer** are left, the shopper can press "Extend" **once** for 15 more minutes.
3. **"I have made payment".** The shopper enters the **transaction ID** and adds a **screenshot** (PNG, JPEG or WebP, up to 3 MB). Both are required. A transaction ID already given for another order is refused. The shop then says the payment was sent for confirmation and to check again within 1 hour. Staff get an alert at `ALERT_WEBHOOK_URL`, with no customer details.
4. **Staff check.** In the admin, under **MoMo payments**, staff compare each payment with the MoMo account's own statement, never the screenshot alone.
   - **Confirm** captures the payment, so the order is paid. The transaction ID becomes the payment's `data.reference`.
   - **Reject** (with a reason the shopper sees) cancels the order, and its stock goes back on sale.
5. **No proof in time.** The `momo-expire` job, which runs every minute, cancels the order and frees its stock. A payment already sent for confirmation is never cancelled by the job.
6. **Money that arrives after the order was cancelled.** Decision D5 of the Delivery Engine applies, and Matlao does the same: honour the payment if the stock is still there, otherwise refund it by hand from the MoMo account.

## Settings (Dokploy, typed by the owner)

| Setting | What | Example |
|---|---|---|
| `MOMO_ACCOUNT_NAME` | The name shoppers see on the account. Both this and the number must be set, or MoMo is not offered | (the owner's account name) |
| `MOMO_ACCOUNT_NUMBER` | The MoMo number to pay | (the owner's number) |
| `MOMO_NETWORK` | Optional; default "MTN Mobile Money" | Telecel Cash |
| `MOMO_CHECK_HOURS` | Optional; the promise shown after "I have made payment" | We confirm payments within 1 hour, 8 am to 6 pm, Monday to Saturday. |

Then run the seed again, which adds `pp_momo_momo` to the Ghana region and changes nothing else.

**Open for the owner:** whose account receives the money. Since CM-024, Consolidated Businesses sells every online order, so the account should be in its name, or accounting must agree how CETECH collects for it.

## Store API (for the Matlao team; also added to MATLAO-STOREFRONT-CONTRACT.md)

All calls use the publishable key and need the order's email.

| Call | Use | Answer |
|---|---|---|
| `POST /store/payment-collections/:id/payment-sessions` `{provider_id: "pp_momo_momo"}`, then `POST /store/carts/:id/complete` | Checkout with MoMo | The order, as with any provider |
| `GET /store/momo/:order_id?email=` | The waiting screen; poll it, for example every 30 s | `momo: {status, amount, currency_code, expires_at, seconds_left, can_extend, extended, transaction_id, reason, account: {name, number, network}, check_hours, message}` |
| `POST /store/momo/:order_id/extend` `{email}` | The one extension | `momo`, or 409 with `message` |
| `POST /store/momo/:order_id/proof` `{email, transaction_id, screenshot}` | "I have made payment". `screenshot` is a data URL or base64 | `momo` with `status: "submitted"`, or 400/409 with a `message` to show |

`status` is one of `awaiting_payment`, `submitted`, `confirmed`, `rejected` or `expired`. `message` is plain English ready to show.

## For the Commerce Bridge team

A confirmed MoMo order arrives like any paid order: `provider_id` `pp_momo_momo`, captured, with the MoMo transaction ID in `payment.data.reference`. The Bridge's `provider_title` names it "Momo", and its duplicate-reference check applies. Please map `pp_momo_momo` to an ERPNext Mode of Payment (for example "MoMo (manual)") linked to the MoMo account in the books of the company that receives the money.

## Checks

`test/momo.test.ts` covers the rules. `scripts/smoke-momo.mjs` runs in CI: checkout, hold, extension, proof refused and accepted, reused ID refused, staff screenshot and confirm, the job's expiry, and stock freed.
