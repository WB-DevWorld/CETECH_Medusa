# Master handover: CETECH Medusa (the Matlao shop's commerce backend)

Written 18 Dec 2026 by the Claude thread that built this Medusa in the Matlao project. For the agents who now own this repository.

> **Historical (18 Dec 2026, notes added to 22 Dec).** It explains the first handover. For today, start at the [index](../../PROJECT_KNOWLEDGE_INDEX.md); the parts are in [ARCHITECTURE.md](ARCHITECTURE.md).

**Labels.** VERIFIED: checked in code, a merged PR or a test run. DOCUMENTED: a repository doc says it, not checked against a server. HISTORICAL: agreed in the owner's chats (dates given). RECOMMENDED: proposed by an agent, not confirmed by the owner. UNKNOWN: nobody has established it.

---

## 1. The short version

- This is **not a new project**. A working Medusa v2.24.0 backend exists, with two companies, two sales channels, a Paystack provider, a sales-tracking subscriber, an idempotent Ghana seed, CI and a staging image. It ran on Matlao's staging server and took a real Matlao test order on 15 Dec 2026. (VERIFIED code; HISTORICAL staging order)
- Your job: **own this Medusa backend and the API that the Matlao storefront uses**, move it onto its own Dokploy staging and production servers, and finish the open commerce work (payments, fulfilment, stock rules) with the owner.
- **Not your job:** the Matlao app and storefront (the Matlao project keeps them), and ERPNext, the PIM and the Commerce Bridge (another team owns them). You must understand all of them, because the shop only works end to end through them.

## 2. Who and what

- **The owner** is the only approver. The owner prefers plain English, result first. In repos write "the owner".
- **CETECH** is the trading business (a physical shop using ERPNext POS, and WooCommerce shops). (HISTORICAL)
- **ERPNext companies:** **CETECH** and **Consolidated Businesses**; more may be added later. Each company has its own warehouses and its own cost centres. (HISTORICAL, owner 14 Dec 2026 20:31–20:36)
- **Matlao** is a separate product: a hair and beauty social app (members, posts, plans, wallet, Promote ads, and a shop). CETECH runs it. Code: `WB-DevWorld/ContentDomains` (public). Matlao is a **sales channel**, not CETECH's ERP. It sells CETECH's goods today and other sellers' goods later.
- **The Matlao shop** shows one catalogue built from many "connected stores" (Medusa and WooCommerce). This Medusa is the main one: the store `cetech`, mode "sell here".
- **FLAIROC** is another store Matlao lists send-out style. Platform UNKNOWN. Not your concern unless asked.

## 3. How the whole chain works, from ERPNext to the Matlao storefront

```mermaid
flowchart LR
  subgraph ERPSITE["CETECH Frappe site (other team)"]
    PIM["PIM: product text, media, identity"]
    ERP["ERPNext: items, prices, stock on hand,\nwarehouses, cost centres, POS, accounts"]
    BR["Commerce Bridge\nwoocommerce/ (live)\nmedusa/ adapter: products, prices, stock,\ntax, orders, fulfilment (each switched on by a person)"]
  end
  subgraph MED["CETECH Medusa (this repo, your team)"]
    M["Medusa v2\nchannels: Matlao shop, CETECH Next.js shop\none stock location per company\nPaystack provider, tracking subscriber"]
  end
  subgraph MAT["Matlao (ContentDomains, Matlao team)"]
    API["Matlao API: connected stores,\nbag, checkout, order stages, fees"]
    WEB["Matlao storefront (web/PWA)"]
  end
  PS["Paystack (card + MoMo)"]
  PIM --> BR
  ERP <--> BR
  BR -->|"products, variants, prices,\nonline stock allocation (admin API)"| M
  M -->|"paid orders -> draft Sales Order per company\n(company, warehouse, cost centre)"| BR
  API -->|"Store API + publishable key\n(see MATLAO-STOREFRONT-CONTRACT.md)"| M
  WEB --> API
  M <-->|"hosted page, verify, webhook"| PS
```

1. **Products** are set up in the PIM (content, media, identity) and ERPNext (item, price, stock). The Bridge publishes them into Medusa, tagging each with `metadata.company`, and puts each product in the sales channels whose company list includes that company. (Built by the ERPNext team and merged, 18 Dec: text, pictures, variants, GHS prices tax included, company tag, sales channels; new products arrive as drafts; nothing deleted. See section 6.)
2. **Matlao** reads Medusa's Store API with the "Matlao API" publishable key, so it sees exactly the products of the companies the Matlao channel sells. It merges them with its other connected stores into one catalogue. (VERIFIED in ContentDomains `apps/api/src/shop/medusa.ts`)
3. **Checkout:** Matlao creates a Medusa cart (one seller = one company per checkout), lists shipping options, adds the chosen one, starts a Paystack session and sends the member to Paystack's hosted page. Medusa prices goods and delivery **before** payment (Ghana Act 772). On return, Matlao completes the cart; Medusa verifies with Paystack (amount and currency must match) before an order is made, and reserves stock. (VERIFIED)
4. **Orders back to ERPNext:** the Bridge reads paid Medusa orders and creates a **draft** Sales Order per company with the warehouse and cost centre from the stock location's metadata. (VERIFIED in Bridge `main`, 0.14.2, Bridge PR 32 merged 17 Dec; switched off until the owner turns a connection on)
5. **Fulfilment back to Medusa:** each submitted ERPNext Delivery Note becomes a Medusa fulfilment (built in the Bridge, off until switched on). Matlao's dispatch step does not mark the Medusa order fulfilled.

## 4. History (all dates 2026)

| When | What | Source |
|---|---|---|
| 12–13 Dec | Matlao shop built on headless WooCommerce (M-057). | HISTORICAL |
| 14 Dec ~day | Commerce backend decision doc M-113: first recommended Matlao straight to ERPNext ("Option A"). | HISTORICAL, decision doc (claude.ai artifact) |
| 14 Dec ~19:04 | **Owner rejected Option A**: wants everything Medusa offers, maintained by Medusa's team, Matlao as UI/UX. Recommendation became **Option B: Medusa v2 as the commerce core**. | HISTORICAL |
| 14 Dec 19:49 | Owner confirmed the split: ERPNext and PIM set up master data, Medusa does live online selling, the Bridge moves data. "Medusa never becomes a second place where products, prices or stock are entered." | HISTORICAL |
| 14 Dec ~20:00 | Omnichannel architecture report (stock allocation formula, pickup holds, marketplace as a second Medusa). | RECOMMENDED |
| 14 Dec 20:21 | **Owner said BUILD** (M-117): shop first, marketplace Medusa later, maybe from a copy. | HISTORICAL |
| 14 Dec 20:31–20:43 | Owner facts: two companies; Bridge sends both to the **same** Medusa; channels "CETECH Next.js shop" (CETECH only) and "Matlao shop" (companies by setting); each company has its own warehouses and cost centres; Matlao must sell from **many** Woo and Medusa stores at once, each "sell here" or "send out". | HISTORICAL |
| 14 Dec 20:51–21:00 | Owner: every connected store pays Matlao a monthly fee plus commission; send-out stores pay per click, by tracked sales, or both; percent or fixed. | HISTORICAL |
| 14 Dec | PR 181 Medusa core; PR 182 connected stores (Matlao side); PR 183 fees and tracking (Matlao side + Medusa subscriber); PR 185 staging image and compose; PR 187 doc fixes. All merged to ContentDomains `main`. | VERIFIED |
| 15 Dec ~09:10 UTC | Staging test: Matlao order DACB33D9 became Medusa order #2 on the Matlao shop channel, company `consolidated`, 1 unit reserved, simulated payment. | HISTORICAL (thread report) |
| 15–16 Dec | Bridge draft PR 22 (`feat/medusa-adapter`) written for the Bridge team; closed without merging on 17 Dec. | HISTORICAL |
| 17 Dec | Owner answered the ERPNext team: paid Medusa orders become draft Sales Orders; stock sent to Medusa = Bridge figure with Medusa's own open orders added back, less 2 per item (CETECH-ERPNext ADR-0009). Draft Payment Entries for paid online orders replace "references only" (ADR-0010). Bridge **PR 32 replaced PR 22 and merged**; released in Bridge 0.14.2 (PR 33). | VERIFIED (their repos) |
| 17 Dec | Handover of ERPNext, PIM and Bridge to their own team, which knows about Medusa but does not build it. | HISTORICAL |
| 18 Dec | **This move**: Medusa code and its history moved to `WB-DevWorld/CETECH_Medusa`; ownership handed to the CETECH Medusa team; Matlao project keeps the Matlao app and storefront. | VERIFIED |

## 5. What is in this repository

See `CURRENT-STATE-AUDIT.md` for the file-by-file state and `../MEDUSA.md` for how it is built and run. In one paragraph: Medusa 2.24.0 (Node 24 image, Postgres 17, Redis 7); `medusa-config.ts` requires real secrets in production and uses Redis modules when `REDIS_URL` is set; `src/modules/matlao-paystack` wraps the community `medusa-payment-paystack` 2.1.1 with amount/currency matching, MoMo and card only, https callback; `src/scripts/` seeds Ghana (GHS region, tax lines set by ERPNext, two companies with stock locations carrying ERPNext company, warehouse and cost centre, delivery GHS 30 placeholder and free pickup, two channels and keys) and adds companies later; `src/subscribers/matlao-tracking.ts` reports Matlao-referred sales back to Matlao; `scripts/smoke-checkout.mjs` proves a full checkout.

## 6. The three systems you integrate with but don't build

Full detail: `ERPNEXT-PIM-COMMERCE-BRIDGE-INTEGRATION.md`. In short:

- **ERPNext** (`WB-DevWorld/CETECH-ERPNext`): Frappe 16 on Dokploy, production on four servers. Owns items, prices, stock on hand, warehouses, cost centres, POS, invoices, accounts, fulfilment. Its docs say the CETECH apps (PIM, Bridge) were **not** yet on production on 16 Dec. (DOCUMENTED)
- **PIM** (`WB-DevWorld/cetech_pim`, Frappe app): product content, media, identity (CT codes into ERPNext Item). Never names a store. (DOCUMENTED)
- **Commerce Bridge** (`WB-DevWorld/cetech_commerce_bridge`, Frappe app, v0.18.0 on 21 Dec): moves data between ERPNext/PIM and stores through a send list with retries. It has a WooCommerce adapter and, since 17 Dec, a **Medusa adapter** (`medusa/`, PR 32, off by default) that sets stock levels and turns paid Medusa orders into draft Sales Orders. Since then it also sends products, prices, tax and sales channels to Medusa and fulfilment back, updates stock within about a minute, and has a receiver for our signed order messages (off until the secret is typed). You owe them a stable admin API, metadata conventions, a scoped admin key and, ideally, signed webhooks. (DOCUMENTED / HISTORICAL)

## 7. Decisions you must keep

See `DECISION-REGISTER.md`. The ones most likely to be broken by accident:

1. ERPNext is the source of truth for everything CETECH owns. Medusa receives products, prices and an **online stock allocation** from the Bridge; nobody types them into Medusa.
2. One Medusa holds both companies. Products carry `metadata.company`. Each company is a stock location with ERPNext company, warehouse and cost centre in metadata.
3. Both channels sell the companies listed in `store.metadata.channel_companies`, today `cb` only (CM-028, CM-029; replaces "CETECH only" and "both"). New companies via `add-company.ts`, no code change.
4. Consolidated Businesses (`cb`) sells every online order, mixed baskets included: one checkout, one Paystack payment, one order, no split (CM-024, 20 Dec; replaces "one order per company").
5. Delivery is priced before payment.
6. Paystack (card and MoMo) is the one payment path; Medusa verifies every payment before an order exists. Test keys only until the owner gives live ones.
7. The marketplace (other sellers) will be a **separate** Medusa (with Mercur or similar) later; its sellers' stock and money never enter ERPNext.

## 8. Where things stand and what's next

- State: `CURRENT-STATE-AUDIT.md`.
- Open questions for the owner and blockers: `OPEN-ISSUES-AND-BLOCKERS.md`.
- Ordered work: `NEXT-ACTIONS.md` and `PROJECT-ROADMAP.md`.
- Deploying to the new servers: `DEPLOYMENT-AND-INFRASTRUCTURE.md`.
- The API Matlao relies on: `MATLAO-STOREFRONT-CONTRACT.md`.
