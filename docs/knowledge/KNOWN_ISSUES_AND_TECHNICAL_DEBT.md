# Known issues and technical debt

As of 25 Dec 2026. What stops the launch is kept in [OPEN-ISSUES-AND-BLOCKERS.md](../handover/OPEN-ISSUES-AND-BLOCKERS.md) and [NEXT-ACTIONS.md](../handover/NEXT-ACTIONS.md), and findings in [EXPERIENCE-AUDIT.md](../quality/EXPERIENCE-AUDIT.md). This page gathers the longer-lasting ones and says why each exists.

## Not proven yet

| Item | State |
|---|---|
| A real payment | Never taken. Paystack was used in test mode only |
| A refund of a real shop payment | Never tried. Refunding from Medusa Admin exists |
| On the real servers: a cut private network, a wiped disk, a payment during a takeover | Rehearsed on pretend servers only. Losing each server was tested 24 Dec ([results](../handover/PRODUCTION-CLUSTER.md)), and an off-site copy was restored |
| A real loss reported to a person's phone | The alert address is set and a test message arrived (24 Dec). No real loss since |
| Mobile Money: staff confirm, reject, refund | *In progress* on staging. Passed in automatic tests |
| A plan paid with Paystack | Tested against a pretend Paystack only |
| Two sellers, and delivery paid to the rider, in CETECH's own shop | On staging since 24 Dec. Baskets, tax and delivery choices were checked; no paid order with either was recorded by 25 Dec |
| Undoing a bad staging release | Tested against a scratch repository only |
| Speed and load | Measured 24 Dec: good for one shopper, locally and on staging with 11 products; locally, over budget for ten who never pause. 31 Dec, local: 50 shoppers wait 3 to 5 s a step; about 1 s with CM-074, which is built, not released (MX-008) |
| Admin pages with a keyboard or screen reader | Never tested (MX-010) |

## Technical debt in this repository

| Debt | Why it exists | Risk | Pay it back |
|---|---|---|---|
| One region, Ghana in cedis | The first market | Other countries need regions, prices, tax and payment methods | When a second country is decided |
| 25 known weaknesses in packages that Medusa itself brings (`pnpm audit`, 24 Dec) | Only Medusa can move them | Low, read 24 Dec: they are in four packages, and by the code no visitor can reach them. `tar` (22) comes with Medusa's bundler, which only the build command loads; `ajv` and `semver` come with the database migration tool; `cron-parser` reads job times, which are written in our code | With each Medusa update; read the list then ([dependencies](../development/DEPENDENCIES.md)) |
| `PAYSTACK_RECONCILE` is passed by no compose file | Missed when written ([LL-061](LESSONS_LEARNED.md#ll-061)) | The paid-without-order check can't be switched off from Dokploy | With the next change to `ops/` |
| The three servers' watcher does not check Paystack or products | Written for takeovers | An empty shop is seen only from outside | After the launch |
| On staging, containers stay stopped after Docker alone crashes (`restart: unless-stopped` with Docker 28.5) | Seen there on 24 Dec, 20:02 | A person must start them | Production is repaired since 26 Dec ([PR 83](https://github.com/WB-DevWorld/CETECH_Medusa/pull/83)); staging still has the old setting |
| A promotion that ends while a customer pays: charged, no order ([issue 78](https://github.com/WB-DevWorld/CETECH_Medusa/issues/78)) | Medusa checks promotions again when the order is made | None now | Repaired everywhere: on production since 26 Dec ([PR 81](https://github.com/WB-DevWorld/CETECH_Medusa/pull/81)) |
| A pack and loose pieces of the same item in one basket can sell more than the stock ([issue 63](https://github.com/WB-DevWorld/CETECH_Medusa/issues/63)) | Each line was checked alone | None now | Repaired on production since 28 Dec. The shared-stock check comes before packs |
| The backup script removes old dumps even when the new one failed ([issue 74](https://github.com/WB-DevWorld/CETECH_Medusa/issues/74)) | Clean-up runs after every attempt | None now | Repaired on production since 28 Dec |
| Stock that runs out while a payment page is open: the customer pays and gets no order | Medusa reserves stock when the order is made | Our 15-minute check tells staff, who refund in Paystack's dashboard ([staff guide](../handover/STAFF-GUIDE-ORDERS.md)) | A check of late payments, not planned yet |
| Mobile Money screenshots stay in the database; the job that deletes them is built, not deployed | Speed of building | Personal data and size | A clean-up job after the opening: 90 days after the order is closed (CM-039) |
| Uploaded files need a bucket on three servers | Local disk was enough for one | A file uploaded in Admin exists on one server only, until `S3_*` is set. Low since CM-046: Admin takes lists only | Before lists are imported on production |
| Finding a guest's order goes by the publishable key; the asking shop's own `channels` are not compared with it ([SHOP-SIGN-IN.md](../handover/SHOP-SIGN-IN.md)) | `channels` may be left out of the setting | Low: both shops are the group's own | Set `channels` for every shop, then compare, before a business outside the group gets a key |
| Product words in collections, categories, tags, types and basket lines are one set for all shops | Only product pages have a shop's own words (CM-057) | One shop may show the other's wording | With the first product that needs different words there |
| Two baskets of one person, finished at the same moment, can each hold goods for an unpaid Mobile Money order | The rule of one open order looks before the order is made | Goods stay held for up to 30 minutes longer | If it is ever seen |
| The words about Mobile Money always say GHS | Mobile Money is paid in cedis only | None while it is offered in Ghana's region only | When a second currency gets it |
| Delivery cut-off times are words | Medusa's options have no clock | Same-day chosen too late | With the later delivery service |
| Order messages to the Bridge are off (MX-012) | Both sides wait for a secret | Orders arrive hourly | After the launch |
| No error-tracking service (MX-009) | Not decided | Faults are found in logs | After the launch |
| Launch documents overlap | Each thread added one | Out-of-date copies. The [index](../../PROJECT_KNOWLEDGE_INDEX.md) now says which page owns what | Merge them after the launch |

Paid back on 24 Dec: the protection of `main`, each shop's own return address, label and check ([PR 49](https://github.com/WB-DevWorld/CETECH_Medusa/pull/49)), and the held Medusa update ([PR 60](https://github.com/WB-DevWorld/CETECH_Medusa/pull/60)).

## Gaps in the whole system (not this repository alone)

Found by the audit of 19 Dec and still open as far as this review could see:

- **Returns:** the rule is settled (14 days for a change of mind; [staff guide](../handover/STAFF-GUIDE-ORDERS.md)), but no system has a returns flow (MX-005). Staff do it by hand.
- **Tax-authority invoices:** nothing sends them.
- **Lowest-price rules:** no shared engine decides the lowest allowed price.
- **Matlao reads at most 1,000 products** from this Medusa. Enough today.
- **Categories** do not reach the shops yet: the Bridge can send them, and its key may since 28 Dec, but nothing sends them yet ([issue 53](https://github.com/WB-DevWorld/CETECH_Medusa/issues/53)). **Specifications** can come as product metadata, which a shop can show but not filter by.

## Not a bug, but it will surprise you

- A product missing from Medusa is normal: the Bridge sends drafts and a person publishes them.
- Cancelling a paid order in Medusa also refunds it (read in 2.24.0's code).
- An order with Mobile Money exists before any money has arrived.
- `GET /release` answers "unknown" when the server was not built from the release branch.
- A secret scanner may flag examples such as `${NAME:?}`. It reads every commit, so rewording later does not clear it.
