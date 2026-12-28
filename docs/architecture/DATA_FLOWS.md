# Data flows

How facts move, who confirms each one, and what happens when a step fails. The parts themselves are in [ARCHITECTURE.md](../handover/ARCHITECTURE.md). Checked against the code on 24 Dec 2026.

## 1. A product reaches a shop

```mermaid
sequenceDiagram
  participant PIM as PIM and ERPNext
  participant B as Commerce Bridge
  participant M as Medusa
  participant S as Shop
  PIM->>B: product, price, stock, allowed shops
  B->>M: product as a draft, variants, price, channels, company, owner
  M->>M: company-tax-rules puts it on its company's tax lines
  B->>M: stock level at the company's location
  Note over M: a person publishes it in Medusa Admin
  S->>M: list products with the shop's key
  M-->>S: only this channel's published products
```

If a product is missing from a shop, look in this order: published, in the channel, priced in cedis, in stock at a location linked to the channel.

## 2. Paying with Paystack

```mermaid
sequenceDiagram
  participant S as Shop
  participant M as Medusa
  participant P as Paystack
  S->>M: basket, address, delivery option
  Note over M: channel guard refuses what this shop may not sell
  S->>M: start a Paystack session
  M->>P: exact amount, currency, this shop's return page
  S->>P: shopper pays on Paystack's page
  P-->>S: back to the shop's return page
  S->>M: complete the basket
  M->>P: verify
  alt amount and currency match
    M-->>S: order, paid; stock reserved
  else not paid or different
    M-->>S: refused, no order
  end
  P->>M: signed webhook, finishes it if the browser never returned
```

**When it fails:** a payment without an order after 20 minutes is found by `paystack-reconcile` (every 15 minutes, last 48 hours) and alerted. It never makes an order or a refund by itself; a person decides ([staff guide](../handover/STAFF-GUIDE-ORDERS.md)).

Medusa writes an order in steps, and a kill between two of them leaves a piece of it. `lone-orders` finds those within about 20 minutes and alerts ([staff guide](../handover/STAFF-GUIDE-ORDERS.md#5-an-order-that-was-cut-short)). A normal stop waits for them (CM-055).

## 3. Paying by manual Mobile Money

The order exists **before** the money (CM-033). `authorized` means waiting; only `captured` means paid.

```mermaid
sequenceDiagram
  participant S as Shopper
  participant M as Medusa
  participant T as Staff
  S->>M: place the order
  M->>M: momo-hold starts 15 minutes
  S->>S: sends money from their phone
  S->>M: transaction ID and screenshot
  M->>T: alert "to check", no customer details
  T->>T: looks in the MoMo account's own statement
  alt money is there
    T->>M: Confirm: payment captured
  else
    T->>M: Reject with a reason: order cancelled, stock freed
  end
  Note over M: no proof in time: momo-expire cancels (runs every minute)
```

## 4. An order reaches ERPNext, and its delivery comes back

```mermaid
sequenceDiagram
  participant M as Medusa
  participant B as Commerce Bridge
  participant E as ERPNext
  M-->>B: signed message (switched off today)
  B->>M: hourly read of paid orders
  B->>E: draft Sales Order and draft Payment Entry
  Note over E: a person submits them
  E->>B: Delivery Note submitted
  B->>M: fulfilment
```

The names on the Sales Order come from the stock location's metadata ([DATABASE_DESIGN.md](DATABASE_DESIGN.md#information-kept-in-metadata)).

## 5. Tax

ERPNext is the only source. The Bridge sets each company's lines with `POST /admin/bridge/tax-lines`. Prices already include tax, so the lines explain the price and never change it. Each tax is rounded once for each order, and net is the total less the taxes ([GHANA-TAX.md](../handover/GHANA-TAX.md)).

Delivery days and hours go the same way, with `POST /admin/bridge/delivery-settings` (CM-064). They change the choices shown and the day promised, never whether somebody can buy.

## 6. A customer signs in to our own shop

The person signs in at AccessLobby. The shop's **server** signs a one-minute note naming that person. Medusa checks it with the shop's public key and gives its usual customer token. The AccessLobby ID is the identity, never the email (CM-036).

## 7. A Matlao plan

Matlao asks for one exact amount for one invoice. Medusa takes it through Paystack, sends a signed message, and Matlao reads the result back before it starts the plan (CM-032).

## Who confirms what

| Fact | Confirmed by | Never by |
|---|---|---|
| Money arrived (Paystack) | Paystack's own answer to Medusa | The shopper's browser |
| Money arrived (manual MoMo) | Staff, from the account's statement | The screenshot |
| Something may be sold in a shop | The PIM, through the Bridge | The shop |
| Stock on hand | ERPNext | Medusa |
| Goods left the store | ERPNext's Delivery Note | A shop's screen |
| Who a customer is | AccessLobby, through the shop's signature | An email address |
| Tax rates | ERPNext | Medusa |

## Personal data on the way

| Data | Where it is kept | Goes to |
|---|---|---|
| Name, email, phone, address | Medusa's cart, order and customer tables, and dumps for 30 days | Staff; the Bridge when it reads the order; Paystack gets the email |
| Mobile Money screenshot and transaction ID | `momo_payment` | Staff; the ID to ERPNext |
| Card details | **Never here.** They are typed on Paystack's page | Paystack |
| AccessLobby ID | Medusa's sign-in record | |

What this means for the law is in [SECURITY.md](../../SECURITY.md#personal-data).
