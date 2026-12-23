# Launch status: Medusa, for 26 December 2026

**Live copy:** [on the status branch](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md), updated about every 15 minutes until the launch. The copy on `main` is only as new as the last merge, because every push to `main` releases to staging.

**Last updated: 23 Dec 2026, 10:39 Ghana time (UTC).** Other teams' repositories last read: 23 Dec, 10:34.

Status words: planned, built, merged, deployed, tested, accepted, production-ready. Nothing below is called done without the evidence beside it.

## Readiness

| Part | State | What decides it |
|---|---|---|
| **Shop goods, paid with Paystack** | **Not ready.** Medusa's code is merged; production still runs the 19 Dec version on a test key, with no products at the last check (19 Dec) | Launch goods in ERPNext and on production; the production update; a practice order; the owner's GO |
| **Manual MoMo** | **Not ready.** Built, not merged (PR 33) | The owner's yes; Matlao's screen; ERPNext's update; a person to check payments |
| **Matlao's plans through Medusa** | **Not ready.** Medusa's part merged, switched off | Matlao's part; ERPNext's set-up on production; a test on staging |

Go or no-go for each, separately: proposed for Thursday 24 Dec, 18:00.

## What this repository owns

The Medusa backend: catalogue as the Bridge sends it, baskets, delivery prices, tax lines, Paystack, orders, refunds, its staging and production set-up, backups and monitoring. Not the Matlao shop (ContentDomains), ERPNext, the PIM or the Commerce Bridge.

## Completed

| What | Evidence |
|---|---|
| Delivery choices and pickup address (CM-031) | PR 32, `b9eddf1`. Merged, CI green |
| Matlao plan payments, switched off (CM-032) | PR 34, `18c88d1`. Merged, CI green with a pretend Paystack |
| Owner's-approval check repaired | PR 35, `585f7d4` |
| Staff guide and staging test for MoMo and delivery | PR 36, `70f6658`. Written; the staging test is not run |
| Production update rehearsed on a throwaway database, going back included | 23 Dec, from `560d7c9` to `70f6658`: LAUNCH-26-DECEMBER.md |
| Launch documents rewritten for 26 Dec; staff guide for orders and refunds | PR 37, `ee75eea`. Merged, checks green |
| Checks on `main` `70f6658` | GitHub: Commerce green, Release to staging green. Local: types, 83 of 83 tests, build |

## In progress

| What | Where |
|---|---|
| Manual MoMo (CM-033) | PR 33 at `4cd9df3`: commerce and image checks green, no conflicts. The owner's-approval check waits for the owner |

## Outstanding, ours

| What | Waits for |
|---|---|
| Staging runs a commit we can prove, with the new delivery choices | The owner: Dokploy branch and the seed. `/health` answers OK; `/release` answers `unknown` |
| Staging test of delivery, then MoMo | The line above; PR 33 for MoMo |
| Production update, set-up scripts, practice order, live key | The owner's typed approval for each; products |
| Medusa 2.24.3 (CVE-2026-154363, low for us) | After the launch |
| Dependabot PRs 26, 28, 29, 30, 31 | After the launch: they change dependencies |

## Blocked: needs the owner

[LAUNCH-OWNER-TODO.md](LAUNCH-OWNER-TODO.md) is the full list. First: the staging set-up (items 7 and 8), the MoMo merge (6), who checks MoMo (5), who packs and answers customers (3).

## What we need from other teams

| Team | Need | Seen in its repository |
|---|---|---|
| Matlao (ContentDomains `7f0bdd2`) | Show the new delivery choices, not only `cb-delivery` and `cb-pickup` | Not seen |
| Matlao | MoMo waiting screen; do not mark an order paid until Medusa says `confirmed` | Not seen. Today a placed order is marked paid |
| Matlao | Plan payments through Medusa (MATLAO-PLAN-PAYMENTS.md, section 4) | Not seen |
| Matlao | Switch the production shop on, on the day | Off |
| ERPNext (CETECH-ERPNext `b0cda3d`) | Trial on a fresh copy of production; practice orders; production update | Runbook written; the trial and practice orders are marked "Not done" |
| ERPNext | The launch goods, counted, with stock in the shop's store | "Not done" |
| Bridge (`677b33f`, 0.21.0) | On production, before MoMo is switched on: it waits for a confirmed payment | Released; production records 0.15.2 |
| PIM (`853a668`, 0.28.0) | On production with the launch goods approved | Released; production records 0.21.0 |

## What other teams need from us

| Team | Need | State |
|---|---|---|
| ERPNext | The plan company on a Medusa stock location **before** it sends that company's tax lines (its runbook, part B, step 10) | Script ready and tried on the rehearsal database; run on production on the owner's word |
| ERPNext | A practice order of each kind on staging | Ready for Paystack; MoMo needs PR 33 |
| Matlao | The contract for delivery, plans and MoMo | Delivery and plans are on `main`; MoMo is in PR 33 |

## Risks

1. **Time.** The ERPNext production trial, the goods count and Matlao's three parts are all still to do, with a public holiday on 25 Dec.
2. **The shop at launch may show only the old GHS 30 Delivery**, if Matlao's part is not ready.
3. **Staging can't be proven** to run the latest version until the owner changes its branch.
4. No real money has been taken or refunded through Medusa yet. The first live order is the test.

## Update log

Newest first.

| Time (23 Dec, Ghana) | What changed |
|---|---|
| 10:39 | PR 37 merged as `ee75eea` (documents only). PR 33 still merges cleanly with it. The 15-minute and 30-minute routine starts at 10:47 |
| 10:36 | First version. Production update rehearsed; launch documents rewritten; PR 33 green and waiting for the owner. Read the four other repositories: ERPNext added its production runbook (`b0cda3d`), Bridge fixed picture messages (`677b33f`, no effect on us), Matlao and PIM unchanged since 10:06 and 01:30 |
