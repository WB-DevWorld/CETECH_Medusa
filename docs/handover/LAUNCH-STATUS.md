# Launch status: Medusa, for 26 December 2026

**Live copy:** [on the status branch](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md), updated about every 15 minutes until the launch. The copy on `main` is only as new as the last merge, because every push to `main` releases to staging.

**Last updated: 23 Dec 2026, 10:44 Ghana time (UTC).** Other teams' repositories last read, branches included: 23 Dec, 10:43.

Status words: planned, built, merged, deployed, tested, accepted, production-ready. Nothing below is called done without the evidence beside it.

## Readiness

| Part | State | What decides it |
|---|---|---|
| **Shop goods, paid with Paystack** | **Not ready.** Medusa's code is merged; production still runs the 19 Dec version on a test key, with no products at the last check (19 Dec) | Launch goods in ERPNext and on production; the production update; a practice order; the owner's GO |
| **Manual MoMo** | **Not ready.** Built, not merged (PR 33) | The owner's yes; Matlao's screen merged; ERPNext's update; a person to check payments |
| **Matlao's plans through Medusa** | **Not ready.** Medusa's part merged, switched off | Matlao's part merged; the plan set-up on staging and production; a test on staging |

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

[LAUNCH-OWNER-TODO.md](LAUNCH-OWNER-TODO.md) is the full list. First: the staging set-up (items 7 to 9), the MoMo merge (6), who checks MoMo (5), who packs and answers customers (3).

## What we need from other teams

| Team | Need | Seen in its repository |
|---|---|---|
| Matlao | New delivery choices and the MoMo screen (its M-151) | **Built on a branch** (`claude/project-thread-gp5ecy`, `0ca508f`), not merged. We read it against our contract: option codes, prices, the MoMo calls and "not paid until confirmed" match |
| Matlao | Plan payments through Medusa (its M-150) | **Built on a branch** (`claude/project-thread-e6eozw`, `b956fb0`), not merged. Its calls and signature check match ours; its team reports a run against our code with a pretend Paystack |
| Matlao | Merge and release both to staging, then switch the production shop on, on the day | Not yet |
| ERPNext | Practice orders on staging | Not done; it waits for us (below) |
| ERPNext | The launch goods, counted, with stock in the shop's store | Waits for the owner's count. The booking script is ready |
| ERPNext, Bridge, PIM | Production update to PIM 0.28.0 and Bridge 0.21.0 | **Rehearsed** on a copy of production's data, 23 Dec, clean. Not run on production |

## What other teams need from us

| Team | Need | State |
|---|---|---|
| ERPNext | On **staging**: the plan company and the plans set up (`add-company.js`, `matlao-plans.js`) | Scripts ready. Waits for the owner to run them (LAUNCH-OWNER-TODO.md, item 9); we have no access to the server's terminal |
| ERPNext, Matlao | Manual MoMo merged (PR 33) and on staging | Checks green. Waits for the owner's yes |
| ERPNext | On **production**: the plan company before it sends that company's tax lines (its runbook, part B, step 11) | Planned in LAUNCH-26-DECEMBER.md, part 2 |
| Matlao | The seed on production before its new delivery choices go live | Planned in LAUNCH-26-DECEMBER.md, part 2 |

**Other teams' status pages:** [ERPNext, PIM and Bridge](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/claude/launch-status/docs/status/LAUNCH_STATUS.md). Matlao: no launch page for 26 December found yet (`docs/LAUNCH-STATUS.md` there is from 11 December); we read its branches instead.

## Risks

1. **Time.** The goods count, the practice orders and Matlao's two merges are still to do, with a public holiday on 25 Dec.
2. **The shop at launch may show only the old GHS 30 Delivery**, if Matlao's branch is not merged and released.
3. **Staging can't be proven** to run the latest version until the owner changes its branch.
4. No real money has been taken or refunded through Medusa yet. The first live order is the test.

## Update log

Newest first.

| Time (23 Dec, Ghana) | What changed |
|---|---|
| 10:44 | **Correction:** the first version read only the other teams' `main` branches and said Matlao's parts were not seen. They are built on two branches; we read both against our contract and they match. ERPNext published its status page and rehearsed its production update (`08a5c9d`). It needs the plan company on staging: added to the owner's list |
| 10:39 | PR 37 merged as `ee75eea` (documents only). PR 33 still merges cleanly with it. The 15-minute and 30-minute routine starts at 10:47 |
| 10:36 | First version. Production update rehearsed; launch documents rewritten; PR 33 green and waiting for the owner. Read the four other repositories: ERPNext added its production runbook (`b0cda3d`), Bridge fixed picture messages (`677b33f`, no effect on us), Matlao and PIM unchanged since 10:06 and 01:30 |
