# Recommendations

What we think should happen next. None of this is a decision; the owner decides. Launch steps themselves are in [NEXT-ACTIONS.md](../handover/NEXT-ACTIONS.md).

## Now

| # | Do | Why | Done when |
|---|---|---|---|
| 1 | Send **one** real product through the whole chain on production, before the rest | It proves another team's update and our set-up together ([LL-060](LESSONS_LEARNED.md#ll-060)) | Bought with test money, seen as a sales order, cancelled |
| 2 | **Done 24 Dec** ([results](../handover/PRODUCTION-CLUSTER.md)); three rarer losses are left. Break each real server on purpose while the shop is empty | It is free now and costly later ([LL-035](LESSONS_LEARNED.md#ll-035)) | All four rehearsed losses repeated, times written down, no order lost |
| 3 | **Done 23 Dec.** Restore a backup made by the **new** servers | A copy is not a backup ([LL-039](LESSONS_LEARNED.md#ll-039)) | Every table's count equal |
| 4 | **Done 24 Dec.** Import the protection rules for `main` | Checks bind nobody without it ([LL-025](LESSONS_LEARNED.md#ll-025)) | GitHub answers `protected: true` |
| 5 | Finish the staff half of Mobile Money, including Medusa's own buttons | It is the most delicate flow ([LL-016](LESSONS_LEARNED.md#ll-016)) | Confirm, reject and refund pass on staging |
| 6 | Add nothing new until the first real sale | Each addition brings unknowns | The first order is refunded and checked everywhere |

## In the first weeks after the launch

1. ~~Update Medusa and the waiting dependencies.~~ Done 24 Dec, except the Node types ([PR 30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30)).
2. Write the shared table of payment and order states, and have each team test against it ([LL-015](LESSONS_LEARNED.md#ll-015)).
3. ~~Give each sales channel its own return address, label and paid-without-order check.~~ Done 24 Dec (CM-035).
4. ~~Add a test that compares settings used in code with those passed in `ops/`.~~ Done 24 Dec: `test/docs.test.ts` ([LL-031](LESSONS_LEARNED.md#ll-031)).
5. Measure basket and checkout times after each release.
6. Build the deletion of payment screenshots. The period is decided: 90 days after the order is closed (CM-039).
7. Merge the launch documents into the runbook and mark the rest as history.
8. Release the finished code that waited in the agreed order, one piece at a time, and look at staging after each.
9. Give staff's data changes scripts of their own, and keep the seed for new shops ([LL-069](LESSONS_LEARNED.md#ll-069)).
10. Add "failing and hanging" to the tests of every step that runs on a paid order ([LL-068](LESSONS_LEARNED.md#ll-068)).

## Later

- A returns flow, agreed by Matlao, Medusa and ERPNext together.
- A delivery service with real cut-off times, for all shops.
- ~~Customer accounts only after the Medusa update, and only if sign-in stays with one system.~~ Built that way (CM-036).
- A second country: region, currency, tax and payment method are separate decisions.

## Patterns worth copying to other projects

| Pattern | Where |
|---|---|
| Refuse unsafe settings at start | [launch-checks.ts](../../src/lib/launch-checks.ts) |
| A read-only READY or NOT READY script | [launch-readiness.ts](../../src/lib/launch-readiness.ts) |
| Rules in plain files, tested without the framework | [src/lib/](../../src/lib/) and [test/](../../test/) |
| A pretend payment provider for CI | [fake-paystack.cjs](../../scripts/fake-paystack.cjs) |
| Whole journeys as scripts, for CI and staging | [smoke-checkout.mjs](../../scripts/smoke-checkout.mjs), [check-delivery.mjs](../../scripts/check-delivery.mjs), [check-momo.mjs](../../scripts/check-momo.mjs) |
| Approval of one exact commit for risky paths | [owner-gate.mjs](../../scripts/owner-gate.mjs) |
| Limited access for an outside system | [bridge-access.ts](../../src/lib/bridge-access.ts) |
| Compare payments with orders | [paystack-reconcile.ts](../../src/lib/paystack-reconcile.ts) |
| Break a pretend cluster on one machine | [rehearse.sh](../../ops/cluster/rehearse.sh) |
| A quality gate with four honest answers | [QUALITY-GATE.md](../quality/QUALITY-GATE.md) |
| A contract for each partner team | [MATLAO-STOREFRONT-CONTRACT.md](../handover/MATLAO-STOREFRONT-CONTRACT.md) |
