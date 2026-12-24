# Known issues and technical debt

As of 23 Dec 2026, 23:50. What stops the launch is kept in [OPEN-ISSUES-AND-BLOCKERS.md](../handover/OPEN-ISSUES-AND-BLOCKERS.md) and [NEXT-ACTIONS.md](../handover/NEXT-ACTIONS.md), and findings in [EXPERIENCE-AUDIT.md](../quality/EXPERIENCE-AUDIT.md). This page gathers the longer-lasting ones and says why each exists.

## Not proven yet

| Item | State |
|---|---|
| A real payment | Never taken. Paystack was used in test mode only |
| A refund of a real shop payment | Never tried. Refunding from Medusa Admin exists |
| Losing a real server | *In progress.* Rehearsed on pretend servers only |
| Off-site backup and restore **from the new servers** | *In progress.* It was proven on the earlier production server |
| Mobile Money: staff confirm, reject, refund | *In progress* on staging. Passed in automatic tests |
| A plan paid with Paystack | Tested against a pretend Paystack only |
| Free delivery on large orders | Not tested on staging |
| Undoing a bad staging release | Tested against a scratch repository only |
| Speed and load | Measured only on a local machine, 24 Dec: good for one shopper, over budget for ten who never pause (MX-008) |
| Admin pages with a keyboard or screen reader | Never tested (MX-010) |

## Technical debt in this repository

| Debt | Why it exists | Risk | Pay it back |
|---|---|---|---|
| The Paystack module has one return address and one label ([service.ts](../../src/modules/matlao-paystack/service.ts)) | One shop at first | A second shop's payers return to the wrong shop | Before a second shop takes payment |
| The paid-without-order check knows only Matlao's labels ([paystack-reconcile.ts](../../src/lib/paystack-reconcile.ts)) | Same | A second shop's lost orders go unseen | Same time |
| One region, Ghana in cedis | The first market | Other countries need regions, prices, tax and payment methods | When a second country is decided |
| Medusa 2.24.0 with a known low-risk weakness ([PR 27](https://github.com/WB-DevWorld/CETECH_Medusa/pull/27)) | Held on purpose | Rises when a shop has customer accounts | Soon after the launch |
| Dependency updates 26, 28, 29, 30 and 31 waiting | Held for the launch | They grow harder with time | After the launch, one at a time |
| `main` is not protected | An administrator must import the rules | A failing check can be merged | Now |
| Uploaded files need a bucket on three servers | Local disk was enough for one | A picture uploaded in Admin exists on one server only, until `S3_*` is set | Before staff upload anything |
| Mobile Money screenshots are kept in the database, with no deletion date | Speed of building | Personal data and size | Agree a period, then a clean-up job |
| Delivery cut-off times are words | Medusa's options have no clock | Same-day chosen too late | With the later delivery service |
| Order messages to the Bridge are off (MX-012) | Both sides wait for a secret | Orders arrive hourly | After the launch |
| No error-tracking service (MX-009) | Not decided | Faults are found in logs | After the launch |
| 28 handover files with overlap | Each thread added one | Out-of-date copies | After the launch |

## Gaps in the whole system (not this repository alone)

Found by the audit of 19 Dec and still open as far as this review could see:

- **Returns:** the rule is settled (14 days for a change of mind; [staff guide](../handover/STAFF-GUIDE-ORDERS.md)), but no system has a returns flow (MX-005). Staff do it by hand.
- **Tax-authority invoices:** nothing sends them.
- **Lowest-price rules:** no shared engine decides the lowest allowed price.
- **Matlao reads at most 1,000 products** from this Medusa. Enough today.
- **Categories and specifications** are not sent by the Bridge, so a storefront cannot filter by them.

## Not a bug, but it will surprise you

- A product missing from Medusa is normal: the Bridge sends drafts and a person publishes them.
- Cancelling a paid order in Medusa 2.24.0 also refunds it.
- An order with Mobile Money exists before any money has arrived.
- `GET /release` answers "unknown" when the server was not built from the release branch.
- A secret scanner may flag examples such as `${NAME:?}`. It reads every commit, so rewording later does not clear it.
