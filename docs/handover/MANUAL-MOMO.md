# Manual Mobile Money (CM-033)

The owner asked on 23 Dec 2026 for a "pay on your phone" option, for the shop to have before 26 Dec. The shopper sends the money from their own phone (USSD or the MoMo app) to the shop's MoMo account. They then give the transaction ID and a screenshot, and staff confirm the payment. Paystack (card and Paystack Mobile Money) stays as it is.

## How it works

1. **Checkout.** The shopper picks "Pay with MoMo on your phone". The shop completes the cart with the payment provider `pp_momo_momo`. The order is placed at once, so its stock is held, but the payment is only authorised: no money has been checked.
   **Limits (CM-045).** At most **10 pieces of one product**, and **one unpaid MoMo order for each person** (the same email or phone), which counts until staff have confirmed or rejected it. A basket outside the limits is refused when the payment starts, and again when the order is placed. It can still be paid with Paystack.
2. **The waiting screen.** The order is held for **15 minutes** from when it was placed. It shows the amount, the account name, number and network, and a countdown. When **5 minutes or fewer** are left, the shopper can press "Extend" **once** for 15 more minutes.
   **Cancel (CM-073).** Until they send proof, the shopper can also cancel the order. Its stock is free at once, and they can order again.
3. **"I have made payment".** The shopper enters the **transaction ID** and adds a **screenshot** (PNG, JPEG or WebP, up to 3 MB). Both are required. A transaction ID that another order was **confirmed** with is refused. One that another order only gave, and that staff have not decided yet, is taken (CM-050, below). The shop then says the payment was sent for confirmation and to check again within 1 hour. Staff get an alert at `ALERT_WEBHOOK_URL`, with no customer details.
4. **Staff check.** In the admin, under **MoMo payments**, staff compare each payment with the MoMo account's own statement, never the screenshot alone.
   - **Confirm** captures the payment, so the order is paid. The transaction ID becomes the payment's `data.reference`. **One transaction ID confirms one order:** a second order with the same ID can't be confirmed, also when two people press at the same moment, until the first order is cancelled.
   - **Two orders with the same transaction ID:** the list says so on both, the question before Confirm repeats it, and the alert names the other order. The account's statement shows whose money it is. Neither shopper is refused, because the one who really paid may be the second to send it, and a refusal would let their order run out.
   - **Reject** (with a reason the shopper sees) cancels the order, and its stock goes back on sale.
5. **No proof in time.** The `momo-expire` job, which runs every minute, cancels the order and frees its stock. It also finds an unpaid order that has no MoMo record, for example after a restart, so that its hold ends too. A payment already sent for confirmation is never cancelled by the job.
6. **Money that arrives after the order was cancelled.** Decision D5 of the Delivery Engine applies, and Matlao does the same: honour the payment if the stock is still there, otherwise refund it by hand from the MoMo account.

## Settings (Dokploy, typed by the owner)

| Setting | What | Example |
|---|---|---|
| `MOMO_ACCOUNT_NAME` | The name shoppers see on the account. Both this and the number must be set, or MoMo is not offered | (the owner's account name) |
| `MOMO_ACCOUNT_NUMBER` | The MoMo number to pay | (the owner's number) |
| `MOMO_NETWORK` | Optional; default "MTN Mobile Money" | Telecel Cash |
| `MOMO_CHECK_HOURS` | Optional; the hours shown after "I have made payment" | We check payments from 8:30 am to 5:00 pm, Monday to Saturday. |

Then run the seed again, which adds `pp_momo_momo` to the Ghana region and changes nothing else.

**Open for the owner:** whose account receives the money. Since CM-024, Consolidated Businesses sells every online order, so the account should be in its name, or accounting must agree how CETECH collects for it.

## Store API (for the Matlao team; also added to MATLAO-STOREFRONT-CONTRACT.md)

All calls use the publishable key and need the order's email.

| Call | Use | Answer |
|---|---|---|
| `POST /store/payment-collections/:id/payment-sessions` `{provider_id: "pp_momo_momo"}`, then `POST /store/carts/:id/complete` | Checkout with MoMo | The order, as with any provider |
| The same two calls, outside the limits (CM-045) | More than 10 pieces of one product, or the person already has an unpaid MoMo order | 400, `type: "not_allowed"`, with a `message` to show. No order is made and nothing is paid; offer Paystack |
| `GET /store/momo/:order_id?email=` | The waiting screen; poll it, for example every 30 s | `momo: {status, amount, currency_code, expires_at, seconds_left, can_extend, extended, can_cancel, transaction_id, reason, account: {name, number, network}, check_hours, message, order_number, placed_at, decided_at, cancelled_by}`. `order_number` is Medusa's own; the times are UTC, which is Ghana time |
| `POST /store/momo/:order_id/extend` `{email}` | The one extension | `momo`, or 409 with `message` |
| `POST /store/momo/:order_id/cancel` `{email}` | "Cancel order". Show it while `can_cancel` is true, and ask first: "Have you already sent the money? Then don't cancel." | `momo` with `status: "rejected"` and a `message` that says the customer cancelled; the same again when asked twice. 409 with a `message` to show when proof was sent, the order is paid, or it has already ended |
| `POST /store/momo/:order_id/proof` `{email, transaction_id, screenshot}` | "I have made payment". `screenshot` is a data URL or base64 | `momo` with `status: "submitted"`, or 400/409 with a `message` to show. 409 `duplicate_error`: another order was already confirmed with this ID; the message asks the shopper to check it, or to contact us if it is right |

`status` is one of `awaiting_payment`, `submitted`, `confirmed`, `rejected` or `expired`. `message` is plain English ready to show.

**`cancelled_by` says who ended the order (CM-073):** `shopper` (their own cancel), `shop` (staff refused the payment or cancelled the order) or `time` (no proof in time). It is `null` while the order is not cancelled. A shopper's cancel has `status: "rejected"`, so read `cancelled_by` to tell it from the shop's refusal. It is there from the first moment the status changes.

**An order is not paid until `status` is `confirmed`.** With MoMo, completing the cart returns an order straight away, before the shopper has sent any money; its payment is only authorized. Matlao must not mark it paid, notify "Payment received" or start dispatch when the cart completes. Keep the order waiting until `GET /store/momo/:order_id` answers `confirmed` (or the order's payment is `captured`). On `rejected` or `expired` the order is cancelled and its stock is already freed.

## For the Commerce Bridge team

A confirmed MoMo order arrives like any paid order: `provider_id` `pp_momo_momo`, captured, with the MoMo transaction ID in `payment.data.reference`. The Bridge's `provider_title` names it "Momo", and its duplicate-reference check applies. Bridge 0.21.0 (Bridge PR 65, 23 Dec) already waits for this capture before it drafts a Sales Order, so an order that is only authorized is not drafted.

Still needed: map `pp_momo_momo` to an ERPNext Mode of Payment (for example "MoMo (manual)"). The owner chose the CJ CETECH POWER TOOLS LIMITED MoMo account, while Consolidated Businesses sells, and the Bridge refuses an account that belongs to another company. The proposal is an account in Consolidated Businesses' books for the money CJ CETECH holds for the shop; the owner's accountant confirms it before the ERPNext team sets it up.

## Checks

`test/momo.test.ts` covers the rules. `scripts/smoke-momo.mjs` runs in CI: checkout, hold, extension, proof refused and accepted, reused ID refused, staff screenshot and confirm, the limits on unpaid orders, two requests at the same moment (CM-056), the shopper's cancel alone and against proof, staff and the end of the time (CM-073), the job's expiry, and stock freed.

## Checking hours and the promise

The owner's hours are 8:30 am to 5:00 pm, Monday to Saturday, Ghana time. Proof sent on a checking day from 8:30 am up to 4:00 pm is promised a check within 1 hour. Proof sent later, before 8:30 am, or on a Sunday is promised a check by 9:30 am on the next checking day (`confirmBy` in `src/lib/momo.ts`). Changing the hours is a code change; `MOMO_CHECK_HOURS` only changes the words shown. A day without delivery in Settings, Delivery holidays (of any selling company) counts as a day without checks, so nobody is promised an answer on it (CM-060). Orders and proofs are accepted at every hour.

The delivery clock starts when staff confirm. The `message` says so while the customer is asked to pay and after the proof was sent (CM-060).

## Settings reach the server

`ops/compose.production.yml` and `ops/compose.dokploy.yml` pass `MOMO_ACCOUNT_NAME`, `MOMO_ACCOUNT_NUMBER`, `MOMO_NETWORK` and `MOMO_CHECK_HOURS` to the `medusa` service. Type them in Dokploy's Environment for that service, press Deploy, then run the seed once so the store offers `pp_momo_momo`.

