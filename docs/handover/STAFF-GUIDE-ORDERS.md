# Staff guide: orders, sending and refunds

For the people who pack and send shop orders in Medusa Admin. Button names were read in Medusa 2.24.0; the server runs 2.24.3, a small update. MoMo checks and delivery cut-offs are in [STAFF-GUIDE-MOMO-AND-DELIVERY.md](STAFF-GUIDE-MOMO-AND-DELIVERY.md).

Written 23 Dec 2026 from Medusa's own screens and code. Not yet tried by staff.

## 1. Which orders to work on

Open **Orders**. Pack an order only when its payment says **Captured**. "Authorized", "Awaiting" or "Not paid" means no money has been confirmed: do not send it.

Each order also becomes a draft Sales Order in ERPNext within about an hour. The stock count is ERPNext's. With Bridge 0.22.0 or newer, the Sales Order's Delivery Date is the promised day. With an older Bridge it is not: read the delivery choice on the Medusa order, and use the cut-off times in the MoMo and delivery guide.

**Two orders from one customer, one paid and one with no payment at all:** cancel the unpaid one, because it keeps its pieces off sale ([issue 93](https://github.com/WB-DevWorld/CETECH_Medusa/issues/93)). **Never cancel an order that waits for Mobile Money.** If you are not sure which it is, ask first.

## 2. Packing and sending

Agreed on 25 Dec with the ERPNext and Bridge team and the Delivery Engine team ([issue 285](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/issues/285#issuecomment-8079101663), and [way B](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/issues/285#issuecomment-8079495864)). Read in the code of both sides, not tried on production yet.

**First see which way applies. Never use both ways for one order.**

| What you see | What to do |
|---|---|
| Medusa already shows a fulfilment on the order | It is packed. Do not make another one; only mark it (way A, step 4) |
| The shop's order number is in ERPNext | Way A |
| It is not in ERPNext | **Do not pack it yet.** Send its number to the ERPNext team. If they make its draft Sales Order, it is way A. Way B only when they say so: reading orders is off, or their store app does not show the order. An order placed before reading was switched on does not come to ERPNext by itself later |

In both ways, first open the order in Medusa. Check that the payment says **Captured**, then the items, the delivery choice, the name, phone and address.

### Way A: the order is in ERPNext

1. **ERPNext:** submit the Sales Order. This keeps the pieces for this customer.
2. Pack the goods. **Do not make a fulfilment in Medusa Admin.**
3. **ERPNext:** submit the Delivery Note when the goods leave. For a pickup: when they are packed and set aside for the customer. The Bridge then makes the fulfilment in Medusa, normally within minutes.
4. **Medusa Admin:** on that fulfilment, **Mark as shipped**, and **Mark as delivered** when it arrives. For a pickup: **Mark as picked up** when the customer has it.

### Way B: only when the ERPNext team has said so

1. **Medusa Admin:** under **Unfulfilled Items**, choose **Fulfill items**, pick the Consolidated Businesses store, and **Create Fulfillment**.
2. Mark it as in way A, step 4.
3. Give the order number to the ERPNext team **as soon as the order is packed**, not at the end of the day. They make its Sales Order and Delivery Note by hand. Until then ERPNext still counts the pieces, and its next stock figure can put them back on sale. That Delivery Note makes no second fulfilment in Medusa.

If an order that ERPNext had read by itself was packed in Medusa and also got a Delivery Note, add nothing more in Medusa and tell the ERPNext team the order number.

### Know this first

Tried from payment to refund by the Delivery Engine team on 25 Dec ([issue 52](https://github.com/WB-DevWorld/CETECH_Medusa/issues/52#issuecomment-8078426046)):

- **Check for "Captured" before you pack.** Medusa also lets you pack an order that is not paid.
- **Packing can't be undone once the order is marked as shipped.** Before that, cancelling the fulfilment frees the stock again. In way A, a person corrects ERPNext too.
- **Bus to a station:** press **Mark as shipped** only after the customer has agreed to the station's fare. If they refuse after that, it takes a return and a separate refund.

## 3. Refunding a Paystack payment

**Which returns are accepted** (approved by the owner for the Matlao shop, 23 Dec): 14 days for a change of mind, hair only if unopened. Wrong, faulty or late items are covered even when opened. The Matlao shop's returns page is the full rule; if this differs from it, the page is right.

CETECH's own shop has a different, temporary rule (CM-042 in [DECISION-REGISTER.md](DECISION-REGISTER.md)): 14 days, unused and in the original packaging, and the cost of sending it back is taken off the refund. What happens with faulty or wrong goods is not decided there yet: ask the owner before you refuse one.

**Deadlines promised to customers** (from the same policy pages, which start on 26 Dec):

| What | By when |
|---|---|
| Check a returned item, with photos, and tell the customer the result | 5 working days after it arrives |
| Send the refund, MoMo by hand included | 2 working days after it is approved |
| Refund an item that sold out after payment | 7 days |
| Decide a dispute or a missing parcel | 10 working days after you have what you asked for |

**Part of the money, or goods that were already sent:** open the order, **Payments**, the payment's menu, **Refund**. Type the amount and a note. Paystack sends the money back to the card or wallet that paid.

**The whole order, nothing sent yet:** cancel the order. **Cancelling a paid order refunds everything not yet refunded** and puts the stock back on sale. Do not refund it as well.

- An order with a live fulfilment can't be cancelled. Cancel the fulfilment first, if the goods are still here.
- A refund can't be undone. Read the amount twice.
- If the refund shows an error, do not press it again. Look for the refund in the Paystack dashboard first.
- If the order already has a Sales Order in ERPNext, a person must correct that too: the Bridge makes no correction itself. From 0.22.0 it marks the order as needing a person when Medusa refunds part of it; an older one says nothing. The Bridge's own staff guide gives the steps for each stage.

**MoMo sent by hand is different.** Medusa records the refund but moves no money, and cancelling a confirmed MoMo order also only *records* it. Send the money first (the MoMo guide, section 3).

## 4. Paid, but no order

The alert channel says so. Find the payment in the Paystack dashboard. Tell the owner: either the order is finished by hand, or the payment is refunded **in the Paystack dashboard**, because Medusa has no order to refund.

## 5. Never

- **Never make, change or switch off a promotion** until the owner says the repair is live (issue 78). A customer who pays just as a promotion ends or runs out would get no order.
- Never type products, prices or stock into Medusa: they come from ERPNext and the next run overwrites them. **One exception, only while production runs a Bridge older than 0.22.0:** when a product is taken off the PIM's list, that Bridge does not take it off sale (0.22.0 does, at its next round). Open the product in Medusa and set its status to **Draft**.
- Never share a login. Every admin can do everything.
- Never send customer details, keys or screenshots to a public place.
