# Project overview

What CETECH Medusa is, why it exists, who uses it and what it does and does not cover. Checked against the code on 24 Dec 2026 (`573801e`). Labels are explained in [DOCUMENTATION_MAINTENANCE.md](../../DOCUMENTATION_MAINTENANCE.md#labels).

## In one paragraph

CETECH Medusa is the online selling core for the owner's shops. It is a [Medusa v2](https://docs.medusajs.com) server that holds the catalogue for sale, prices, baskets, stock holds, delivery choices, payments and orders. Shops (storefronts) call it. ERPNext and the PIM feed it through the Commerce Bridge, and paid orders go back the same way. It has no shop screens of its own. **VERIFIED** (code)

## Why it exists

| Aim | Source |
|---|---|
| Use a ready-made commerce engine instead of writing baskets, holds and payments by hand | M-113, **HISTORICAL** (owner, 14 Dec) |
| Keep one owner for each fact: ERPNext for stock, prices, tax and books; the PIM for product content; Medusa for baskets and online orders | M-113, **HISTORICAL** |
| Serve more than one shop from one backend | M-117, CM-009, CM-035, **HISTORICAL** |
| Let a shopper pay in cedis by card or Mobile Money, and never show a payment as done before it is | CM-027, CM-033, **HISTORICAL** |
| Keep selling when one server is lost | CM-034, **HISTORICAL** (owner, 23 Dec) |

The decisions behind these are in the [decision register](../handover/DECISION-REGISTER.md).

## Who uses it

| User | How | Main documents |
|---|---|---|
| Shoppers on Matlao | Through the Matlao app, which calls the Store API | [Storefront contract](../handover/MATLAO-STOREFRONT-CONTRACT.md) |
| Shoppers on CETECH's own shop | Through the Complicated Storefront project | [Storefront guide](../handover/STOREFRONT-GUIDE.md), [sign-in](../handover/SHOP-SIGN-IN.md) |
| Staff who pack, refund and check payments | Medusa Admin (`/app`) | [Orders guide](../handover/STAFF-GUIDE-ORDERS.md), [Mobile Money and delivery guide](../handover/STAFF-GUIDE-MOMO-AND-DELIVERY.md) |
| The Commerce Bridge | Admin API with a limited key | [For the Bridge](../handover/MEDUSA-FOR-THE-BRIDGE.md) |
| Matlao's billing | Server to server, for its own paid plans | [Plan payments](../handover/MATLAO-PLAN-PAYMENTS.md) |
| Developers and agents | This repository | [CONTRIBUTING.md](../../CONTRIBUTING.md) |

## Scope

**In scope:** the Medusa server and its modules, the Store API surface shops rely on, companies, stock locations and sales channels, Paystack and manual Mobile Money, Ghana's tax lines as shown to shoppers, delivery choices, staging and production, backups and monitoring.

**Out of scope:** shop screens, ERPNext, the PIM, the Commerce Bridge, accounts and invoices, the physical shop's till, and AccessLobby sign-in itself. Other teams own these. The full table is in [AGENTS.md](../../AGENTS.md#what-you-own-and-what-you-dont).

## What it does today

| Capability | State on 24 Dec 2026 | Detail |
|---|---|---|
| Catalogue by company and channel | Deployed; production has no published products | [Companies and channels](../handover/MULTI-COMPANY-AND-SALES-CHANNELS.md) |
| Card and Mobile Money through Paystack | Deployed, test key only. **No live payment has ever run** | [Payments](../handover/PAYMENTS-AND-PAYSTACK.md) |
| Manual Mobile Money, confirmed by staff | Deployed; the shopper's half tested on staging, the staff half only in automatic tests | [Manual MoMo](../handover/MANUAL-MOMO.md) |
| Delivery choices and pickup | Deployed and checked on staging | CM-031 |
| VAT, NHIL and GETFund lines from ERPNext | Deployed | [Ghana tax](../handover/GHANA-TAX.md) |
| Matlao plan payments | Built, switched off | CM-032 |
| Customer sign-in for our own shops | On staging; off on production | CM-036 |
| Three servers that take over from each other | Running; crash-tested 24 Dec | [Production cluster](../handover/PRODUCTION-CLUSTER.md) |
| Several sellers and US dollars | Medusa's side live and switched off since 28 Dec | [Sellers and currencies](../handover/SELLERS-AND-CURRENCIES.md) |
| Returns workflow | None in Medusa; ERPNext's side was released on 31 Dec, not on production | [GAP-02](../ecosystem/REQUIREMENTS_AND_GAPS.md#gaps), MX-005 |

This table is a snapshot. The live picture is [NEXT-ACTIONS.md](../handover/NEXT-ACTIONS.md) and, until the launch, the [launch status](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md).

## Requirements that shape every change

1. An order never claims to be paid before the system that holds the money says so.
2. The amount charged equals the order total, to the pesewa.
3. The full price, delivery included, is shown before payment (Act 772, as recorded in CM-007; **HISTORICAL**, not legal advice).
4. A product is sold only in the shops the PIM allows (CM-026).
5. Nothing reaches production, takes real money or changes a live shop without the owner's typed approval.

The seven service promises in the [quality standard](../quality/README.md#service-promises-what-medusa-owes-the-people-at-the-end-of-each-journey) say the same from the shopper's side.

## History in five lines

- **14 Dec 2026:** built inside the Matlao project. **18 Dec:** moved here with its commits; staging deployed.
- **19 Dec:** first production server, test key only.
- **21 to 22 Dec:** one company sells every online order; quality standard and release safeguards adopted.
- **23 Dec:** delivery prices, Mobile Money, plan payments and the three-server production built.
- **24 Dec:** servers crash-tested, Medusa updated to 2.24.3, sign-in and a second shop's payments added.

The full story: [PROJECT_HISTORY.md](../knowledge/PROJECT_HISTORY.md) by task, [HISTORY.md](../handover/HISTORY.md) by session, [CHANGELOG.md](../../CHANGELOG.md) by change.
