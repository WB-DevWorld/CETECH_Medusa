# Staging test: delivery choices and manual MoMo

A step-by-step check on **staging only**, for CM-031 (delivery) and CM-033 (manual MoMo). It uses no real money: the MoMo account is a test one and no payment is sent. Run it after the steps under "Before you start". Each step says what passes.

## Before you start (the owner)

1. Dokploy, staging, `medusa` service, General: Branch is `staging`, Autodeploy on, Deploy pressed.
2. PR 33 merged and released to `staging` (manual MoMo). Without it, run only part A.
3. Same service, Environment: `MOMO_ACCOUNT_NAME=Staging Test Account` and `MOMO_ACCOUNT_NUMBER=0200000000` (test values, never the real account on staging), then Deploy.
4. In the `medusa` container's terminal: `cd /srv/.medusa/server && npx medusa exec ./src/scripts/seed.js`. It is safe to run again.
5. Have staging's "Matlao API" publishable key (`pk_...`) and a staging admin sign-in. Pick one published staging product in stock in "Stores - CB".

In the commands below, `$S` is staging's https address (the owner has it; it is not written in this public repository) and `$PK` is the publishable key.

## A. Delivery choices (CM-031)

`MEDUSA_URL=$S MEDUSA_PUBLISHABLE_KEY=$PK node scripts/check-delivery.mjs` does steps 3 to 5 by itself; with `FLAT=off` it checks step 6 while the old option is off.

1. **The seed's log** says it made the next-day, same-day and station options, and set the store's address to CETECH Ghana, School Junction, Ashaley Botwe. A second seed run says neither again. Pass: both true.
2. **Medusa Admin, Settings, Locations**: the CB location shows that address, and its shipping options list "Delivery" (GHS 30), "Next-day delivery in Greater Accra" (GHS 50), "Same-day delivery in Greater Accra" (GHS 80), "Outside Greater Accra, by bus" (GHS 30) and "Pick up at the store" (free). Pass: all five, with those prices.
3. **A small basket.** Make a cart in the Matlao region with the product, a Greater Accra address, then `GET $S/store/shipping-options?cart_id=<cart>` with header `x-publishable-api-key: $PK`. Pass: next-day 50, same-day 80, station 30, pickup 0, each with its description.
4. **GHS 10,000 or more.** Raise the quantity until the goods total is at least GHS 10,000 and ask again. Pass: next-day 0, same-day 0, station still 30.
5. **Drop below again.** Lower the quantity. Pass: next-day back to 50, same-day to 80.
6. **Switching the old option.** Run `ACTION=off npx medusa exec ./src/scripts/flat-delivery.js`, ask step 3 again, then `ACTION=on`. Pass: "Delivery" (GHS 30) disappears, then comes back. Leave it **on** until Matlao shows the new choices.
7. Delete the cart, or let it expire. No order is placed in part A.

## B. Manual MoMo (CM-033)

Use a basket under GHS 10,000 with pickup.

`MEDUSA_URL=$S MEDUSA_PUBLISHABLE_KEY=$PK PROOF=yes node scripts/check-momo.mjs` does steps 1 to 6 by itself: it places one pickup order and prints its number and email for steps 7 and 8. Without `PROOF=yes` it stops after step 5 and leaves the order to run out; `WAIT_EXPIRY=yes` then checks step 11. It runs only on an address with "staging" in it, or on this computer, never on production. Step 2's "authorized, not captured" and the stock are still checked in the admin.

1. **Offered.** `GET $S/store/payment-providers?region_id=<region>`. Pass: `pp_momo_momo` is listed.
2. **Place the order.** Create the payment session with `pp_momo_momo`, then complete the cart. Pass: an order comes back; in Admin its payment is **authorized, not captured**, and the product's reserved stock went up.
3. **The waiting screen's data.** `GET $S/store/momo/<order_id>?email=<the cart's email>`. Pass: `status` `awaiting_payment`, `seconds_left` about 900, `can_extend` false, the test account's name and number, and a `message` to show. With another email: 404.
4. **Extend.** Wait until `seconds_left` is 300 or less, then `POST .../extend` with `{email}`. Pass: about 15 minutes more, `extended` true; a second extend is refused.
5. **Proof refused.** `POST .../proof` without a screenshot, then with a text file as the screenshot. Pass: both refused with a message.
6. **Proof accepted.** `POST .../proof` with `{email, transaction_id: "STG123456", screenshot: <a small PNG as a data URL>}`. Pass: `status` `submitted`; the message says "within 1 hour" between 8:30 am and 4:00 pm Monday to Saturday, otherwise "by 9:30 am" with the day; the shop's alert channel got a message.
7. **Staff check.** Admin, **MoMo payments**, "To check". Pass: the order is listed, the screenshot opens.
8. **Confirm.** Press Confirm. Pass: the order's payment is **captured**, its reference is `STG123456`, and the waiting screen's data says `confirmed`.
9. **Reused ID.** Place a second order, and send proof with `STG123456` again. Pass: refused.
10. **Reject.** On that second order send proof with another ID, then Reject it with a reason. Pass: the order is **cancelled**, its stock freed, and the waiting screen shows `rejected` with the reason.
11. **Runs out.** Place a third order and send nothing. Pass: about 15 minutes later (one more for the job) it is cancelled and its stock freed.
12. **ERPNext (staging Bridge 0.21.0 or later).** Pass: only the confirmed order becomes a draft Sales Order, with the reference `STG123456`; the rejected and expired ones do not.
13. **Refund and clean up.** On the confirmed order, record a refund of its full amount with the note "staging test", then cancel the order. Pass: the payment shows refunded, the stock is back, and the staging Bridge flags the refund on its draft Sales Order.

## C. Matlao (staging.matlao.com, three-step checkout)

Matlao's checkout has three steps since 23 Dec: **Bag**, **Delivery**, **Pay** (ContentDomains PR 267). Use an invited test member and the same product. Pass when each line is true:

**Bag**
1. The bag total matches Medusa's price for the product.

**Delivery**
2. Four choices with their descriptions: same-day GHS 80, next-day GHS 50, "Outside Greater Accra, by bus" GHS 30, and pickup free at CETECH Ghana, School Junction, Ashaley Botwe. The old flat price is not shown.
3. With GHS 10,000 or more in the bag, same-day and next-day show GHS 0 and the bus stays GHS 30. Lowering the bag brings the prices back.
4. **By bus:** any town is accepted. The step asks for an "Accra bus station" (one that sends goods to the town) and a phone number for the station. The bus choice's description says the station calls with its own fare, which the customer pays the station, and that if they don't agree they are refunded and the goods come back (Matlao's delivery policy adds: in full, including the GHS 30).
5. **Same-day or next-day:** an area outside the listed ones is refused, with "Not listed? Choose pickup or a bus station above."
6. **Pickup:** the WhatsApp number is optional.
7. Going back from Pay to Delivery keeps what was typed.

**Pay**
8. "Pay with MoMo on your phone" is offered, and says a transaction ID and screenshot are needed and items are kept for 15 minutes.
9. Choosing MoMo opens the order's own page, `/shop/pay/?order=`, with the test account, the amount and the countdown. The order is **not** shown as paid.
10. Extend appears only at 5 minutes or fewer, and works once.
11. Both the transaction ID and the screenshot are required for "I have made payment". Signing in again in the middle keeps the form filled.
12. After proof, the page says it is being checked. After Confirm in Medusa Admin: paid, with one "Payment received" notice. After Reject: cancelled, with the reason. After the time runs out: cancelled, and the items are back in the bag.
13. Paystack still works for a second order. Use a test card on the test key only.

Record the date, the build, and pass or fail for each step in NEXT-ACTIONS.md.
