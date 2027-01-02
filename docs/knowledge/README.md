# What this project learned

Every other document: [PROJECT_KNOWLEDGE_INDEX.md](../../PROJECT_KNOWLEDGE_INDEX.md).

For other teams, new contributors and AI agents. It says what was done here, why, what went wrong, and what we would do differently. You do not need to have worked on this project to use it.

**State described:** 23 Dec 2026, 23:50 Ghana time (UTC). The shop is **not launched**. Some work was still running when this was written, and is marked *in progress*. For today's state read the [launch status](../handover/LAUNCH-STATUS.md) and [NEXT-ACTIONS.md](../handover/NEXT-ACTIONS.md).

## Where to start

| You are | Read |
|---|---|
| Short of time | [The ten that matter most](LESSONS_LEARNED.md#the-ten-that-matter-most) |
| Starting a similar project | [WHAT_WE_WOULD_DO_DIFFERENTLY.md](WHAT_WE_WOULD_DO_DIFFERENTLY.md), then [LESSONS_LEARNED.md](LESSONS_LEARNED.md) |
| Building a storefront on this Medusa | [Lessons for storefronts](LESSONS_LEARNED.md#selling-medusa-and-storefronts), then the [storefront contract](../handover/MATLAO-STOREFRONT-CONTRACT.md) |
| An AI agent about to work here | [AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md), after [AGENTS.md](../../AGENTS.md) |
| Deciding what to do next | [RECOMMENDATIONS.md](RECOMMENDATIONS.md) and [KNOWN_ISSUES_AND_TECHNICAL_DEBT.md](KNOWN_ISSUES_AND_TECHNICAL_DEBT.md) |

## The files

| File | What it holds | What it does not repeat |
|---|---|---|
| [PROJECT_HISTORY.md](PROJECT_HISTORY.md) | Each task: why, how, what changed, trouble, outcome, what is left | Dated session notes: [HISTORY.md](../handover/HISTORY.md) |
| [PROJECT_RETROSPECTIVE.md](PROJECT_RETROSPECTIVE.md) | An honest judgement of the work | |
| [LESSONS_LEARNED.md](LESSONS_LEARNED.md) | Numbered lessons (LL-xxx), each tied to the task it came from | |
| [LESSONS_FROM_OTHER_TEAMS.md](LESSONS_FROM_OTHER_TEAMS.md) | What other teams learned, checked against our Medusa: taken over, in place, to do | Their lessons in full |
| [WHAT_WE_WOULD_DO_DIFFERENTLY.md](WHAT_WE_WOULD_DO_DIFFERENTLY.md) | Weaknesses by area, the better way, now or later | |
| [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) | Why the main choices were made and how they turned out | The full list: [DECISION-REGISTER.md](../handover/DECISION-REGISTER.md) (CM-xxx) |
| [KNOWN_ISSUES_AND_TECHNICAL_DEBT.md](KNOWN_ISSUES_AND_TECHNICAL_DEBT.md) | One list of what is open, with links | Findings in detail: [EXPERIENCE-AUDIT.md](../quality/EXPERIENCE-AUDIT.md) (MX-xxx) |
| [RECOMMENDATIONS.md](RECOMMENDATIONS.md) | What to do, in order, and when it counts as done | |
| [KNOWLEDGE_TRANSFER.md](KNOWLEDGE_TRANSFER.md) | For another team: what to learn, reuse, avoid and adopt | Each lesson and pattern in full |
| [AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) | How to work well here as an agent | The rules themselves: [AGENTS.md](../../AGENTS.md) |

Where two documents disagree, the one in `docs/handover/` that owns the fact is right. Correct the other.

## How sure each statement is

- **Verified:** seen in this repository's code, commits, pull requests or automatic checks, or in a check whose result is recorded.
- **Reported:** written down by the person, thread or team that did it. Not checked again for this review.
- **Conclusion:** our reading of the facts. Someone could reasonably read them differently.
- **Recommendation:** what we think should be done. Not a decision.

## What was reviewed

| Source | Covered |
|---|---|
| This repository | Every commit on `main` up to `1dfe477`, all pull requests up to 46, the handover and quality documents, and the code named in these files. There were no GitHub issues then |
| This project's 13 earlier work threads | All read: handover check and staging; Bridge access; production launch; Ghana tax; Paystack keys in Admin (research); the ecosystem audit; "the shop sells everything"; the quality standard; the full review and safeguards; the 26 December plan; Matlao plan payments; the staging update; the three servers |
| The project's main chat | Read from 18 to 23 Dec. The longest pasted messages were shortened by the tool that reads them, so parts of other teams' pasted reports were not seen |
| The Complicated Storefront repository | Its `main` branch and live status page |

**Not reviewed, and not guessed at:**

- The conversations of 14 to 18 Dec in which Medusa was first built, inside the Matlao project. That period comes from commits, the decision register and the handover written then.
- The Delivery Engine project's conversations. Pull requests 32 and 33, and other work its team did here, come from the pull requests themselves.
- Files and screenshots attached to old messages, other than what the threads say about them.
- The live servers and databases. What is said about them is what a thread recorded at the time.
- The other teams' own histories.

## The daily look at lessons

Asked for by the owner on 25 Dec 2026: share all the time, between all teams, and not only at milestones. A scheduled task runs every evening. It:

1. **Writes** what this project learned that day: technical or not, also decisions, wrong assumptions and what went well.
2. **Reads** what is new in the other teams' lessons and on the [shared noticeboard](https://github.com/WB-DevWorld/POII/issues/446), and tests what fits us. The result goes into [LESSONS_FROM_OTHER_TEAMS.md](LESSONS_FROM_OTHER_TEAMS.md).
3. **Tells** the noticeboard the same day when a lesson of ours could cost another team money, data or a day. If it concerns one team only, it tells that team.

**What another team tells us directly is private until they say it may be posted.** Before posting anywhere public, take out where a system runs, how it is reached, its backups and its weak points. If something slips through, delete the comment instead of editing it, because GitHub keeps the old text, and tell the owner.

A day with nothing new ends without a log line. A weakness that is still open on a running system is never written here or on the noticeboard.

## The update every 3 days

Asked for by the owner on 23 Dec 2026. Every third evening the daily task also does the longer review: it looks at what is new since the last line below, corrects documents that merged work made out of date, and sends what is useful for a storefront to the [Complicated Storefront repository](https://github.com/WB-DevWorld/Complicated-Storefront).

Rules for whoever does it, person or agent:

1. New lessons get the next free LL number, at the end of their section. **Never reuse or renumber**, because other repositories link to them.
2. If a lesson turns out wrong, keep its number, say what changed and date it.
3. Move finished items out of the known-issues list, with the pull request that finished them.
4. Nothing new means one line in the log and no invented lessons.
5. This repository is public: no keys, server addresses, dashboard links, names of people or private business details.

| Date | Reviewed up to | What was added |
|---|---|---|
| 23 Dec 2026 | `1dfe477` ([PR 46](https://github.com/WB-DevWorld/CETECH_Medusa/pull/46)) | First version: the whole project from 14 Dec |
| 24 Dec 2026 | corrections only | Statements made out of date by PRs 49, 57, 58 and 60; LL-061 to LL-064; [KNOWLEDGE_TRANSFER.md](KNOWLEDGE_TRANSFER.md) |
| 24 Dec 2026, evening | corrections only | LL-066, and LL-065 with [PR 75](https://github.com/WB-DevWorld/CETECH_Medusa/pull/75); project history up to 24 Dec |
| 25 Dec 2026 | `f57be45` ([PR 83](https://github.com/WB-DevWorld/CETECH_Medusa/pull/83)) | LL-067 to LL-074, dated notes in LL-033 and LL-034, project history of 25 Dec, known issues. Read: merged and open pull requests, issues, failed checks, project notes, and the latest messages of the opening, review, storage, product and CETECH shop threads. Not read in full: the other threads, and the start of the longest ones |
| 25 Dec 2026, late | other teams' lessons | LL-075 to LL-077, corrected restore steps, [LESSONS_FROM_OTHER_TEAMS.md](LESSONS_FROM_OTHER_TEAMS.md), and the daily look |
| 26 Dec 2026 | daily look, up to `de0a770` ([PR 85](https://github.com/WB-DevWorld/CETECH_Medusa/pull/85)) | LL-078 to LL-082; the restore steps changed again; what the other teams answered; production's version and the moved opening. Read: the noticeboard, open pull requests, new issues, failed checks, project notes and the launch thread's latest messages |
| 27 Dec 2026 | daily look, up to `80c54d5` ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99)) | LL-083 to LL-085; LL-023 corrected (several webhook addresses); two rows about Medusa in LL-070; the restore steps say what not to copy; the rest of the five long lessons pages, by title. Tried: a failed restore and a failed database change, on throwaway copies |
| 28 Dec 2026 | daily look and longer review, up to `c72c2a7` ([PR 105](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105)) | LL-091 to LL-094; LL-084 and the restore steps corrected; four facts about Medusa in LL-070; statements that the January release made out of date. Tried on throwaway copies: a failed restore with three settings, and refunds, filters and delivery words in Medusa 2.24.3 |
| 29 Dec 2026 | daily look; nothing was merged since `c72c2a7` | LL-096 and LL-097; two facts about Medusa in LL-070. LL-095 is on another branch. Tried on a throwaway copy: the order of basket lines, database connections cut during saving, and idle connections behind Caddy (that result was wrong: LL-098) |
| 30 Dec 2026 | daily look, `d40421a` ([PR 112](https://github.com/WB-DevWorld/CETECH_Medusa/pull/112)) seen but not yet reviewed in full | LL-098, which corrects a statement of 29 Dec, and LL-099. Tried on a throwaway copy: forms sent at the moment Medusa hangs up, behind Caddy and Traefik |
| 31 Dec 2026 | daily look and longer review, up to `78196ec` ([PR 115](https://github.com/WB-DevWorld/CETECH_Medusa/pull/115)) | LL-105 to LL-108, two rows in LL-070, project history. LL-100 to LL-104 are in [PR 116](https://github.com/WB-DevWorld/CETECH_Medusa/pull/116) and [PR 118](https://github.com/WB-DevWorld/CETECH_Medusa/pull/118). What PR 112 made out of date is corrected on the branch of the audit of 31 Dec, not here. Tried on a throwaway copy: 1 January 2027, Enter held on staff buttons, saves that fail |
| 1 Jan 2027 | daily look and longer review; nothing was merged since `78196ec` | LL-109 to LL-111, three rows in LL-070, one sentence in [DEPENDENCIES.md](../development/DEPENDENCIES.md), project history. Tried on throwaway copies: a payment message and the customer's return at the same moment, a stranger's payment message, an order with a payer and a receiver, and what PostgreSQL's log keeps with four settings. Read: open pull requests, new issue comments, the last runs of every workflow, and the opening and places threads |
| 2 Jan 2027 | daily look; nothing was merged since `78196ec` | No new lesson of our own. One row about other teams' lessons corrected, and five new ones. Tried: how Medusa's server ends with a connection that never asked for anything |
