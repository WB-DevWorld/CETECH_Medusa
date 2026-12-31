# The whole journey: from a customer's wish to the money in the books

Every stage of the owner's product and sales cycle, across all systems: who does it, in which system, what comes out, and how far it really works. The intention is the owner's workflow document of 26 Dec 2026 (private). The state is from CETECH-ERPNext's [product cycle page](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/status/PRODUCT_CYCLE.md) and our own checks, read 31 Dec 2026.

**State words here:** *Walked* = done from start to end on a practice system with made-up goods. *Staging* = seen working there. *Live* = used by real staff or customers. *Off* = built, not switched on. **No stage has been done by real staff without help**, and no order from a Medusa shop has reached production ERPNext.

## In one picture

```mermaid
flowchart TD
  A["A. A customer asks,<br/>or stock runs low"] --> A1{"Is it in stock?"}
  A1 -- yes --> SELL["Sell or reserve"]
  A1 -- no --> B["B. Request, quotations, order<br/>or a market purchase"]
  B --> B2["Receive, count, check"]
  B2 --> B3{"Good, and complete?"}
  B3 -- "damaged, short" --> B4["Damaged goods store,<br/>supplier told"]
  B3 -- yes --> C["C. PIM steps 1 and 2:<br/>photos, facts, units, prices, company code"]
  C --> C2{"Code, price and<br/>stock item ready?"}
  C2 -- yes --> TILL["Can be sold at the till"]
  C2 --> D["D. PIM steps 3 and 4, for each shop:<br/>words, 10 search phrases, delivery, pictures"]
  D --> D2{"A second person<br/>approves?"}
  D2 -- no --> D
  D2 -- yes --> E["E. Bridge sends to that shop"]
  E --> E2{"Delivery set up<br/>for this shop?"}
  E2 -- no --> E3["Held, and says why"]
  E2 -- yes --> F["F. On sale in the shop"]
  F --> G["G. Order placed and paid"]
  G --> H["H. Packed, delivered or collected"]
  H --> I["I. Invoice, payment, settlement, reports"]
  H -- "comes back" --> R["Return, refund, credit note"] --> I
  I --> A
```

## A. Customer requests

| Stage | Starts when | Who | System | Comes out | Rule, exception | State |
|---|---|---|---|---|---|---|
| A1 Ask in the shop | Customer wants something not there | Sales person, of the selling company | ERPNext, customer request | One request with name, phone, quantity | The same product already asked for: added to it, not doubled | Walked. In the version for production |
| A2 Ask online | Customer presses "ask for it" | Customer, through the shop | Shop → Bridge's door | The same record | Name only with consent; can be erased | Bridge's side walked. Built in CETECH's new shop and off, except in one test shop on staging, where one test request reached ERPNext on 26 Dec |
| A3 Stock runs low | Below the re-order level | Nobody; ERPNext each night | ERPNext Material Request | A draft request | Somebody has to fill in the levels | Script rehearsed. No levels set (**UNKNOWN** on production) |
| A4 Tell the customer | Goods stand on the shelf | Sales person | Bridge's page | A call | Broken pieces don't count as arrived | Walked. No automatic message |

## B. Buying and receiving

| Stage | Starts when | Who | System | Comes out | Rule, exception | State |
|---|---|---|---|---|---|---|
| B1 Compare offers | Request approved | Buyer | ERPNext | Quotations, one chosen | | Walked |
| B2 Order | Offer chosen | Buyer; approver | Purchase Order | Order to the supplier | Who may approve what amount: **not decided** | Walked |
| B3 Buy at the market | Urgent or small | Buyer with cash | Guided page | Receipt and bill in one | The request must stop counting it as coming | Walked, released 31 Dec |
| B4 Receive | Goods arrive | Storekeeper | Purchase Receipt | Goods in "to check" or on the shelf | Short, damaged or wrong goods go to their own store | Walked |
| B5 Units | At receiving | Storekeeper | Item's units | Piece, pack, carton, pallet with their numbers | A pack and its pieces share one stock | Walked. Packs to Medusa are off |
| B6 Cost | Bill arrives | Accounts | Landed cost | True cost for the price rule | An estimate can be marked as such | Walked. Real costs are missing for most goods |

## C. Making the product known (PIM steps 1 and 2)

| Stage | Who | Comes out | Rule, exception | State |
|---|---|---|---|---|
| C1 Photos and documents | Whoever unpacks | Photos of the goods and of every selling unit; a session that can wait | One photo is enough to begin | Walked, on staging |
| C2 Read the pack | AI, or a person | Suggested facts, each with its source | **A person confirms** before it becomes the source text | AI is off; by hand works |
| C3 Same product already there? | Editor | One product, never two | Barcode and name are compared | Walked |
| C4 General details | Editor | Kind, versions, size, weight, units, tax | 157 kinds say which questions matter | Walked |
| C5 Codes | The system | Product code, and a code for each selling company | Not typed by hand. Code of its own for each company: built, off in shops | Walked |
| C6 Price | Manager, accounts | Retail, quantity, wholesale | Floor from cost: do nothing, warn or refuse. Above the last quantity step, wholesale customers only | Built. Working prices out from cost is off; what happens below the floor is a setting (**UNKNOWN** on production) |
| C7 Ready for the till | The system | Yes or no, with the reason | Needs stock item, price, code | Walked |

## D. Making it ready for each shop (PIM steps 3 and 4)

| Stage | Who | Comes out | Rule, exception | State |
|---|---|---|---|---|
| D1 Choose shop, market, language | Editor | A task for that place | Repeated for each shop; can start as a copy | Walked |
| D2 Search phrases and words | Editor, or AI | At least ten long phrases; title, short and full text | Advice when two shops have the same words | Walked by hand. AI off |
| D3 Delivery for this shop | Manager | Set-up named and checked | Product can say "pick-up only" or "ask first" | Built, hold switched off |
| D4 Pictures | Editor | Which picture each shop shows; refined copies | AI refinement keeps the original, one picture can be redone | Choosing works; refinement off and never tried with a real provider |
| D5 Check | A second person | Approved, or back with the step named | Nobody approves their own work | Walked. Production has too few approvers |

## E. The Bridge

| Stage | Who | Comes out | If it fails | State |
|---|---|---|---|---|
| E1 Check before sending | Bridge | Sent, or held with the reason | No delivery set-up, not allowed in the shop, no price | Walked |
| E2 Send | Bridge | Product, price, stock in the shop. In Medusa a draft | Five tries over about five hours, then a person | Live at WooCommerce through a checked program; Medusa on staging |
| E3 Publish in Medusa | A person | Visible to customers | Without this step nothing is for sale | Staging |
| E4 Change or stop | Bridge | New price or text; a stop goes at once | A stop needs no price or approval | Walked |
| E5 Compare each day | Bridge | List of differences | A person decides | Walked |

## F. Customer in the shop

| Stage | Matlao and CETECH's new shop | WooCommerce shop | State |
|---|---|---|---|
| F1 Find | Shop's own lists; search in Medusa's names and texts | WooCommerce, Google | Staging; WooCommerce live |
| F2 Say where | Region decides the choices shown | Before browsing, on the product or at checkout | Medusa's at checkout only |
| F3 Basket | Checked for shop, stock, smallest amount and seller | WooCommerce | Staging |
| F4 Delivery choice | Only what is possible now, with the promised day | Delivery Engine | Staging; plugin being set up live |
| F5 Without an account | New shop: yes, account afterwards. Matlao: members only | Yes | Staging |

## G. Order and payment

```mermaid
sequenceDiagram
  participant C as Customer
  participant S as Shop
  participant M as Medusa
  participant P as Paystack or staff
  participant B as Bridge
  participant E as ERPNext
  C->>S: basket, address, delivery
  S->>M: start payment
  M->>M: price, stock, seller and delivery checked again
  alt something changed
    M-->>S: refused once, with the reason
  else fine
    M->>P: exact amount
    C->>P: pays
    P-->>M: confirmed
    M->>M: order made, stock held
    B->>M: reads the order (hourly)
    B->>E: draft Sales Order and draft payment
    Note over E: a person submits, or by itself (off)
  end
```

| Exception | What happens | Who acts |
|---|---|---|
| Card declined, tries again | The same page can still make the order | Nobody |
| Paid, but the last piece is gone | No order; found within 35 minutes | Staff refund at Paystack |
| Mobile Money without proof | Cancelled after 15 minutes (once 30), goods free again | Nobody |
| Mobile Money proof is wrong | Staff reject with a reason | Staff |
| Two sellers in one basket | One payment; an order for each company in ERPNext after a person's word | Accounts. Off |
| Order differs from ERPNext's sum | Stays on the incoming list | Sales |

State: walked with a pretend Paystack; on staging one order went the whole way as a draft (24 Dec). **No real payment, and no refund of one, has ever been made.**

## H. Packing, delivery, coming back

```mermaid
flowchart TD
  O["Sales Order submitted"] --> P["Pick and pack"]
  P --> Q{"How does it go?"}
  Q -- "own rider" --> R1["Dispatch board, OFF"]
  Q -- "bus station, courier" --> R2["Delivery Note, station named"]
  Q -- "customer collects" --> R3["Ready to collect, last day"]
  R1 --> D{"Arrived?"}
  R2 --> D
  R3 --> D
  D -- yes --> K["Delivered or collected"]
  D -- "no" --> F["Second try or back to the shop"]
  K --> X{"Customer comes back?"}
  X -- "wants to return" --> T["Checked: rule of that shop, state of the goods"]
  T -- accepted --> U["Goods in quarantine, then shelf or damaged"]
  U --> V["A person refunds at the shop's payment"]
  V --> W["Credit note in ERPNext"]
  T -- refused --> K
```

| Stage | Who | Rule | State |
|---|---|---|---|
| H1 Pick, pack | Storekeeper | Only paid orders. Part of an order may go first | Walked |
| H2 Sent | Storekeeper submits the Delivery Note | The shop learns it through the Bridge | Walked. Never on Medusa's staging |
| H3 Rider, cash at the door | Rider | Money handed in is counted | Built, off, needs the version after 0.37 |
| H4 Failed delivery | Dispatcher | A new try is a new trip | Walked on 27 Dec |
| H5 Return, exchange, warranty | Sales, storekeeper | Each shop's own rule: Matlao's policy, the new shop's 14 days (CM-042) | **In ERPNext: built, released 31 Dec, not on production.** In the shops: the customer writes or calls; no form |
| H6 Refund | A person at the shop's payment system | Mobile Money: send the money first, then record it | By hand, by the [staff guide](../handover/STAFF-GUIDE-ORDERS.md). Never done with real money |
| H7 Tell the customer | The shop | Every step has a message | Matlao: notices and email. New shop: built, off. WooCommerce: its own emails |

## I. Books and oversight

| Stage | Who | Comes out | State |
|---|---|---|---|
| I1 Invoice and payment | Accounts | Invoice, payment booked to the right company | Walked. An order in parts booked the fee twice before Bridge 0.30 (repaired) |
| I2 Settle the suppliers | Accounts, weekly | Statement for each supplying company, less commission | Rehearsed |
| I3 Compare with Paystack | Accounts | Every payment has an order | Medusa's own check runs; the Bridge's look-up is off; a monthly comparison with Paystack's payouts is written nowhere |
| I4 Tax | Accountant | VAT, NHIL, GETFund for each company | Lines are booked. **Tax-authority invoices are not connected** |
| I5 Look at the business | The owner, managers | Sales by company, shop, product | ERPNext's reports; DataPlane is being built |

## Who owns each handover

| From | To | Handed over | The one who receives says "I have it" by |
|---|---|---|---|
| Customer | Sales | A wish | Making the request |
| Sales | Buyer | Approved request | Ordering |
| Supplier | Storekeeper | Goods | Submitting the receipt |
| Storekeeper | Editor | Photos and goods on the shelf | Opening the product |
| Editor | Reviewer | A product sent for review | Approving or sending it back |
| Reviewer | Bridge | Ready for the shops | The shop's answer, shown for each shop |
| Bridge | Shop staff | A draft product (Medusa) | Publishing it. **Nobody is told automatically** |
| Shop | Sales, accounts | A paid order | Submitting the drafts |
| Sales | Storekeeper | Something to pack | Submitting the Delivery Note |
| Storekeeper | Rider, bus, customer | A parcel | Delivered or collected |
| Customer | Sales | Something comes back | Writing it on the order |
| Accounts | Supplying company | The week's money | The statement |
