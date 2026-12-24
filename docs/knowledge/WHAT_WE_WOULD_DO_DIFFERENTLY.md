# What we would do differently

Each area answers five questions: what could be better, why the first way fell short, the better way, what it gives, and whether to do it **now**, **after the launch**, or **next project** only. Facts: [PROJECT_HISTORY.md](PROJECT_HISTORY.md). Lessons: [LESSONS_LEARNED.md](LESSONS_LEARNED.md).

## If we started again tomorrow

1. **Day 1, questions.** Who sells, whose account, who sets tax and price, what is returnable, which payment states exist. One page, answered by the owner.
2. **Day 1, protection.** `main` protected, checks required, `/release` address, one release path to staging. Before features.
3. **Day 2, one real thing.** One real product from ERPNext, sold on staging, paid with a test card, arriving as a sales order, then refunded. Nothing else until that works.
4. **Then widen.** Tax, delivery, Mobile Money and plans, each through that same path.
5. **Servers early.** Decide one server or three before the first production deploy, and break it on purpose while it is empty.
6. **One live payment, small and refunded, well before the date.**

## 1. Architecture and first plan

- **Better:** settle business rules before the data model.
- **Why ours fell short:** we designed for two sellers with separate baskets, then for tax set in Medusa. Both were replaced within a week.
- **Improved way:** a one-page list of business questions, each with an owner and an answer, before the first table. Separate "seller" from "supplier" from the start.
- **Gives:** no rework of baskets, tax or books, and other teams get stable meanings.
- **When:** next project. Here: keep new sellers out until the same page exists for them.

## 2. Code organisation

- **Better:** no shop's name inside shared modules.
- **Why ours fell short:** Matlao was the only shop, so its label and return address went into the Paystack module.
- **Improved way:** settings for each sales channel (return address, label, reconcile rule), read by one shared module.
- **Gives:** a second storefront is set-up, not a rewrite.
- **When:** before a second storefront takes payment. Not in launch week. **Since then:** done on 24 Dec, for the CETECH shop ([PR 49](https://github.com/WB-DevWorld/CETECH_Medusa/pull/49), CM-035).

## 3. Workflow

- **Better:** protection that is switched on, not only written.
- **Why ours fell short:** the first push-to-deploy came on 18 Dec, the gates on 23 Dec, and `main` was still unprotected that night.
- **Improved way:** rules on the branch, required checks and a release branch in the first hour, tested with one deliberate failure.
- **Gives:** agents can merge more alone, with less risk.
- **When:** **now**. The rules file exists ([ruleset-main.json](../../.github/ruleset-main.json)); an administrator imports it. **Since then:** done on 24 Dec.

## 4. Technology

- **Better:** list what the free version lacks before choosing it.
- **Why ours fell short:** limited keys, channel checks and paid-without-order checks were found while building.
- **Improved way:** half a day trying the five riskiest things (keys, channels, mixed baskets, refunds, webhooks) before committing.
- **Gives:** guards become planned work.
- **When:** next project. We would still choose Medusa, and we would still wrap the Paystack plugin.

## 5. Components and reuse

- **Better:** treat staff pages as part of the feature.
- **Why ours fell short:** staff pages were added when someone was stuck in a terminal, and none was tested with a keyboard or screen reader.
- **Improved way:** for each feature, name who operates it and give them one page, with an accessibility check in the same pull request.
- **Gives:** fewer mistakes, and no dependence on terminals.
- **When:** after the launch (MX-010).

## 6. Data

- **Better:** identifiers that never carry a business name.
- **Why ours fell short:** `consolidated` was used as code, label and delivery type. A rename then had to find them all, and missed two.
- **Improved way:** a fixed neutral id, with the short word as a label. Any rename ships with a search of a full dump.
- **Gives:** renames cannot break a shop.
- **When:** next project. Here: do not rename again without that search.

## 7. Interfaces

- **Better:** one shared table of payment and order states.
- **Why ours fell short:** each contract was good, but "paid" meant different things in three of them.
- **Improved way:** a table of state, meaning, who may set it, and what each system may do, plus one test in each repository that follows it.
- **Gives:** new payment methods do not surprise anyone.
- **When:** **now, as a document**; tests after the launch.

## 8. Security and speed

- **Better:** measure speed from the first week.
- **Why ours fell short:** we drafted speed targets and never measured them (MX-008).
- **Improved way:** record basket, delivery and checkout times in the staging check after each release.
- **Gives:** a slow change is seen the day it is made.
- **When:** after the launch, with the Medusa update held in [PR 27](https://github.com/WB-DevWorld/CETECH_Medusa/pull/27).

## 9. Testing

- **Better:** follow one order through all systems, including what staff do.
- **Why ours fell short:** our own tests stop at Medusa's edge, and staff actions were tested last.
- **Improved way:** a short list of whole journeys (buy, Mobile Money confirm, reject, cancel, refund, mixed basket with every delivery choice), run on staging for each launch version.
- **Gives:** the faults of 20 and 23 Dec would have shown at once.
- **When:** **now**, before opening. It is part of the [launch plan](../handover/LAUNCH-26-DECEMBER.md).

## 10. Documents and communication

- **Better:** fewer files, shorter, one owner for each fact.
- **Why ours fell short:** each thread added a file. The payments document, for example, still said five days later that no Paystack test charge had ever run.
- **Improved way:** one current page, one register, one contract for each partner, one runbook. Everything else is history. Steps for people are one screen at a time.
- **Gives:** people trust what they read.
- **When:** after the launch. Merge the launch files into the runbook then.

## 11. Priorities and time

- **Better:** work backwards from the first real sale.
- **Why ours fell short:** we did what we could do alone, very fast, while the thing that decided the date belonged to someone else.
- **Improved way:** each morning ask "what is the earliest thing that could stop the first sale?" and work on that, or on helping the team that has it. No new scope in the last week without naming what it delays.
- **Gives:** a date that means something.
- **When:** **now**.

## 12. Working together

- **Better:** agree on order before starting work side by side.
- **Why ours fell short:** three features changed the same files on the same day, each needing its own approval again after the others merged.
- **Improved way:** one thread owns merges; numbers and shared files are reserved; approvals are asked for last; sign-ins are asked for together, first.
- **Gives:** fewer repeated approvals and shorter waits.
- **When:** **now**. The launch thread already does the first part.
