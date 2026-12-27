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

## To do, after the opening

| Lesson | From | What it means for us |
|---|---|---|
| Order with everything a real cart can hold | [Delivery Engine 48](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Our tests cover promotions, tax, delivery and free pickup, but mostly one at a time. Add one order with two products, a promotion, tax and a delivery that is changed to a free one |
| Count the orders when the payment message comes first, and twice | [Delivery Engine, 25 Dec](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/issues/351) | Compare with what [smoke-plans.mjs](../../scripts/smoke-plans.mjs) already does, and add what is missing |
| Prove an erase by searching everything | [Delivery Engine 52](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | When a customer asks to be erased: use an unmistakable name on staging and search every text column |
| Throw away the answer, not the request | [CETECH shop](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#try-again-after-a-lost-answer) | Try each address that saves something twice, with the first answer lost |
| Test approved changes together before they merge | [POII 67](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8100812712) | Done by hand on one local branch ([LL-081](LESSONS_LEARNED.md#ll-081)). A merge queue would do it for us |

## Reported about Medusa, not tried by us

| What Medusa does | Who saw it |
|---|---|
| For a shop, it leaves out the goods of a parcel without an error, even when they are asked for by name. The parcel's own notes come only when all of `*fulfillments` is asked for | [CETECH shop, 26 Dec](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-pretend-answer-that-was-kinder-than-the-real-one) |
| It ignores a filter that it doesn't know and returns everything | [ERPNext L-11](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md) |

## Not for us

Lessons about WordPress, screens, prototypes and uploads belong to the teams that have them. If a storefront asks us, we point to the source above.

## How far we read

26 Dec 2026. Read: the shared noticeboard, all of it; AccessLobby's lessons, all; ERPNext's of 26 December; the storefront's newest. Read in part: Matlao, DonLoft, the Delivery Engine, POII and Tool Tracker. The next looks finish those.
