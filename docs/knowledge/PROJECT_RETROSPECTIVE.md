# Retrospective

An honest judgement of the work from 14 to 23 Dec 2026. The facts are in [PROJECT_HISTORY.md](PROJECT_HISTORY.md). What follows is our **conclusion** unless marked otherwise.

## The short answer

The foundation is sound and unusually well checked for its age. The order of the work was the main weakness: a great deal was built around the shop before one real product or one real payment had passed through it. On 23 Dec there were still no products in production and no real money had been taken.

## What was achieved

- A Medusa 2.24.0 backend with exact-amount Paystack checks, Ghana's tax lines, delivery choices, manual Mobile Money and plan payments. No fork of Medusa.
- A Bridge that can write only what it needs, and rules on the server rather than in a storefront.
- 40 merged pull requests in six days, most small enough to read in one sitting. Staging proven by version. (Verified)
- Production on three servers, rehearsed first, with the old data copied across. (Reported; tests on the real servers are *in progress*)
- Documents good enough for five teams to build against.

## What worked, and should be kept

| Practice | Why it worked |
|---|---|
| One owner for each fact (price, stock, tax) | A disagreement between two systems has one right answer |
| Written contracts between teams, additions only | Matlao, the Bridge and Medusa were built at the same time |
| A decision register with numbers | Later threads did not reopen settled questions, and replaced decisions stayed visible |
| Real journeys in CI | Faults found before staging |
| Refusing unsafe settings at start | Safety did not depend on memory |
| New features off until set up | Merging early was safe |
| Rehearsal on throwaway copies | Update, way back, data copy and takeover all had numbers first |
| Four honest answers in the quality gate | "Unverified" became normal to write, so gaps were visible |
| Asking a team that had done it | Their steps for three servers saved time |

## What did not work well

| Weakness | What it cost |
|---|---|
| Real products came last | A launch evening with nothing to sell |
| Business rules settled after the build started | Two rounds of rework, on seller and tax source |
| Rename done by finding places from memory | Broken pickup, four days later |
| Payment states not agreed between systems | Three teams changed code in launch week |
| Protection described before it existed | `main` was open while the documents spoke of gates |
| Several threads writing the same documents | Conflicts, duplicate numbers, repeated approvals |
| Waiting on sign-ins in series | About ten hours on the busiest day |
| Too many documents | 28 handover files; facts repeated and then out of date |
| Infrastructure changed in launch week | Better resilience, but new unknowns days before the date |

## By area

Each is covered with the better way in [WHAT_WE_WOULD_DO_DIFFERENTLY.md](WHAT_WE_WOULD_DO_DIFFERENTLY.md).

| Area | Judgement |
|---|---|
| Architecture and first plan | Strong separation of systems. Weak on business questions and order of work |
| Code organisation | Strong. Rules in plain files that need no Medusa to test. The Paystack module knows one shop only |
| Workflow | Strong habits, enforced late |
| Technology | Good fit. Medusa's free version needed three guards of our own |
| Components | Few screens, built from Medusa's own parts. Not tested for accessibility |
| Data | Good defaults and safe re-runs. Renames and file storage were gaps |
| Interfaces | The best part of the project |
| Security and speed | Security careful. Speed not measured at all |
| Testing | Strong inside Medusa. Weak across systems, and staff actions came late |
| Documents and communication | Thorough, too long, and sometimes unclear for the person doing the steps |
| Priorities | The weakest area |
| Working together | Good contracts, weak timing |

## What this review cannot judge

The shop has not opened, so nothing here says how it behaves with real customers, real load or real refunds. The three servers have not yet been broken on purpose. Those results belong in the next updates.
