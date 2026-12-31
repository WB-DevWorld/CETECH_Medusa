# Product experience and quality standard: CETECH Medusa adoption record

**Status:** adopted 21 Dec 2026 by the owner (CM-027). This is the **planned → built** stage. It is **not** accepted yet: nobody has independently verified the evidence, and the first baseline is in `EXPERIENCE-AUDIT.md`.

**What it is.** The owner's product experience, design, performance and engineering standard, *Chameleon* (Constitution v1.0, approved 30 Nov 2026). It applies to every product the owner controls. Matlao adopted it as M-136 (ContentDomains `docs/quality/`). This file records how it applies to **CETECH Medusa**. Medusa is a commerce backend with no shop front of its own, so the standard reaches customers through what Medusa promises other systems:

- the **Store API** that Matlao calls (`docs/handover/MATLAO-STOREFRONT-CONTRACT.md`);
- **cart, payment and order states**, and the messages and errors they carry;
- the **Admin** pages we add (`src/admin/`);
- **speed, availability, backups, monitoring and recovery**;
- every **handoff** to Paystack, the Commerce Bridge, ERPNext and Matlao.

> Beautiful by intention. Simple by default. Powerful when needed. Adaptable by design. Fast by engineering. Efficient by discipline. Trustworthy at its core. Continuously improving.

## Where it sits

Constitution v1.0 > laws and mandatory requirements > **this record (project targets for Medusa)** > individual pull requests. Nothing here waives a constitution rule. Medusa keeps its own role: it is not a design system for the shop, and the Matlao screens remain the Matlao team's.

## The three permanent practices

| Practice | Where it lives here |
|---|---|
| **One maintained reference** of how Medusa must behave | The storefront contract, `MEDUSA-FOR-THE-BRIDGE.md`, `PAYMENTS-AND-PAYSTACK.md`, `GHANA-TAX.md`, and the **service promises** below. The UI-heavy practice (a design system) becomes an **interface contract** for a backend: examples, error meanings, retries, compatibility. |
| **One experience audit**: the living record of problems | `EXPERIENCE-AUDIT.md`, with findings `MX-xxx`, severity S1–S4, evidence, owner and recheck trigger. |
| **One quality gate** before work counts as done | `QUALITY-GATE.md` and the "Quality gate" section of `.github/pull_request_template.md`. |

## Service promises (what Medusa owes the people at the end of each journey)

1. **Never a false success.** An order exists only for a Paystack transaction that Medusa verified, for the exact amount and currency asked for. A paid transaction without an order is a problem someone must see, not a silent gap.
2. **Removal always works.** A customer can always lower or remove a basket line. Only adding or raising a line can be refused.
3. **Every line is traceable.** Each order line keeps its selling company (`cb`), its owner (`owner`, `owner_name`) and its source (`matlao_source`) from cart to Bridge.
4. **Totals hold.** Net plus taxes equals the total to the pesewa, and the amount charged equals the order total.
5. **Errors say what to do.** Store API errors carry a stable `type` and a plain-English `message` that a storefront can show, with no secrets or internal ids the customer cannot act on.
6. **Status is honest across systems.** Medusa's order, payment and fulfilment status never claims more than the system that owns the fact has confirmed (Paystack for money, ERPNext for stock and dispatch).
7. **Recoverable.** Backups are restorable and tested, rollback is written down, and server errors alert a person.

## The handoff check (applies wherever Medusa passes work on)

For every handoff, the reference states: who starts the action, who receives it, **who may confirm it is complete**, what the customer is told meanwhile, **who owns recovery if it fails**, and how anyone can verify it afterwards.

| Handoff | Who confirms completion | Recovery owner today |
|---|---|---|
| Matlao cart → Medusa order | Medusa (cart completion) | This team |
| Paystack payment → Medusa order | Paystack verification, checked by Medusa | This team; checked every 15 minutes by the paid-without-order job (MX-001) |
| Medusa order → ERPNext draft Sales Order | ERPNext (via the Bridge) | ERPNext team; their screens |
| ERPNext dispatch → Medusa fulfilment → Matlao status | ERPNext Delivery Note | **Undecided** (MX-004) |
| Return or refund | Nobody yet | **None** (MX-005) |

## How the 34 requirements apply to a backend

Key: **Applies** (checked in every relevant PR), **Partly** (applies to our Admin pages, API messages or one part), **N/A** (no surface here; the Matlao team owns it).

| Requirement | Applies here? | How, for Medusa |
|---|---|---|
| CX-01 Know users, tasks, risks | Applies | Users here are shoppers (through Matlao), staff in the Admin, and the Bridge as an API client. |
| CX-02 Core tasks first, expert depth findable | Partly | Admin pages and scripts: the ordinary task is obvious, and the rarer task is documented. |
| CX-03 Recognisable terms, feedback, state | Applies | Stable field names and status words. Breaking changes follow the contract's change rules. |
| CX-04 Intentional visual design | Partly | Admin pages use Medusa's own UI kit; no custom styling. |
| CX-05 All states; never show unconfirmed as success | **Applies (core)** | Pending, refused and paid-but-failed payment states, held orders, partial fulfilment. |
| CX-06 Several interaction paths | Partly | API plus Admin plus script for staff tasks. |
| CX-07 Clear language, secrets redacted | **Applies** | API error messages, alert texts, Admin copy. |
| CX-08 Keep independent brand | Applies | Medusa does not impose a look on Matlao or the CETECH shop. |
| CX-09 WCAG 2.2 AA | Partly | Our Admin pages and widgets. Manual testing is needed; an automated score is not evidence. |
| CX-10 Language, currency, local time | Applies | GHS in pesewas, Ghana time on staff-facing dates, Ghana addresses. |
| CX-11 Measure trust and confidence | N/A here | Measured on the shop screens by the Matlao team. |
| CA-01 Presentation separate from rules | **Applies (core)** | Prices, stock, channel, tax and payment checks are enforced on the server, never trusted from the storefront. |
| CA-02 No secret user categorisation | Applies | Medusa does not profile shoppers. |
| CA-03 Progressive disclosure | Partly | Admin pages. |
| CA-04 Conservative fallback when signals are missing | Applies | Retries, timeouts, and a refusal rather than a guess (for example `bridgeGuard` refuses a key it cannot check). |
| CA-05 Data Saver | N/A here | A storefront concern. Medusa supports it by keeping payloads small (CE-03). |
| CA-06 Offline rules | N/A | No offline actions in Medusa. Offline POS is ERPNext's. |
| CA-07 Show personal vs organisational context | Partly | Which company or channel a staff action affects. |
| CA-08 Cross-app journeys | **Applies (core)** | The handoff check above. |
| CE-01 Performance budgets | **Applies** | See budgets below. |
| CE-02 Front-end weight | Partly | Admin extensions only. |
| CE-03 API efficiency, idempotency, retries | **Applies** | Bounded lists, idempotent webhooks, safe retries for the Bridge. |
| CE-04 Data integrity, tenant isolation, queries | **Applies** | Company and channel separation, no unbounded queries. |
| CE-05 Cache rules | Applies | No cached private data; no stale prices or permissions. |
| CE-06 Infrastructure by evidence | Applies | Container size, workers and Postgres settings, tuned from measurements. |
| CE-07 Availability and recovery | **Applies** | Health checks, alerts, tested restores, rollback runbook. |
| CE-08 Proportionate AI | N/A today | Medusa uses no AI. |
| CE-09 Secure, reproducible builds, tests | **Applies** | Pinned versions, CI (typecheck, test, build, migrate, seed twice, smoke). |
| CE-10 Cost per completed order | Applies | Server cost and bandwidth per paid order, once there is volume. |
| CE-11 Balanced trade-offs | Applies | Speed is never bought with wrong totals or leaked data. |
| CT-01 Security and invariants independent of UI | **Applies (core)** | Bridge allow-list, channel guard, charge check, launch checks. |
| CT-02 Minimal personal data | **Applies** | Email and delivery address only. Dumps are kept 30 days. Mobile Money screenshots: 90 days after the order is closed (CM-039, deletion not built). |
| CT-03 Facts vs pending vs confirmed | **Applies (core)** | The status words in `AGENTS.md`; honest order and payment status. |
| CT-04 Release gates; no score hides a critical failure | **Applies** | `GO-NO-GO-AND-ROLLBACK.md` and the quality gate. |

## Performance budgets

**What the shopper should feel** (the owner, 31 Dec 2026: these are the goal, and better where possible; CM-074). The pages follow [Google's limits](https://web.dev/articles/defining-core-web-vitals-thresholds): 2.5 seconds, met by at least 3 of 4 visits; over 4 is poor. For the two clicks there is no official limit; they follow the common rule that people keep their flow up to about 1 second.

| Step in the shop | Goal |
|---|---|
| Product, basket and checkout page | main content within 2.5 s |
| Add to basket; checkout after typing the address | about 1 s, 2 s at most |

The shops own those times. Medusa's share must leave room for the page, the shop's server and a phone network, so our own budgets are smaller. They are for one shopper; with 50 at once, 3 of 4 calls should stay within about 1 second.

| Path | Budget (server time, p95) |
|---|---|
| `GET /health` | under 100 ms |
| Product list, one page of up to 50 | under 400 ms |
| Product page | under 400 ms |
| Add to basket, change a line, save the address, choose the delivery | each under 500 ms (600 until 31 Dec) |
| Delivery choices | under 400 ms |
| Read the basket | under 300 ms |
| Start Paystack payment | under 1.5 s (includes Paystack) |
| Complete cart after payment | under 3 s (includes the Paystack verify call) |

**First measurement, 24 Dec 2026** (`scripts/measure-speed.mjs`, `main` at `6a3b246`; one Medusa, Postgres and Redis together on a local 4-core test machine; 1,702 products with 3 sizes each; not staging or production). Times are 95% of calls, in ms:

| Path | Budget | 1 shopper | 10 at once, without a pause |
|---|---|---|---|
| `GET /health` | 100 | 3 | 76 |
| Product list, 50 | 400 | 205 | **991** |
| Product page | 400 (new) | 55 | **664** |
| Change a basket line | 600 | 154 | **1453** |
| Delivery choices | 600 (new) | 78 | **959** |

**Staging, 24 Dec 2026, 03:37** (`ca288fa`, 11 products, one shopper, 40 calls each, measured from a cloud machine through Cloudflare). Round trips at 95%, in ms: health 160, product list 372, product page 238, change a basket line 358, delivery choices 364. Half of the health calls took 147, which is mostly the way there and back. Without it the server took about 225, 91, 211 and 217: inside every budget. The network share is an estimate, not measured on the server. The list is slower here with 11 products than locally with 50, so measure again when the real catalogue is in.

One shopper is well inside every budget. Ten that never pause are not: real shoppers read between clicks, so this is far more than ten customers, but it shows that one Medusa has a limit. Starting and completing a payment are not measured.

**31 Dec 2026** (`78196ec` on a local 4-core machine that also ran PostgreSQL, Redis and the pretend shoppers; 300 products, 3 sizes each; a pretend Paystack that answers at once; not staging or production). Whole purchases, about 3 seconds between steps, no errors. 75% and 95% of calls, in ms:

| Step | 1 shopper, no pause, 95% | 50 shoppers, one Medusa | 50 shoppers, two Medusas (CM-074) |
|---|---|---|---|
| Add to basket | 137 | **3223 / 3811** | 567 / 682 |
| Save the address | 155 | **5085 / 5473** | 918 / 1521 |
| Choose the delivery | 147 | **4501 / 5088** | 1076 / 1271 |
| Start the payment, without Paystack's own time | 84 | **3357 / 3505** | 743 / 917 |
| Make the order | 318 | **4195 / 4331** | 1485 / 1778 |

The last column ran in a container with production's memory limit and used 0.9 of its 1.5 GB. Repeats differ by up to a half, so read them as sizes, not exact numbers. With 25 shoppers one Medusa was already uneven (add to basket 453 / 669). The time is Medusa's own computing: one add to basket makes about 100 small database questions, 16 ms together, and about 110 ms of work on one processor core.

**Staging, 31 Dec 2026, 15:29** (`d40421a`, 12 products, one visitor, 15 calls each, from a cloud machine through Cloudflare; whether other builds ran on that shared server was not checked). Round trips, half / 95%, in ms: health 192 / 224, add to basket 541 / 1570, change a line 468 / 555, save the address 411 / 595, delivery choices 399 / 555, choose the delivery 421 / 661, product page 254 / 323, list 385 / 915. About 0.2 s of each is the way there and back. Usual calls fit the budgets; the slowest add to basket and list calls did not.

Measure server time from the server's logs, and round trip from Accra on a mid-range phone network. Write each result as a dated entry in the audit.

## Evidence levels

Every claim names one of these levels: **adopted** (this record), **assessed** (baseline done), **implemented** (fix merged and deployed), **accepted** (independently verified, including manual accessibility checks where they apply). A check that nobody ran is **unverified**, never "passed".
