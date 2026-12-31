# Staff guide: manual MoMo payments and delivery choices

For the people who check payments and send orders. It adds to the general staff guide ([STAFF-GUIDE-ORDERS.md](STAFF-GUIDE-ORDERS.md): packing, sending and refunding an order). Manual MoMo (CM-033, [MANUAL-MOMO.md](MANUAL-MOMO.md)) applies once it is merged and switched on; the delivery choices (CM-031) are merged.

Times are Ghana time. Checking hours: **8:30 am to 5:00 pm, Monday to Saturday.**

## 1. Checking a MoMo payment

A shopper who picks "Pay with MoMo on your phone" has 15 minutes (plus one 15-minute extension) to send the money and press "I have made payment" with the **transaction ID** and a **screenshot**. Each proof is posted to the shop's alert channel, with the time and a link that opens that payment. Until they send proof, the shopper can also cancel the order: it then shows as Rejected, with "The customer cancelled this order before paying."

During checking hours, look at least every 30 minutes. The shopper was promised a check within 1 hour if they sent proof by 4:00 pm, otherwise by 9:30 am on the next checking day.

1. In Medusa Admin, open **To do** and press **Check this payment** (or open **MoMo payments**). One payment opens at a time, the oldest first, with the screenshot beside the facts.
2. Look at the screenshot. Then open the **MoMo account's own statement** (the MoMo app, USSD, or the merchant portal). Never trust the screenshot alone: it can be edited.
3. Find the payment on the statement. All four must match:
   - the **transaction ID**;
   - the **amount**, exactly the order total in the list (not less);
   - it arrived **into our account**, after the order was placed;
   - it has **not been used** for another order (Medusa confirms only one order with an ID, but check the date too).
4. All match: tick the two lines and press **Confirm: the order is paid**. The next payment opens by itself. The order becomes paid, and the transaction ID is kept as the payment reference. ERPNext picks it up at its next read (up to an hour).
5. Anything does not match: press **Something is wrong**, choose a reason or write your own, for example "The amount received was GHS 200, not GHS 250", then **Reject and cancel the order**. The shopper reads your words. The order is cancelled and its stock goes back on sale.

**Always confirm here**, not with "Capture payment" on the order: only Confirm records the transaction ID. If someone does capture it on the order, Medusa keeps the order and shows it as confirmed.

**"Same ID as order #..."** in red means that two orders gave the same transaction ID. One payment pays for one order. Look in the statement at who sent the money, how much and when, and call both shoppers if it is not clear. Confirm the order it belongs to, then reject the other. If the wrong one was confirmed, cancel that order first; then the right one can be confirmed.

**A message that a MoMo order holds the last pieces of a product** means that nobody else can buy that product until the order is paid, rejected or runs out. Look at that order first.

**Not sure?** Don't reject yet. Call or WhatsApp the shopper with the order number. If the money comes in less than the total, reject it and send the money back (section 3).

## 2. Holds that run out

An order with no proof when its time runs out is cancelled by itself, and its stock is freed. If money arrives later for a cancelled order, call the shopper. If the stock is still there, place the order again for them in Medusa Admin; otherwise send the money back (section 3).

## 3. Refunding a MoMo payment

Medusa cannot send MoMo money. A refund is two steps, always in this order:

1. **Send the money** from the MoMo account to the number that paid, and note the new transaction ID.
2. **Record it** in Medusa Admin: open the order, **Refund**, the amount, and put "MoMo sent by hand, transaction ID …" in the note.

A refund after ERPNext made the Sales Order is flagged in ERPNext for a person to finish (credit note).

Paystack payments (card and Paystack's own Mobile Money) are refunded from Medusa Admin directly. Paystack sends the money.

## 4. Delivery choices and the cut-offs you apply

Medusa offers same-day only while it can still arrive today (CM-060). A shopper may choose it in time and pay later, and a MoMo payment counts from your confirmation, so **staff still apply the cut-offs** when they send the order. Orders and payments are taken at every hour of every day:

| Choice | Price | Your rule |
|---|---|---|
| Same-day, Greater Accra | GHS 80, free from GHS 10,000 | Paid before **3:00 pm**: send today. Later: next working day. A **free** same-day order goes today only if paid before **1:00 pm**. |
| Next-day, Greater Accra | GHS 50, free from GHS 10,000 | Paid by **5:00 pm**: next working day. Later: one working day after that, but on a **Saturday** still Monday. |
| Outside Greater Accra, by bus | GHS 30 | Take it to the Accra station the shopper chose. The station calls them with its fare, which they pay the station. If they don't agree with the station, bring the goods back and **refund in full, including the GHS 30** (section 3 for MoMo). |
| Pick up | Free | Confirm on WhatsApp when it is ready, and say exactly which store or warehouse (usually CETECH Ghana, School Junction, Ashaley Botwe). Closed Sundays. Kept 14 days with a reminder; not collected by then, cancel and refund in full. |

**CETECH's own shop only, once it is switched on (CM-040):** "Delivery in Greater Accra from …, paid to the rider". The order has GHS 0 for delivery because the customer pays the rider, not us. The goods are already paid. Before the order leaves, tell the customer the rider's price. If they don't agree, offer pickup, or cancel and refund the goods. Never collect the rider's money through the order. Matlao does not have this choice.

"Paid" means confirmed: for MoMo, the time you pressed Confirm, not when the order was placed.

**Working days are Monday to Saturday.** We don't deliver on Sundays or on the company's holidays. A next-day order paid on Friday after 5:00 pm, on Saturday at any time, or on Sunday by 5:00 pm goes on Monday; paid on Sunday after 5:00 pm, it goes on Tuesday. A same-day order paid on a Sunday goes on Monday. Before you set a holiday to "deliveries available: yes" in Medusa, ask the ERPNext admins: when ERPNext closes that day, ERPNext counts the order for the next working day all the same. Once ERPNext sends its delivery days to Medusa (CM-064), the page Settings, Delivery holidays shows them above your list, and they decide: your list can then only close more days.

The old "Delivery" at GHS 30 stays on until the Matlao shop shows the new choices. If an order still uses it, treat it as next-day in Greater Accra.

Medusa refuses a Greater Accra choice when the address names another region (CM-044), but Matlao's orders carry no region, so keep looking. If a shopper picks a Greater Accra choice for an address outside Greater Accra, call them before sending: offer the bus option and refund the difference, or cancel and refund.

**Matlao's delivery policy is in force from 26 December** (ContentDomains `docs/legal/matlao/shop-delivery.md`). It is what customers were promised, so follow it when this guide says less. In short:
- a full refund for any reason before the order is sent;
- a full refund, delivery included, if the order is late and not yet delivered;
- the delivery fee refunded if the order arrives 3 days late or more and the customer keeps it;
- no cash on delivery, and the customer never owes the rider anything.

### Public holidays

In Admin, open **Settings, Delivery holidays**. Each selling company has its own list.

1. Add the day, its name, and whether you deliver that day.
2. "No" works like a Sunday: the shops promise no delivery that day, and orders go on the next delivery day. If nobody has chosen, it counts as "No".
3. Add each holiday at least a week ahead, and add it again every year. Sundays need no entry.

A change counts for new orders only. Orders already made keep the day they were promised, so tell those customers yourself if you close at short notice.

## 5. Who to tell

- A payment you cannot match, or a shopper who disputes a rejection: the owner.
- An order that is paid but missing in ERPNext after two hours: the ERPNext team.
- Anything the shopper sees wrongly on the Matlao shop: the Matlao team.
