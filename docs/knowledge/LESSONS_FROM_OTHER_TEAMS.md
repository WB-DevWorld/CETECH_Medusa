# Lessons from other teams, and what we did with them

Nine teams keep lessons in their own repositories. This page records which of theirs we checked against our Medusa, so that nobody here learns the same thing twice. News between teams goes on the shared noticeboard, [POII issue 446](https://github.com/WB-DevWorld/POII/issues/446), which also lists every team's page.

A lesson is advice. Other teams' statements are *Reported* unless this page says that we tested them. Rules for keeping this page: [README.md](README.md#the-daily-look-at-lessons).

## Taken over

| Lesson | From | What we did |
|---|---|---|
| Try the way back with a backup that is broken | [Delivery Engine 61](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Tested our own command, found the same fault, corrected the restore steps: [LL-075](LESSONS_LEARNED.md#ll-075) |
| Importing a backup is not the same as going back | [Delivery Engine 54](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Tested, true for ours: [LL-076](LESSONS_LEARNED.md#ll-076) |
| A restore brings back what people had ended | [AccessLobby 66](https://github.com/WB-DevWorld/AccessLobby/blob/main/docs/handoff/LESSONS_LEARNED.md), [DonLoft 26](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md), [POII L-58](https://github.com/WB-DevWorld/POII/blob/main/docs/lessons/LESSONS_LEARNED.md) | Tested, true for ours: [LL-076](LESSONS_LEARNED.md#ll-076) |
| Restore beside the database in use, never over it | [AccessLobby 73 and 74](https://github.com/WB-DevWorld/AccessLobby/blob/main/docs/handoff/LESSONS_LEARNED.md) | Tested, true for ours. The restore steps are changed again: [LL-078](LESSONS_LEARNED.md#ll-078) |
| Output through `tee` hides a failure | [DonLoft 37](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Looked, and found a check of ours that could not fail: [LL-080](LESSONS_LEARNED.md#ll-080). Repaired in [PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99) |
| Rehearse everything off, then on | [AccessLobby 21](https://github.com/WB-DevWorld/AccessLobby/blob/main/docs/handoff/LESSONS_LEARNED.md) | Done on pretend servers on 25 Dec; they come back by themselves ([result](../handover/PRODUCTION-CLUSTER.md#all-three-off-at-once)) |
| Declined, then paid on the same page | [Matlao, issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98) | True for ours. Repaired in [PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99), on production since 26 Dec, 21:57: [LL-079](LESSONS_LEARNED.md#ll-079) |
| An error message can carry customers' data | [AccessLobby, 27 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8125989734) | Tested, true for ours, also with a cut-off file: [LL-084](LESSONS_LEARNED.md#ll-084) |
| What another team tells you directly is private until they say it may be posted | [ERPNext L-94](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8103135591) | Taken over as a rule for [this folder and the noticeboard](README.md#the-daily-look-at-lessons) |
| `terse` is not enough; use `log_min_messages=fatal` for a restore | [AccessLobby, 27 Dec, corrected](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8129713271); [CETECH shop, cut-off files](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8162201941) | Tested, true for ours, and only for the database's administrator. [LL-084](LESSONS_LEARNED.md#ll-084) and the [restore steps](../handover/DEPLOYMENT-AND-INFRASTRUCTURE.md#backups-and-restore) are corrected |
| Medusa answers 200 and doesn't make the change | [CETECH shop, 28 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-change-that-medusa-took-and-didnt-make) | Tested, true for ours: [LL-070](LESSONS_LEARNED.md#ll-070). Our own scripts don't change those words that way |
| A filter that Medusa doesn't know returns everything | [ERPNext L-11](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Tested on 28 Dec, true for the Admin's list of orders, not for the shop's list of products: [LL-070](LESSONS_LEARNED.md#ll-070) |
| Medusa sends a basket's lines without an order | [CETECH shop, 29 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-basket-that-shuffled-its-lines) | Tested, true for ours: [LL-070](LESSONS_LEARNED.md#ll-070). Every shop sorts them itself |
| The server that answers should be the last to close an idle connection; a form can be lost | [Matlao, 29 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8198396182), [AccessLobby, 29 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8199475496) | Tested twice. Our first test looked at the wrong moment and found nothing; the second one shows it: [LL-098](LESSONS_LEARNED.md#ll-098) |
| Asking and confirming must be two presses; the browser's own question answers itself | [Matlao, 29 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8198396182), [CETECH shop, 30 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8236223925) | Tested with a real key: true for `confirm()`, not for Medusa's own question ([LL-070](LESSONS_LEARNED.md#ll-070)). Handed on for a coming release |
| Your tools print errors too, with what a person typed | [CETECH shop, 29 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8198978638) | Tested, true for Medusa's log, not for its answer to the shopper: [LL-070](LESSONS_LEARNED.md#ll-070). Our alerts leave the values out since 28 Dec ([LL-089](LESSONS_LEARNED.md#ll-089)) |
| Try the turn of the year before it comes | [ERPNext L-148](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Done on 31 Dec, nothing to repair: [LL-105](LESSONS_LEARNED.md#ll-105) |

## Checked, and already in place here

| Lesson | From | Where it stands here |
|---|---|---|
| Never cancel a run on the main branch | [Matlao L-31](https://github.com/WB-DevWorld/ContentDomains/blob/main/docs/retrospective/LESSONS_LEARNED.md) | [commerce.yml](../../.github/workflows/commerce.yml) cancels old runs on pull requests only |
| A re-run replays the past | [POII L-05](https://github.com/WB-DevWorld/POII/blob/main/docs/lessons/LESSONS_LEARNED.md) | [staging.yml](../../.github/workflows/staging.yml) skips a commit that is older than the one on staging |
| Success was recorded although the dump was empty | [DonLoft 9](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | [backup.sh](../../ops/backup.sh) gives a dump its name only after it succeeded, and the monitor looks at the age of the newest one |
| Ask what a second copy would do | [DonLoft 17](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Locks and scheduled jobs are kept in Redis, which all servers share |
| A green check must prove which version runs | [DonLoft 11](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | The staging release waits until the server names the new commit |
| Limit container logs from the first day | [AccessLobby 78](https://github.com/WB-DevWorld/AccessLobby/blob/main/docs/handoff/LESSONS_LEARNED.md) | Every service in our compose files keeps at most five files of 20 MB |
| A command that fails inside `<( … )` is not noticed | [Delivery Engine](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8086806255) | None of our scripts uses that form |
| A database update that fails leaves the app switched off | [Tool Tracker](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8102500654), [AccessLobby](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8102540612), [DonLoft 38](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Half true for ours. Medusa undoes the failed change and the version before starts again ([tested](LESSONS_LEARNED.md#ll-070)). Until somebody puts that version back, one server alone is down. Production's three are updated one at a time, the standbys first, so the others keep selling (read, not tried with a failing change) |
| Everything that waits needs a limit; a partner can stay silent | [POII L-21](https://github.com/WB-DevWorld/POII/blob/main/docs/lessons/LESSONS_LEARNED.md), [Matlao, 26 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8101996734) | True for our Paystack calls until 26 Dec, repaired: [LL-083](LESSONS_LEARNED.md#ll-083) |
| Look every day for money without an order | [ERPNext, 27 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8129085630) | A job compares Paystack with our orders every 15 minutes ([LL-021](LESSONS_LEARNED.md#ll-021)) |
| Count how often a planned job really runs | [CETECH shop, 27 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8129358838) | Known since 18 Dec: GitHub ran our 15-minute check four or five times a day. It is the second opinion only; our own servers do the watching ([LL-032](LESSONS_LEARNED.md#ll-032)) |
| A message is only a hint; read the record itself | [ERPNext L-13](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Our order messages carry the order's number and states, and the receiver reads the order |
| A good copy can fail on a new server, because it names roles of the old one | [CETECH shop, 28 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#good-copies-that-a-new-server-could-not-have-used) | Our steps use `--no-owner` and one user, and a rehearsal on 28 Dec started from empty pretend servers |
| A database connection that is cut can end the program | [DonLoft 57](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md), [Matlao, 28 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8163624839) | Tried on 29 Dec, not true for Medusa 2.24.3: it stays up ([LL-070](LESSONS_LEARNED.md#ll-070)) |
| Mobile money offered to somebody abroad, because the price was in cedis | [Delivery Engine 97](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | In Medusa a payment method belongs to a region, and our region with cedis holds Ghana only |
| GitHub's machines brought another Node than the one we ship | [CETECH shop, 29 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8198978638) | Our workflows read `.node-version`, which says 24, as the Dockerfile does. No test compares the two |
| "Is it paid already?", asked twice in one moment, gets "no" twice | [ERPNext L-118](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Read, not tried again: changes to one order take turns (CM-068), and the same basket gives the same order |
| A server that ignores the stop signal, or ends too late | [Tool Tracker](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8233644527), [AccessLobby](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8234058726), [DonLoft](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8234023787), 30 Dec | Medusa's containers start with `init: true` and get 45 seconds. Told to stop while a request ran, it answered and ended 0.2 seconds later (30 Dec, one machine, not in Docker) |
| A new standard value doesn't reach a server that has saved the old one | [Matlao L-65](https://github.com/WB-DevWorld/ContentDomains/blob/main/docs/retrospective/LESSONS_LEARNED.md) | Known here: delivery words and plans live in the database, and a release that changes them names the script to run again |
| Goals for speed, and more than one visitor | [ERPNext, 31 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8257257799), [CETECH shop, 31 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8263824338) | Measured here on the same day, with a repair for busy times in [PR 118](https://github.com/WB-DevWorld/CETECH_Medusa/pull/118), not merged |

## To do, after the opening

| Lesson | From | What it means for us |
|---|---|---|
| Order with everything a real cart can hold | [Delivery Engine 48](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Our tests cover promotions, tax, delivery and free pickup, but mostly one at a time. Add one order with two products, a promotion, tax and a delivery that is changed to a free one |
| Count the orders when the payment message comes first, and twice | [Delivery Engine, 25 Dec](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/issues/351) | Compare with what [smoke-plans.mjs](../../scripts/smoke-plans.mjs) already does, and add what is missing |
| Prove an erase by searching everything | [Delivery Engine 52](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | When a customer asks to be erased: use an unmistakable name on staging and search every text column |
| Throw away the answer, not the request | [CETECH shop](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#try-again-after-a-lost-answer) | Try each address that saves something twice, with the first answer lost |
| Test approved changes together before they merge | [POII 67](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8100812712) | Done by hand on one local branch ([LL-081](LESSONS_LEARNED.md#ll-081)). A merge queue would do it for us |
| Try the first day on a shop that already sells | [Delivery Engine 85](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Before a larger update of an open shop: rehearse it on a copy with old orders, not only on a fresh database |
| A charge of nothing is a case of its own | [Delivery Engine 57](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Add free delivery **with tax** to the order with everything in it, above |
| A script installed by hand is not live when it is merged | [Tool Tracker L-092](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8129714564) | Compare the settings that were typed on our servers by hand with the ones in the repository |
| Let people agree to exactly what they saw | [Matlao, 28 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8134201936) | A changed total is refused once before payment ([LL-067](LESSONS_LEARNED.md#ll-067)). Not looked at yet for a refund in Admin |
| A container can lose files that it was given from the repository at the next Dokploy deployment | [AccessLobby 118](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8163313881) | Our databases, web server and watcher read theirs when they start, and a restart is said to repair it. Compare the folder's number inside and outside after the next deployment |
| Records that are switched off still cost time | [Delivery Engine, 31 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8258243067), [CETECH shop, 31 Dec](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8263824338) | Medusa reads delivery choices that are switched off, too (read by the CETECH shop's team). Set prices, choices and offers up ten times, and time a basket before and after. Listed in [PR 118](https://github.com/WB-DevWorld/CETECH_Medusa/pull/118) |
| Try the exact list of switches a site will get | [ERPNext L-137](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Our checks run with nearly everything on. Run one purchase with the switches as they stand on production |

## Reported about Medusa, not tried by us

| What Medusa does | Who saw it |
|---|---|
| For a shop, it leaves out the goods of a parcel without an error, even when they are asked for by name. The parcel's own notes come only when all of `*fulfillments` is asked for | [CETECH shop, 26 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-pretend-answer-that-was-kinder-than-the-real-one) |
| It keeps a delivery whose goods have left the basket, and charges both when another is added. Seen with two sellers | [CETECH shop, 28 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-delivery-that-stayed-after-its-goods-had-left-the-basket) |
| Shoppers can write a basket's metadata, and it goes along to the order: never let it decide whose an order is | [CETECH shop, 28 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-name-on-the-order-that-the-customer-could-write) |
| A version added through the product's whole list has no stock item, so its stock is never counted. `variants/batch` makes one | [CETECH shop, 28 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-new-version-of-a-product-that-medusa-never-counted) |

## Not for us

Lessons about WordPress, screens, prototypes and uploads belong to the teams that have them. If a storefront asks us, we point to the source above.

## How far we read

31 Dec 2026: the shared noticeboard up to 19:48 UTC; in full what was added on 30 and 31 December to the lessons of the CETECH shop, ERPNext (L-134 to L-150), Matlao and DonLoft (71 and 72). Nothing new from the Delivery Engine and AccessLobby on the branches we read.

30 Dec 2026: the shared noticeboard up to 20:12 UTC; ERPNext's L-116 to L-133 and the newest of the CETECH shop, by title or in short; DonLoft's 63 to 70 and Matlao's 59 to 62 by title.

29 Dec 2026: the shared noticeboard up to 20:09 UTC; what is new in the lessons of the CETECH shop, the Delivery Engine, AccessLobby, DonLoft and Matlao, by title, and in full those that could touch Medusa.

28 Dec 2026: the shared noticeboard up to 19:59 UTC, and the lessons it names about Medusa, databases and releases.

27 Dec 2026. Read: the shared noticeboard up to 20:08 UTC; AccessLobby's lessons up to 26 December; ERPNext's of 26 and 27 December; the storefront's newest. Of Matlao, DonLoft, the Delivery Engine, POII and Tool Tracker: every title, and in full those that could touch a backend, payments, data, releases or work between teams. Lessons about screens, WordPress and pictures we know by title only.
