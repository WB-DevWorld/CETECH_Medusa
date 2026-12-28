# Backlog

Work that is known, not started or not finished, in one list. It does not replace [NEXT-ACTIONS.md](../handover/NEXT-ACTIONS.md) (what happens now) or the [roadmap](../handover/PROJECT-ROADMAP.md) (the order of the big steps). Nothing here is approved just because it is listed. Gathered 24 Dec 2026.

## Before or at the opening

| Item | Waits for | Source |
|---|---|---|
| Staff half of manual MoMo on staging: confirm, reject, refund | A sign-in to staging's admin | [Issue 52](https://github.com/WB-DevWorld/CETECH_Medusa/issues/52) |
| Real products on production | ERPNext's production update | [LAUNCH-26-DECEMBER.md](../handover/LAUNCH-26-DECEMBER.md) |
| Practice order, live key, first real order and refund | Owner's typed approval | [LAUNCH-OWNER-TODO.md](../handover/LAUNCH-OWNER-TODO.md) |

## Requests from other teams (after the opening)

| Item | Source |
|---|---|
| Product categories from the PIM: four more addresses for the Bridge's key. Delivery choices by seller | [Issue 53](https://github.com/WB-DevWorld/CETECH_Medusa/issues/53) |
| One calculated delivery option from the central delivery service | [Issue 56](https://github.com/WB-DevWorld/CETECH_Medusa/issues/56) |
| Part deliveries refused when the rest of the stock is promised (Medusa's own behaviour) | [Issue 59](https://github.com/WB-DevWorld/CETECH_Medusa/issues/59) |
| A basket with a pack and its single piece can sell more than the stock. **Built, held until after the opening; must be live before packs are switched on** | [Issue 63](https://github.com/WB-DevWorld/CETECH_Medusa/issues/63) |
| Find a guest's order by its number and phone. **Built, held until after the opening** | [Issue 76](https://github.com/WB-DevWorld/CETECH_Medusa/issues/76) |
| A customer who pays as a promotion ends gets no order. **Built, held until after the opening; no promotions on production before it is live** | [Issue 78](https://github.com/WB-DevWorld/CETECH_Medusa/issues/78) |
| Sale prices for one shop only. **Built, held until after the opening** | [Issue 64](https://github.com/WB-DevWorld/CETECH_Medusa/issues/64) |
| Smallest amounts and steps, a last look before a payment, condition and warranty kept on the order. **Built on `claude/project-thread-5picsz`, held until after the opening** | [Agreed product kinds](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/contracts/PRODUCT_KINDS.md), steps 4 and 5 |
| Refuse goods that may not be sold in the buyer's country, before payment. Waits for the PIM's field | The same page, P7 |
| Trade prices for business customers. **Built (T5 to T7), held until after the opening** | [Issue 64](https://github.com/WB-DevWorld/CETECH_Medusa/issues/64) |
| Mark a fulfilment shipped and delivered with the Bridge's key | Launch status, "What other teams need from us" |

## Our own

| Item | Why | Priority |
|---|---|---|
| Several sellers and US dollars | [PR 54](https://github.com/WB-DevWorld/CETECH_Medusa/pull/54), CM-037 | After the opening |
| Pass `PAYSTACK_RECONCILE` through the compose files, or remove the setting | It is documented as an off switch, but no server receives it. Found 24 Dec by comparing code with [CONFIGURATION.md](../development/CONFIGURATION.md) | Low; needs the owner's approval (`ops/`) |
| Pass `S3_*` in the staging file too | Picture uploads can't be tried on staging | Low; `ops/` |
| Production check that products and Paystack are offered, on the three servers | Staging's outside monitor does it once the owner sets `WATCH_PUBLISHABLE_KEY` there; the servers' own watcher only checks that Medusa reads the shop's data (28 Dec) | Low; `ops/` |
| Snapshot file for the `momo` module's migration | The plan payment module has one, `momo` has not, so the next generated migration may repeat the whole table (**INFERRED**) | Before the next change to that table |
| Smoke tests and sample products refuse production by its address too, not only by `MEDUSA_ENV` on the machine that runs them | [Development guide](../development/DEVELOPMENT_GUIDE.md#scripts); found 24 Dec | Medium |
| Answer 400 and plain words when Paystack refuses an email address (today 500) | Launch status | Medium |
| **Delete Mobile Money screenshots 90 days after the order is closed** (CM-039): a daily job that empties `proof` and keeps the transaction ID and the decision. Settle first: "closed" is completed, cancelled or refunded, whichever comes last, and what counts when staff never complete an order. Dumps keep a copy 30 days longer | R-11. Payment code, so it needs the owner's approval of the exact commit | High, after the opening |
| Events wait for each other: while the Bridge does not answer, each order's message is tried three times and holds up what comes after it, such as a new product's tax lines | Seen 24 Dec in a local test: about 18 orders at once, tax lines more than 30 seconds late | Medium, before many orders a day |
| Update Medusa to 2.25.x, then remove [our patch](../development/DEPENDENCIES.md#updating) | It has migrations and changed cart checks, so it comes after the waiting work, with a run on a copy of the data | High, after the opening |
| Every staff member has the second sign-in step, then `STAFF_SECOND_STEP=required` | [STAFF-SECOND-STEP.md](../handover/STAFF-SECOND-STEP.md); needs the owner's key | Before the opening |
| Error tracking with stack traces | MX-009 | Medium |
| Keyboard and screen-reader check of the three Admin additions | MX-010 | Medium |
| Speed with the real catalogue; payment steps measured | MX-008 | Medium |
| Merge the launch documents into the runbook, mark the rest as history | [Recommendations](../knowledge/RECOMMENDATIONS.md) | After the opening |
| Node 26 types | [PR 30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30), when the servers change Node | Low |

## Later, by the owner's decision

Marketplace backend (CM-010), returns across all systems, a second country, central delivery service, tax-authority invoices, a lowest-price rule. See the [roadmap](../handover/PROJECT-ROADMAP.md) and [recommendations](../knowledge/RECOMMENDATIONS.md).
