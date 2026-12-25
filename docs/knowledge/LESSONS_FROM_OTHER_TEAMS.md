# Lessons from other teams, and what we did with them

Nine teams keep lessons in their own repositories. This page records which of theirs we checked against our Medusa, so that nobody here learns the same thing twice. News between teams goes on the shared noticeboard, [POII issue 446](https://github.com/WB-DevWorld/POII/issues/446), which also lists every team's page.

A lesson is advice. Other teams' statements are *Reported* unless this page says that we tested them. Rules for keeping this page: [README.md](README.md#the-daily-look-at-lessons).

## Taken over

| Lesson | From | What we did |
|---|---|---|
| Try the way back with a backup that is broken | [Delivery Engine 61](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Tested our own command, found the same fault, corrected the restore steps: [LL-075](LESSONS_LEARNED.md#ll-075) |
| Importing a backup is not the same as going back | [Delivery Engine 54](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Tested, true for ours: [LL-076](LESSONS_LEARNED.md#ll-076) |
| A restore brings back what people had ended | [AccessLobby 66](https://github.com/WB-DevWorld/AccessLobby/blob/main/docs/handoff/LESSONS_LEARNED.md), [DonLoft 26](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md), [POII L-58](https://github.com/WB-DevWorld/POII/blob/main/docs/lessons/LESSONS_LEARNED.md) | Tested, true for ours: [LL-076](LESSONS_LEARNED.md#ll-076) |

## Checked, and already in place here

| Lesson | From | Where it stands here |
|---|---|---|
| Never cancel a run on the main branch | [Matlao L-31](https://github.com/WB-DevWorld/ContentDomains/blob/main/docs/retrospective/LESSONS_LEARNED.md) | [commerce.yml](../../.github/workflows/commerce.yml) cancels old runs on pull requests only |
| A re-run replays the past | [POII L-05](https://github.com/WB-DevWorld/POII/blob/main/docs/lessons/LESSONS_LEARNED.md) | [staging.yml](../../.github/workflows/staging.yml) skips a commit that is older than the one on staging |
| Success was recorded although the dump was empty | [DonLoft 9](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | [backup.sh](../../ops/backup.sh) gives a dump its name only after it succeeded, and the monitor looks at the age of the newest one |
| Ask what a second copy would do | [DonLoft 17](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | Locks and scheduled jobs are kept in Redis, which all servers share |
| A green check must prove which version runs | [DonLoft 11](https://github.com/WB-DevWorld/DonLoft/blob/main/docs/knowledge/LESSONS_LEARNED.md) | The staging release waits until the server names the new commit |

## To do, after the opening

| Lesson | From | What it means for us |
|---|---|---|
| Order with everything a real cart can hold | [Delivery Engine 48](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | Our tests cover promotions, tax, delivery and free pickup, but mostly one at a time. Add one order with two products, a promotion, tax and a delivery that is changed to a free one |
| Count the orders when the payment message comes first, and twice | [Delivery Engine, 25 Dec](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/issues/351) | Compare with what [smoke-plans.mjs](../../scripts/smoke-plans.mjs) already does, and add what is missing |
| Prove an erase by searching everything | [Delivery Engine 52](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md) | When a customer asks to be erased: use an unmistakable name on staging and search every text column |

## Not for us

Lessons about WordPress, screens, prototypes and uploads belong to the teams that have them. If a storefront asks us, we point to the source above.

## How far we read

25 Dec 2026. Read: the lessons of AccessLobby, and most of Matlao's, ERPNext's and DonLoft's. Read only in part: Tool Tracker, POII, the storefront and the Delivery Engine. The next looks finish those.
