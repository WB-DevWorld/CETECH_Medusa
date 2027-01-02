# Decisions of the whole ecosystem, and how the plan changed

Decisions that reach beyond this repository, why they were made, and which of them still hold. Medusa's own decisions (CM and M numbers) are in the [decision register](../handover/DECISION-REGISTER.md); this page only points to them. Nothing is deleted here: a replaced decision keeps its row and says what replaced it.

**Kinds.** *Approved*: the owner said it. *Direction*: several teams follow it and the owner knows of it. *Proposal*: nobody has approved it. **Source**: *here* means the owner's words are recorded in this project; *reported* means another team recorded them.

## The decisions

| Id | Date (2026) | Decision | Why | Kind, source | Status | Built? |
|---|---|---|---|---|---|---|
| EC-01 | Oct to 13 Nov | Two apps of our own beside ERPNext: PIM and Commerce Bridge. No product work inside WooCommerce | Product truth must outlive any one shop | Approved, reported ([ADR-0001, 0003](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/adr/README.md)) | Active | Yes, live |
| EC-02 | 14 Dec | Medusa is the engine for shops that are not WooCommerce; it never becomes a second place to type products, prices or stock | Buy the engine, keep one truth | Approved, here (M-113) | Active | Yes |
| EC-03 | 14 Dec | Many companies share one Medusa; a marketplace engine later | One thing to run | Approved, here (M-117, CM-010) | Active; the later marketplace engine is **in question**, see EC-22 | First half |
| EC-04 | 18 Dec | Medusa gets a project of its own, apart from Matlao | Two teams, two rhythms | Approved, here (M-122) | Active | Yes |
| EC-05 | 18 Dec | ERPNext is the only source of tax rates | Rates and switches in one place | Approved, reported (CM-022) | Active | Yes |
| EC-06 | 18 Dec | The Medusa team builds the CETECH storefront | | Approved, here (CM-009) | **Overtaken in fact:** the Complicated Storefront project builds it since 24 Dec. The owner has not said that this replaces CM-009 ([GAP-13](REQUIREMENTS_AND_GAPS.md#gaps)) | By the other team |
| EC-07 | 19 Dec | The requirements: ERPNext central, PIM for all companies and all kinds of goods, one Medusa and one WooCommerce connection for many shops, a price engine from landed cost with a floor, VAT that can be switched | The owner's own document | Approved, here (private document) | Active. How far: [requirements](REQUIREMENTS_AND_GAPS.md#requirements) | Mostly |
| EC-08 | 20 Dec | **The shop company sells.** Consolidated Businesses is the seller of every online order; the businesses are companies of their own that supply it | One invoice has one seller; one basket, one payment, one receipt | Approved, here (CM-024; ADR-0011) | Active today; **replaced in part** by EC-14 once that is switched on | Yes |
| EC-09 | 20 Dec | No splitting of money at Paystack | Settled inside ERPNext each week | Approved, here (CM-024) | Active. Replaces CM-008 | Yes |
| EC-10 | 21 Dec | Matlao is a marketplace, not the shop of one company. One basket, one payment, whoever owns the goods | The customer shops at Matlao, not at a supplier | Approved, here | Active | One seller today |
| EC-11 | 21 Dec | "Upstream can say no, Matlao can say no, and only upstream can say yes" to selling a product | Nobody sells what was not checked | Approved, reported (PIM D33; CM-026) | Active | Yes |
| EC-12 | 23 Dec | Delivery: the Medusa way first; one delivery service for all shops ("Option A") later | Open in time, unify afterwards | Approved, here (CM-031) | Active | First half. The service is a proposal and runs nowhere |
| EC-13 | 23 Dec | Matlao's plans and wallet are paid through Medusa, sold by BPA CETECH GLOBAL LTD, into the shop's Paystack account | One payment path | Approved, here (CM-032); wallet reported (CM-069) | Active | Built, off |
| EC-14 | 24 and 25 Dec | **Several sellers.** Matlao: `cb` in cedis, `cetech` may sell too, Intl Buyers Company sells dollar goods. New shop: `cetech` in cedis, Intl Buyers in dollars. The currency chooses the seller; one shared stock | Real sellers differ by currency and goods | Approved, reported and here (CM-037; ADR-0014) | Active | Built, off |
| EC-15 | 25 Dec | Dollar goods on Matlao: in Ghana in cedis at the day's rate, abroad in dollars through Flutterwave | Residents pay in cedis | Approved, here | Active. **Replaces** "dollars only outside Ghana", said the same night. Waits for Flutterwave's written yes and a lawyer | No |
| EC-16 | 25 Dec | Outside sellers join Matlao in 2027 | Growth | Approved, here | Active. Who checks them, who holds their money, returns: open | No |
| EC-17 | 25 Dec | One rule for selling prices of CETECH Ghana, from landed cost | No price by feeling | Approved, reported (PIM D71, which has the rule) | Active | Built, off |
| EC-18 | 26 Dec | The retail workflow: request, buying, receiving, PIM in four stages, each shop its own words, a code for each company, delivery to the end. Staff are led step by step | Staff had to guess | Approved, here (private document) and reported (PIM D72 to D81) | Active | Built; parts off ([workflow](BUSINESS_WORKFLOW.md)) |
| EC-19 | 27 Dec | A separate platform for figures and analysis | Decisions from data; different from the shops | Approved, here | Active | Being built |
| EC-20 | 28 Dec | The new shop's program carries single-brand shops and marketplaces | More brands without a new program | Direction, reported | Active for building. **Overlaps with** EC-03 and Matlao | First records only |
| EC-21 | 24 Dec | 29 architecture records of all teams (ADR-0016 to 0044): one writer for each fact, the offer as a record, lasting ids and more | A target for years | **Proposal** | Not approved. The current architecture page wins until then | A few small parts |
| EC-22 | | Where do outside sellers live: Matlao, the new platform's marketplace, a second Medusa? | Three plans exist side by side | **Open question** | Unresolved ([GAP-09](REQUIREMENTS_AND_GAPS.md#gaps)) | |
| EC-23 | 31 Dec | A living record: business truth, technical truth and the reasons, compared continuously, with CLAUDE.md as the way in. Building is paused until the audit gives a reliable picture | No second recovery of lost knowledge | Approved, here (CM-075) | Active | This folder |
| EC-24 | 31 Dec | **ERPNext alone works out the final selling price:** cost, markup on cost, tax on that sum. Quantity and wholesale prices too. Every shop shows it, tax included, and adds no profit, tax or discount of its own. The delivery fee is a charge apart | Two places that work out a price will disagree, and then shop, order and books do too | Approved, reported (BD-72 in [their register](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/business/DECISION_REGISTER.md)) | Active. Widens EC-17 from CETECH Ghana to every shop. **Meets** M-113, which gives promotions to Medusa: [GAP-22](REQUIREMENTS_AND_GAPS.md#gaps) | Medusa adds nothing to a price today. Sending prices is off on production |
| EC-25 | 31 Dec | **One optional place ID beside the customer's own words.** The words come first, a missing ID never stops an order, the ID decides no price or delivery. The Delivery Engine team keeps the one list | Two spellings of one town are the same place, and a rider still reads words | Approved, here (CM-076; [final text of all teams](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8266034892); [ADR-0045](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/adr/0045-places-words-first-and-one-optional-id.md)) | Active. Medusa's part after the pause; no day named | No |
| EC-26 | 31 Dec | CETECH's new shop asks for region, town and area before it shows a delivery price, the same as the WooCommerce shops | Both shops work alike; a town can get its own price later | Approved, reported ([storefront's decisions](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/docs/decisions/README.md)) | Active | No |
| EC-27 | 1 Jan | **Matlao's app opens free in Ghana, Nigeria, Kenya and South Africa on one day, with its shop off.** Plans, promotions and ads sell in Ghana first, then country by country | Taking money in a country needs a local business and bank, which takes longest | Approved, reported (Matlao's M-234 and M-235 in [their log](https://github.com/WB-DevWorld/ContentDomains/blob/main/docs/handoff/DECISIONS_LOG.md)) | Active, no date. **Replaces** "all of Ghana at once" of 28 Dec. Goods outside Ghana, and the second country that sells, are not decided | Matlao's part merged. Medusa: Ghana, cedis and one Paystack key only |
| EC-28 | 1 Jan | Software updates are checked and applied on a schedule in four levels, as one ability of the whole group. Each project keeps its own rules and its own control of releases. "Do not simply enable automatic updates everywhere" | Updates were done by hand and late | The wish: approved, reported. **The shared design is a proposal** ([rules](https://github.com/WB-DevWorld/Monitoring-Stack/blob/main/updates/README.md)) | Active for Matlao. We don't build a process of our own, and haven't joined | Nothing here |
| EC-29 | 2 Jan | Everything completed on staging before the launch goes to production; only what isn't completed there may stay out | Nothing finished is left behind | Approved, reported by the AccessLobby team | Active, through the usual release checks. It doesn't name the building pause | Compared on 2 Jan: both run `d40421a`, nothing to bring over |
| EC-30 | 2 Jan | FLAIROC gets a second shop, on this Medusa and the new shop's program, in cedis and for Ghana first, with sample products until the real ones are there. Its WooCommerce shop stays | One program for all such shops | **Reported only** (BD-75 in [their register](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/business/DECISION_REGISTER.md)); the owner is being asked here | Waits for the owner's word, also on whether it may go on during the pause ([GAP-24](REQUIREMENTS_AND_GAPS.md#gaps)) | ERPNext's side tried on a practice system. Nothing on our staging |

## When the shops open

The date moved more than anything else. Only the last row of each shop counts.

| Said on | Matlao shop | CETECH's new shop | WooCommerce, CETECH Ghana | WooCommerce, FLAIROC |
|---|---|---|---|---|
| 18 Dec | 19 Dec | later | | |
| 23 Dec | 26 Dec | 26 Dec, from 24 Dec | | |
| 24 Dec | 28 Dec (CM-041) | 28 Dec | | |
| 26 Dec | date open | date open | | |
| 27 Dec | | **January 2028** | 28 Dec | 28 Dec |
| 28 Dec | January 2027, then **no fixed date, as soon as it is ready** | confirmed | 31 Dec, 15:00 | 31 Dec |
| 31 Dec | | | **payments open Tue 5 Jan 2027** | **no date** |
| 1 Jan | The app in four countries on one day, **shop off**, no date (EC-27) | | | |

**Why it kept moving** (**INFERRED**): each date was set before one real product had gone through the whole chain ([LL-060](../knowledge/LESSONS_LEARNED.md#ll-060)). Counted goods, real costs and a second approver were missing, not code.

## How the big ideas changed

1. **Who sells.** One order for each company (14 Dec), then one company sells everything (20 Dec), then several sellers by currency (24 Dec). The last is built and off, so today's behaviour is the second.
2. **How the money is shared.** Split at Paystack (18 Dec), then no split (20 Dec). For outside sellers in 2027 the question comes back.
3. **Who builds the CETECH shop.** WoodMart in Next.js was researched, then this team, then the Complicated Storefront project as a platform.
4. **The till.** An app of its own (September), then ERPNext's till.
5. **Medusa's servers.** One (18 Dec), three that take over from each other (23 Dec).
6. **Way of working.** "Build and merge everything that doesn't need me" (21, 24, 28 Dec) alternated with "review first" (19, 22, 25, 31 Dec). **The newest word counts: since 31 Dec, 15:53, review first.**

## The owner's lasting wishes

These came back in nearly every message, so treat them as requirements even where no document repeats them:

- Staff and customers never have to guess what comes next.
- One truth for each fact; no typing twice.
- Work may stop at any moment and stay usable.
- Decisions, reasons and lessons are kept, on GitHub and on the owner's computer.
- Ask only for keys, money, legal and irreversible decisions; group the questions.
- Nothing reaches production or takes real money without the owner's word.
