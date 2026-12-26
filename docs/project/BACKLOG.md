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
| A basket with a pack and its single piece can sell more than the stock. **Must be fixed before packs are switched on** | [Issue 63](https://github.com/WB-DevWorld/CETECH_Medusa/issues/63) |
| A customer who pays as a promotion ends gets no order. **Repaired; no promotions on production until the repair is live there** | [Issue 78](https://github.com/WB-DevWorld/CETECH_Medusa/issues/78) |
| Trade prices for business customers | [Issue 64](https://github.com/WB-DevWorld/CETECH_Medusa/issues/64) |
| Mark a fulfilment shipped and delivered with the Bridge's key | Launch status, "What other teams need from us" |

## Our own

| Item | Why | Priority |
|---|---|---|
| Several sellers and US dollars | [PR 54](https://github.com/WB-DevWorld/CETECH_Medusa/pull/54), CM-037 | After the opening |
| A company's own SKU on the order line, and each shop reading only its own part of a product | CM-057, [the fields](../handover/SELLERS-AND-CURRENCIES.md) | After PR 54 |
| An order made as a guest joins the account the customer makes afterwards | The owner's product workflow (26 Dec). Needs an email that AccessLobby has confirmed in the shop's signed note ([today's limits](../handover/SHOP-SIGN-IN.md#not-covered)); to agree with the storefront and AccessLobby teams | After the opening |
| Pass `PAYSTACK_RECONCILE` through the compose files, or remove the setting | It is documented as an off switch, but no server receives it. Found 24 Dec by comparing code with [CONFIGURATION.md](../development/CONFIGURATION.md) | Low; needs the owner's approval (`ops/`) |
| Pass `S3_*` in the staging file too | Picture uploads can't be tried on staging | Low; `ops/` |
| Production check that products and Paystack are offered, on the three servers | The old monitor did this with `MONITOR_PUBLISHABLE_KEY`; the new watcher does not | Medium; `ops/` |
| Snapshot file for the `momo` module's migration | The plan payment module has one, `momo` has not, so the next generated migration may repeat the whole table (**INFERRED**) | Before the next change to that table |
| Smoke tests and sample products refuse production by its address too, not only by `MEDUSA_ENV` on the machine that runs them | [Development guide](../development/DEVELOPMENT_GUIDE.md#scripts); found 24 Dec | Medium |
| Answer 400 and plain words when Paystack refuses an email address (today 500) | Launch status | Medium |
| **Delete Mobile Money screenshots 90 days after the order is closed** (CM-039): a daily job that empties `proof` and keeps the transaction ID and the decision. Settle first: "closed" is completed, cancelled or refunded, whichever comes last, and what counts when staff never complete an order. Dumps keep a copy 30 days longer | R-11. Payment code, so it needs the owner's approval of the exact commit | High, after the opening |
| Error tracking with stack traces | MX-009 | Medium |
| Keyboard and screen-reader check of the three Admin additions | MX-010 | Medium |
| Speed with the real catalogue; payment steps measured | MX-008 | Medium |
| Merge the launch documents into the runbook, mark the rest as history | [Recommendations](../knowledge/RECOMMENDATIONS.md) | After the opening |
| Node 26 types | [PR 30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30), when the servers change Node | Low |

## Later, by the owner's decision

Marketplace backend (CM-010), returns across all systems, a second country, central delivery service, tax-authority invoices, a lowest-price rule. See the [roadmap](../handover/PROJECT-ROADMAP.md) and [recommendations](../knowledge/RECOMMENDATIONS.md).
