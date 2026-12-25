# Staff guide: orders, sending and refunds

For the people who pack and send shop orders in Medusa Admin. Button names were read in Medusa 2.24.0; the server runs 2.24.3, a small update. MoMo checks and delivery cut-offs are in [STAFF-GUIDE-MOMO-AND-DELIVERY.md](STAFF-GUIDE-MOMO-AND-DELIVERY.md).

Written 23 Dec 2026 from Medusa's own screens and code. Not yet tried by staff.

## 1. Which orders to work on

Open **Orders**. Pack an order only when its payment says **Captured**. "Authorized", "Awaiting" or "Not paid" means no money has been confirmed: do not send it.

Each order also becomes a draft Sales Order in ERPNext within about an hour. The stock count is ERPNext's. With Bridge 0.22.0 or newer, the Sales Order's Delivery Date is the promised day. With an older Bridge it is not: read the delivery choice on the Medusa order, and use the cut-off times in the MoMo and delivery guide.

## 2. Packing and sending

1. Open the order. Check the items, the delivery choice, the name, phone and address.
2. Under **Unfulfilled Items**, choose **Fulfill items**, pick the Consolidated Businesses store, and **Create Fulfillment**.
3. When it leaves: **Mark as shipped**. For pickup: **Mark as picked up** when the customer has it.
4. When it arrives: **Mark as delivered**.

**Send all pieces of one product together.** If you fulfil only some of them, Medusa can refuse with "Not enough stock available", because the rest of the stock is promised to orders ([issue 59](https://github.com/WB-DevWorld/CETECH_Medusa/issues/59)). Then wait until all pieces can leave, or ask the Medusa team. Don't raise the stock figure to get past it: the shop could sell pieces that aren't there.

Agree with the ERPNext team first who marks an order as sent. If the Bridge sends the fulfilment from ERPNext, do not also make one by hand.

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

The alert channel says so. Find the payment in the Paystack dashboard. Tell the owner: either the order is finished by hand, or the payment is refunded **in the Paystack dashboard**, because Medusa has no order to refund. In CETECH's own shop the page itself asks such a customer to contact us with the reference on the payment receipt, so you may hear from them before the alert comes. Search the Paystack dashboard for that reference.

## 5. Never

- **Never make, change or switch off a promotion** until the owner says the repair is live (issue 78). A customer who pays just as a promotion ends or runs out would get no order.
- Never type products, prices or stock into Medusa: they come from ERPNext and the next run overwrites them. **One exception, only while production runs a Bridge older than 0.22.0:** when a product is taken off the PIM's list, that Bridge does not take it off sale (0.22.0 does, at its next round). Open the product in Medusa and set its status to **Draft**.
- Never share a login. Every admin can do everything.
- Never send customer details, keys or screenshots to a public place.
