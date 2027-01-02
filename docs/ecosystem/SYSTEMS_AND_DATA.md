# The systems: what each one is for, what it owns, how they connect

The whole technology on one page. Read from each team's code and documents on 31 Dec 2026 ([which versions](../../PROJECT_AUDIT_STATUS.md#what-was-read)). The borders between ERPNext, the PIM, the Bridge and the shops are decided in [CETECH-ERPNext's ARCHITECTURE.md](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/ARCHITECTURE.md), part 4; if this page differs, that one is right. How Medusa is built inside is in [our own architecture](../handover/ARCHITECTURE.md).

## The picture

```mermaid
flowchart TB
  subgraph Truth["Truth of the business"]
    ERP["ERPNext<br/>goods, stock, prices, tax, books, till"]
    PIM["PIM<br/>product facts, words, pictures"]
    BR["Commerce Bridge<br/>sends and reads, keeps differences"]
    PIM --- ERP
    PIM --> BR
    ERP <--> BR
  end
  subgraph Engines["Selling engines"]
    MED["Medusa<br/>basket, hold, payment, online order"]
    WOO["WooCommerce shops<br/>+ Delivery Engine plugin"]
  end
  subgraph Shops["What customers see"]
    MAT["Matlao"]
    NEW["CETECH's new shop"]
  end
  BR <--> MED
  BR <--> WOO
  MAT <--> MED
  NEW <--> MED
  AL["AccessLobby<br/>sign-in"] --> MAT
  AL --> NEW
  AL -. "staff, on staging" .-> ERP
  PS["Paystack"] <--> MED
  PS <--> WOO
  PS -. "look-up, off" .-> BR
  DP["DataPlane<br/>figures and analysis"] -. "reads" .-> WOO
  HQ["Delivery HQ<br/>PLANNED"] -. "later" .-> MED
  HQ -. "later" .-> WOO
```

PIM and Bridge are two apps inside the ERPNext site: one database, one release. Medusa, Matlao, AccessLobby and the new shop are programs and databases of their own.

## Each system

| System, repository | Business purpose | Used by | Owns | Reads from others | Sign-in or key | State, 31 Dec 2026 | Limits and dependencies |
|---|---|---|---|---|---|---|---|
| **ERPNext** ([CETECH-ERPNext](https://github.com/WB-DevWorld/CETECH-ERPNext)) | Runs the companies: buying, stock, selling, accounts, till | All shop staff | Items beyond identity, stock, price lists, tax, documents, books | Product identity from the PIM | Staff passwords; AccessLobby on staging | Production, four servers; till in use | One release for ERPNext, PIM and Bridge together. No outgoing email on production |
| **PIM** ([cetech_pim](https://github.com/WB-DevWorld/cetech_pim)) | Prepares a product once and then for each shop | Editors, reviewers | Product facts, words, pictures, codes, where it may be sold; the lowest-price rule | Costs from ERPNext | ERPNext's | 0.44.0 on production since 31 Dec, 20:01; 0.45.0 built, not on staging yet (2 Jan) | AI, picture refinement and picture store switched off |
| **Commerce Bridge** ([cetech_commerce_bridge](https://github.com/WB-DevWorld/cetech_commerce_bridge)) | One connection to Medusa, one to WooCommerce, each for many shops | Sales, accounts, managers | Send list, incoming list, differences | Everything approved in PIM and ERPNext; orders from shops | A limited key for each shop | 0.39.0 on production since 31 Dec, 20:01; 0.40.0 built, not on staging yet (2 Jan) | Three locks before it writes: the connection is live, its key may write, sending is allowed |
| **Medusa** (this repository) | One selling engine for the shops that are not WooCommerce | Shop programs, order staff | Basket, stock hold, payment, the order as placed | Products, prices, stock, tax, delivery days from the Bridge | Shop keys; staff password, second step built and off | Three servers, no products, test key | No roles in the free Medusa: every Admin user can do everything |
| **Matlao** ([ContentDomains](https://github.com/WB-DevWorld/ContentDomains)) | A social app with a marketplace | Members, Matlao's staff | Members' posts, plans, wallet, bookings, its copy of an order | Products and orders from Medusa | AccessLobby | Live by invitation; shop not open | Reads at most 1,000 products |
| **CETECH's new shop** ([Complicated-Storefront](https://github.com/WB-DevWorld/Complicated-Storefront)) | One program for many brands | Customers, shop operators | Shop settings, pages, looks; later sellers, ledger, disputes | Catalogue, basket and orders from Medusa | AccessLobby for customers and staff | Shop on staging. Dashboard and back end on no server | Marketplace part is a design with a first piece built |
| **WooCommerce shops** | The present CETECH shop, and FLAIROC's | Customers, shop staff | Their own orders, accounts and pages | Products, prices, stock from the Bridge | WordPress | CETECH Ghana's shop is live; payments open 5 Jan | Theme and plugins of other makers |
| **Delivery Engine** ([repository](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine)) | Delivery choices, areas and prices in WooCommerce; a product of its own | Shop managers | Delivery rules of a WooCommerce shop | Order and address from WooCommerce | WordPress | Being set up on the live CETECH shop (labels and pickup done 31 Dec) | Not used by Medusa. "Delivery HQ" for all shops is planned |
| **AccessLobby** ([repository](https://github.com/WB-DevWorld/AccessLobby)) | One sign-in for all the owner's apps | Everybody | Who a person is; organisations | | Itself | In use for Matlao | Does not check that a business is who it says it is |
| **DataPlane** ([repository](https://github.com/WB-DevWorld/DataPlane)) | Business figures and analysis (owner, 27 Dec: separate from the shops) | Management | Its imported copies | Till and shop exports, search figures | AccessLobby | Being built | No connection to Medusa; the team asks first |
| **Paystack**; Mobile Money account | Takes the money | Customers, accounts | Whether money moved | | Secret key, typed by the owner | Test key at Medusa | Cedis only in Ghana. Flutterwave for dollars waits for a written yes |
| **DonLoft**, **Tool Tracker**, **POII**, **Monitoring-Stack** | Files, tools and subscriptions, project memory, server watching | Internal | Their own | | AccessLobby | Staging or being built | No part in a sale. DonLoft is meant to keep product files later |
| Older: `cetech-pwa-pos`, `cetech-erp` | A till app of its own; the first ERPNext set-up | Nobody | Nothing | | | Stopped in September and October 2026 | **HISTORICAL.** ERPNext's own till replaced the idea |

## One writer for each fact

| Fact | Written in | Who may use a copy | Never written in |
|---|---|---|---|
| Product identity, code, versions, packs | PIM (ERPNext Item made from it) | Everybody | A shop |
| Product name, description, search phrases, pictures | PIM, for each shop and language | Shops | Medusa Admin |
| Which shop may sell it | PIM. A shop can only hide | Bridge, Medusa | A shop cannot allow it |
| Supplier, purchase price, landed cost | ERPNext | PIM's price rule | Any shop |
| Selling price, quantity and trade prices | ERPNext price lists; the PIM works out and guards the floor | Medusa, WooCommerce | A shop |
| Tax rates | ERPNext, for each company | Medusa shows them | Medusa |
| Stock on hand | ERPNext | Shops, less two kept back | A shop |
| Pieces held for a basket or an online order | The shop engine | ERPNext, through the Bridge | |
| What a customer sees as available | Worked out from the two rows above | | |
| Customer's account and sign-in | AccessLobby; the shop keeps the profile | | ERPNext gets what the order needs |
| Customer in the books | ERPNext, made from the order | | |
| Delivery areas and prices | **Three places today:** Medusa's options, the Delivery Engine plugin, ERPNext's delivery set-up. [GAP-08](REQUIREMENTS_AND_GAPS.md#gaps) | | |
| Delivery days and closed days | ERPNext, for each company | Medusa, WooCommerce | |
| Names and IDs of places | The open list of the Delivery Engine team. The ID is optional and not built yet (EC-25) | Shops, ERPNext | |
| Order as placed; promotions, **in question since 31 Dec** ([GAP-22](REQUIREMENTS_AND_GAPS.md#gaps)) | Medusa or WooCommerce | Bridge, Matlao | |
| Sales order, delivery note, invoice | ERPNext | The shop shows the status | |
| Whether money arrived | Paystack, or staff for Mobile Money | Medusa, ERPNext | A browser, a screenshot |
| Payment in the books | ERPNext: draft by the Bridge, submitted by a person | | |
| Goods left, arrived, came back | ERPNext | The shop | |
| Refund of money | The shop engine and Paystack; then written in ERPNext | | |
| Shop's look, menus, pages | The shop | | |

## Integrations

Row numbers in ERPNext's list are in its [CONNECTIONS.md](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/CONNECTIONS.md). The Bridge tries a failed send again after 1, 5, 15, 60 and 240 minutes, then a person sees it.

| Id | From, to | What | When | Checked and protected by | Twice, or lost? | Watched by | State |
|---|---|---|---|---|---|---|---|
| IN-01 | PIM → Bridge → Medusa | Product, versions, words for each shop, allowed shops | After approval; hourly round | Approval by a second person; allowed list for the key | Found by our id, never made twice. Arrives as a draft, a person publishes | Daily comparison | Staging. On production the hourly round runs, nothing approved for our shops yet |
| IN-02 | ERPNext → Bridge → Medusa | Prices | Hourly | Price list; floor in the PIM | Same price is not sent again | Daily comparison | Staging. On production sending prices is off |
| IN-03 | ERPNext → Bridge → Medusa | Stock: on hand, less reserved, expired and not booked, plus Medusa's own holds, less 2 | Changed items every minute or two; all hourly | Company's own stock place | A figure, not a change, so repeating is harmless | Daily comparison | Staging. On production the round is on, with nothing to send |
| IN-04 | ERPNext → Bridge → Medusa | Tax lines; delivery days and hours | When changed, and daily | Fixed addresses | Repeating changes nothing | Bridge's page | Staging |
| IN-05 | Shop → Medusa | Basket, address, delivery, payment start | Live | Shop key reaches only its own shop; price, stock and seller checked again before payment | One basket makes one order | 5xx alerts | Staging, both shops |
| IN-06 | Medusa ↔ Paystack | Payment page, result, refund | Live; signed message as a second way | Amount and currency must match exactly | Paid without order: found within 35 minutes | `paystack-reconcile`, alert | Test key only |
| IN-07 | Customer → staff → Medusa | Mobile Money proof | 15 minutes, one extension | Staff read the account's own statement | Transaction ID used once | Alert to staff | Shopper's half tested on staging, staff's half not |
| IN-08 | Medusa → Bridge → ERPNext | Paid order: draft Sales Order and Payment Entry | Read hourly; signed message built, off | Company, warehouse and tax by the stock place | Store order number is unique; totals compared | Incoming list | Staging: one order, 24 Dec. Production off |
| IN-09 | ERPNext → Bridge → Medusa | Fulfilment, tracking, delivered | On Delivery Note | Key has the right since 28 Dec on staging | Same parcel refused twice | Differences list | Not tried on staging |
| IN-10 | Medusa → Matlao | Order state, sales tracking | Matlao reads every 10 minutes | Own key | Medusa's id | Matlao's worker | Staging |
| IN-11 | Medusa → new shop | Placed, paid, ready, sent, cancelled, refunded | Signed message | HMAC, 5 minutes | Message id | Retry line of its own | Built, off |
| IN-12 | Matlao ↔ Medusa | Plan payments, wallet top-ups | Live, checked every 5 minutes | Shared secret, exact amount | One payment for each invoice | Matlao's staff review | Built, off |
| IN-13 | AccessLobby → shop → Medusa | Who the customer is | At sign-in | Shop signs a one-minute note | | | Staging on, production off |
| IN-14 | Bridge ↔ WooCommerce | Products, prices, sale prices, stock, orders, fulfilment | Stock each minute, prices hourly, orders hourly or every 5 minutes | Read or write key; three locks | Mapping by id | Daily comparison | Production: connection exists without a key, sends nothing. First products went in by a checked program |
| IN-15 | Refund in Medusa or WooCommerce → ERPNext | The amount and the order | With the order read | **A person** decides what is booked | Credit note opened once | Order's page | Built; on ERPNext's production since 31 Dec, no real case yet |
| IN-16 | ERPNext ↔ companies | Goods between supplier and shop, commission, weekly settlement | Weekly | Scripts with a dry run | | Accounts | Rehearsed; from January |
| IN-17 | Medusa day totals → new shop | Orders, refunds, discounts of a day | On request | Secret for each shop | Read only | | Built, off |
| IN-18 | Everything → backups | Databases | On a schedule | Encrypted copy elsewhere | Restore tried for Medusa | People look at the list | On |

**Not connected:** Helpdesk tickets to an order, reviews, loyalty, referral, DataPlane to Medusa, Matlao bookings to ERPNext, and tax-authority invoices.

## What stops when something is down

```mermaid
flowchart LR
  ERPd["ERPNext down"] --> a["Tills stop.<br/>Shops go on selling with the last figures"]
  BRd["Bridge stopped"] --> b["Prices and stock grow old.<br/>Orders wait in the shop, none is lost"]
  MEDd["Medusa down"] --> c["Matlao's shop and the new shop can't sell.<br/>WooCommerce and tills go on"]
  ALd["AccessLobby down"] --> d["Nobody can sign in anew.<br/>Guests can still buy in the new shop"]
  PSd["Paystack down"] --> e["No card payments.<br/>Mobile Money by hand remains"]
```

**INFERRED** from the code and set-up; only the loss of one Medusa server was tried on real servers. Two pieces are kept back for each item, so that a till sale and a web sale in the same minutes rarely meet.
