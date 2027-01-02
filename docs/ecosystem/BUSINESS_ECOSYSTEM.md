# The business: companies, shops and how they relate

What the owner is building, which companies and shops exist, and what makes each one different. Read 31 Dec 2026 from the owner's own requirement documents of 19 and 26 December (private), CETECH-ERPNext's [ADR-0011](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/adr/0011-shop-company-sells.md), [ADR-0014](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/adr/0014-several-sellers-of-one-product.md) and [companies set-up](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/erpnext/companies/README.md), our [decisions](../handover/DECISION-REGISTER.md) and each team's documents. Labels are explained in [DOCUMENTATION_MAINTENANCE.md](../../DOCUMENTATION_MAINTENANCE.md#labels).

## In one page

The owner runs several businesses that sell in physical shops and online, first in Ghana. They want **one centre for the truth** (ERPNext for goods, stock, prices and books; the PIM for everything said about a product) and **many places to sell** (tills, WooCommerce shops, Matlao, CETECH's own new shop, later more brands and countries). A product is prepared once, then made ready separately for each shop, market and language. Every sale can be traced to a company and a business within it. (**HISTORICAL**, requirements of 19 and 26 Dec)

Three ideas explain most of the design:

1. **The seller a customer sees is not always the owner of the goods.** Consolidated Businesses sells in its own name; several supplying companies own the goods and are settled inside ERPNext.
2. **The shop on the screen is not a company.** One shop can carry several sellers, and one company can sell in several shops.
3. **Each shop is different on purpose:** its own words, pictures, price list, delivery and rules. Sharing the product does not mean sharing the page.

```mermaid
flowchart TB
  subgraph Companies
    SUP["Seven supplying companies<br/>KingSales, FLAIROC, Matlao Supplier, Majestic Mane,<br/>DesignJenius, Fullfix, Cosmic Electronics"]
    CB["Consolidated Businesses (cb)<br/>sells to the customer"]
    CG["CETECH Ghana (cetech)<br/>sells itself, and supplies cb"]
    INTL["Intl Buyers Company (intl)<br/>dollar prices, partly dropshipped<br/>PLANNED"]
    BPA["BPA CETECH GLOBAL LTD (bpa)<br/>sells Matlao's plans"]
  end
  SUP -- "goods, settled weekly" --> CB
  CG -- "goods" --> CB
  CB --> TILL["Shared shop till"]
  CB --> MAT["Matlao shop"]
  CB --> NEW["CETECH's new shop"]
  CG --> TILL2["CETECH Ghana's till"]
  CG --> NEW
  CG --> WOO["WooCommerce shop<br/>CETECH Ghana"]
  CG -. "decided, off" .-> MAT
  FL["FLAIROC"] --> WOOF["WooCommerce shop<br/>FLAIROC (Ghana)"]
  INTL -. "decided, off" .-> MAT
  INTL -. "decided, off" .-> NEW
  BPA -. "built, off" .-> PLANS["Matlao plans and wallet"]
```

A dotted line is not in use yet.

## Companies

ERPNext is the register of companies. Legal form, tax numbers and VAT registration are **UNKNOWN** here: the ERPNext scripts carry placeholder tax numbers, to be replaced before receipts are printed ([GAP-05](REQUIREMENTS_AND_GAPS.md#gaps)).

| Company | Role and purpose | How it earns | Sells to, and where | Gets goods from | Money and books | State |
|---|---|---|---|---|---|---|
| **Consolidated Businesses** (`cb`) | The shop company: several businesses on shared shelves with one till. Seller of record | Retail and wholesale, plus a commission on suppliers' goods | Customers, at the shared till, on Matlao and in CETECH's new shop | The seven suppliers and CETECH Ghana | One till, one Paystack account for both Medusa shops. Settles suppliers weekly in ERPNext | In ERPNext; seller on staging and production Medusa. No online sale yet |
| **CETECH Ghana** (`cetech`) | Tools, construction and paint. Owns all Items brought over from the old system | Retail and wholesale, own markup rule | At its own till, in its WooCommerce shop and in CETECH's new shop; may sell on Matlao later | Its own purchasing | Own company and books; shops as cost centres | Till in use since November. WooCommerce shop shows its first products since 31 Dec; payments open 5 Jan 2027 |
| **KingSales, FLAIROC, Matlao Supplier, Majestic Mane, DesignJenius, Fullfix, Cosmic Electronics** | Supplying companies, each with its own books | The transfer price, less the shop's commission | Consolidated Businesses, between companies. FLAIROC also runs an outside shop | Their own purchasing | Weekly statement and settlement. Unsold goods can go back | Scripts rehearsed; start planned for 1 Jan 2027 |
| **Matlao WareHouse Sorter, Waterhouse Company** | Not companies: cost centres of Consolidated Businesses | Counted separately inside `cb` | Through `cb` | | Cash and VAT shared out monthly | Decided 20 Dec |
| **Intl Buyers Company** (`intl`) | "Acts like Consolidated Businesses, but for dollar prices" (owner, 25 Dec) | Sells goods priced in dollars, some sent by the supplier directly | Matlao and CETECH's new shop. In Ghana in cedis at the day's rate, abroad in dollars | International suppliers | Same payment company; dollars wait for Flutterwave's written yes | Decided. Not set up on any live system |
| **BPA CETECH GLOBAL LTD** (`bpa`) | Sells Matlao's member plans and wallet top-ups. Does not sell goods | Plan fees | Matlao members | | Same Paystack account as the shop (owner, 23 Dec) | Built in Medusa and Matlao, off |
| **Robo Jewelry**, clothing and thrift, electronics, design and web services | Businesses named in the requirements of 19 Dec | | | | | **UNKNOWN**: not in ERPNext's set-up. Ask before assuming they became one of the companies above |

**Who is responsible for what towards a customer:** the seller of record gives the receipt, takes the money, and answers for delivery, returns and tax. Who owned the goods is an inside matter (CM-024).

## Shops

Shared technology does not make two shops the same. The last column says what must not be copied from one to the other.

| Shop | Owner and seller | Market, customers | Technology, run by | Products and prices come from | Payment | Delivery | Customer help | What makes it different | State, 31 Dec 2026 |
|---|---|---|---|---|---|---|---|---|---|
| **Matlao shop** | Matlao is the marketplace; `cb` sells (later `intl`, `cetech`, outside sellers in 2027) | Members of a social app in Ghana, hair and beauty first | ContentDomains on Medusa, channel "Matlao shop" | PIM and ERPNext through the Bridge. Matlao may hide a product, never add one | Paystack, or Mobile Money by hand. One basket, one payment, one receipt with Matlao's look | Same day and next day in Greater Accra, bus station elsewhere, pickup | Matlao's contact form | Social app first; its own returns rules, such as 14 days and special hair rules; also bookings and data plans | matlao.com is live by invitation since 29 Dec. Shop not open, no date: "as soon as ready". Since 1 Jan: the app opens in four countries on one day with the shop off (EC-27) |
| **CETECH's new shop** (`/intl`) | A platform for many brands; first shop is CETECH's. Sellers `cb` and `cetech` | Tool and trade buyers, English and French | Complicated Storefront on Medusa, channel "CETECH Next.js shop" | The same way. A product `cb` sells on Matlao cannot be `cetech`'s here | Paystack. Mobile Money by hand possible | As above, and paid to the rider in Greater Accra | Its own dashboard, built, not deployed | One program serves many shops as records; temporary returns rule (CM-042); trade prices | On staging. Opens January 2028. No production server |
| **WooCommerce shop, CETECH Ghana** (`/gh`) | CETECH Ghana | Retail and business customers in Ghana | WordPress, WooCommerce, WoodMart, B2BKing; Delivery Engine plugin | PIM and ERPNext through the Bridge | Mobile Money by hand, Paystack | Delivery Engine plugin | The shop | Existing address and customers; orders go into its own ERPNext company. **Not Medusa** | First products on sale. Payments open to customers Tue 5 Jan 2027 |
| **WooCommerce shop, FLAIROC (Ghana)** | FLAIROC | Ghana | WooCommerce, same teams | The same way, later | The same | The same | The shop | A brand of its own. Matlao only links to flairoc.com and counts clicks | No date. A second shop for FLAIROC on Medusa is reported, not confirmed here (EC-30) |
| **Tills** | `cb` at the shared shop, CETECH Ghana at its own | Walk-in customers | ERPNext's till | ERPNext Items and price lists | Cash, card, Mobile Money | Taken home, or a delivery order | The cashier | A product can be sold at the till before any web shop has it | In use for CETECH Ghana; seven businesses from January |
| **Later** | Majestic Mane, other brands, outside sellers | More countries and languages | The new platform, or its own | | | | | Shopify, Jumia and Amazon were named as wishes only | Not started |

## Who depends on whom

```mermaid
flowchart LR
  SP["Outside suppliers"] --> CO["Supplying companies"] --> CB["Seller of record"] --> CU["Customer"]
  CU -- "money" --> PS["Paystack or Mobile Money"] --> CB
  CB -- "weekly settlement" --> CO
  RI["Rider, courier, bus station"] --> CU
  CB --> RI
  ACC["Accountant, tax authority"] --- CB
  OS["Outside sellers, 2027"] -. "application and check: rules open" .-> MA["Matlao as marketplace"]
  MA -. "escrow or delayed payout: not designed" .-> OS
```

- **A sale abroad or from outside sellers changes the legal picture,** not only the code: who invoices, which tax, who holds the money. These are decisions for the owner with a lawyer and an accountant.
- **One Paystack account serves both Medusa shops.** Renewing its key affects every shop that uses it.

## Who does the work

| Role | Decides or does |
|---|---|
| The owner | Business rules, prices policy, new companies, production, keys, money |
| Buyer, storekeeper | Requests, quotations, orders, market purchases, receiving, damaged goods |
| Product editor, reviewer, manager | Product facts, words, pictures; a second person approves |
| Accounts | Landed cost, invoices, payments, refunds, settlement |
| Sales, cashier | Customer requests, till, wholesale quotations |
| Packing and delivery | Pick, pack, hand over, take back |
| Each shop's team | Its screens, words around the product, customer accounts |

The owner said on 23 Dec that nobody needs to be named for checking Mobile Money or for returns and refunds; don't ask again. Who packs and who answers customers in the Medusa shops is not written down anywhere (**UNKNOWN**).
