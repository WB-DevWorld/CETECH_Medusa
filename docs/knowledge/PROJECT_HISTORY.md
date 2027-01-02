# Project history, task by task

14 to 23 December 2026. Times are Ghana time (UTC). [README.md](README.md) says what was reviewed and what the words Verified, Reported and Conclusion mean. Unless a line says otherwise, "what changed" is Verified from the pull request. CM and MX numbers are in the [decision register](../handover/DECISION-REGISTER.md) and the [experience audit](../quality/EXPERIENCE-AUDIT.md); LL numbers in [LESSONS_LEARNED.md](LESSONS_LEARNED.md).

## In one page

This repository is the selling engine behind the Matlao shop. Products, prices, stock and tax come from ERPNext and the PIM through the Commerce Bridge. Matlao shows them and checks out here. Paid orders go back to ERPNext.

| Date | What happened |
|---|---|
| 14 Dec | Medusa chosen as the selling engine and built in one evening inside Matlao's repository |
| 15 Dec | First order on Matlao's staging server, with simulated payment (Reported) |
| 18 Dec | Moved here with its history. Staging deployed. Bridge access, backups, Ghana tax and the production set-up built the same day |
| 19 Dec | Production deployed on a Paystack **test** key and seeded; a restore proven. The planned evening launch did not happen: there were no products |
| 19 Dec | Read-only audit of the whole ecosystem |
| 20 to 21 Dec | "One shop company sells everything" agreed between three teams. A test order split in two and showed a wrong set-up; fixed. Quality standard adopted |
| 22 to 23 Dec | Full review, then safeguards: checked staging releases, rollback, owner's approval by exact commit |
| 23 Dec | Launch set for 26 Dec. Delivery choices, plan payments and manual Mobile Money merged. Production moved to three servers that take over from each other |

**At the end of this period:** all planned code is merged. Staging runs it. Production runs on the three new servers with the old data copied, on the test key, with no products. No real customer payment has ever been taken.

---

## 1. Build the commerce core (14 to 15 Dec)

- **Task and reason.** Matlao needed a real shop: prices, baskets, stock holds and payment. The first proposal kept that work outside Medusa (M-113, Option A). The owner chose Medusa as the core.
- **Approach.** Medusa v2 as it ships, no fork. One region (Ghana, cedis, tax inside the price), two companies, two sales channels, and a community Paystack plugin wrapped in our own checks.
- **What changed.** ContentDomains pull requests 181, 182, 183, 185 and 187. Here: `src/scripts/`, `src/modules/matlao-paystack/`, `src/subscribers/matlao-tracking.ts`, `scripts/smoke-checkout.mjs`.
- **Trouble.** Medusa checks that Paystack was paid but the plugin did not compare amount and currency with the basket, so we added that. Migrations timed out against a private database until `?sslmode=disable` was set.
- **Outcome.** Merged. A staging order was placed on 15 Dec with simulated payment (Reported).
- **Left over.** Warehouse names, addresses and prices were placeholders.
- **Better next time.** Agree who the legal seller is before designing baskets. The per-company basket was replaced six days later (task 9). LL-001.

## 2. Move to its own repository and check the handover (18 Dec)

- **Task and reason.** The backend serves more than Matlao, so it got its own team and repository ([PR 1](https://github.com/WB-DevWorld/CETECH_Medusa/pull/1)).
- **Approach.** Commits were replayed with their dates. The new team then checked the handover against code and the other repositories instead of trusting it ([PR 2](https://github.com/WB-DevWorld/CETECH_Medusa/pull/2)).
- **What changed.** `docs/handover/`, `AGENTS.md`, `ops/compose.dokploy.yml`.
- **Trouble.** The handover said the Bridge's Medusa link was not built. It had been merged the day before, switched off. Two "open" questions had also been decided.
- **Outcome.** Wrong statements corrected on day one; code matched its description (12 of 12 tests).
- **Better next time.** Date every statement about another team's work. LL-040.

## 3. Staging, backups and first Paystack test (18 Dec)

- **Task and reason.** Matlao and the Bridge needed a public https address to work against.
- **Approach.** One Dokploy service holding Medusa, its own Postgres 17 and Redis 7. Deployed through the owner's browser, because the agent's container cannot reach the servers. The owner typed every key.
- **What changed.** [PR 3](https://github.com/WB-DevWorld/CETECH_Medusa/pull/3), [PR 5](https://github.com/WB-DevWorld/CETECH_Medusa/pull/5), [PR 6](https://github.com/WB-DevWorld/CETECH_Medusa/pull/6), [PR 9](https://github.com/WB-DevWorld/CETECH_Medusa/pull/9); `ops/backup.sh`, `src/scripts/seed.ts`.
- **Trouble.** (a) The seed did not add Paystack to a shop already seeded without it. (b) Saving a setting in Dokploy did nothing until Deploy was pressed. (c) Paystack refused `.test` email addresses.
- **Outcome.** Tested: seed twice, full checkout, stock held and released, backup restored. By evening four Matlao orders had been paid with Paystack test cards (Reported).
- **Better next time.** Test the seed against "already seeded, new setting added" from the start. CI does this now. LL-010, LL-030.

## 4. Safe access for the Commerce Bridge (18 Dec)

- **Task and reason.** The Bridge needs to write products and stock. Free Medusa has no limited keys: any admin key can do everything.
- **Approach.** A separate admin user without a password, and a list in our code of the exact addresses its key may call. Everything else answers 403. Signed order messages were added as a faster path beside the Bridge's hourly read.
- **What changed.** [PR 4](https://github.com/WB-DevWorld/CETECH_Medusa/pull/4), [PR 7](https://github.com/WB-DevWorld/CETECH_Medusa/pull/7), [PR 8](https://github.com/WB-DevWorld/CETECH_Medusa/pull/8); `src/lib/bridge-access.ts`, `src/api/middlewares.ts`, `src/lib/bridge-webhook.ts`, `src/admin/routes/settings/commerce-bridge/`.
- **Trouble.** The first version needed a terminal command to make the key. The owner asked why, so a page was built: key shown once, a new key never switches off the old one, only signed-in people may use it.
- **Outcome.** Merged, deployed, and tested in CI by calling as the Bridge does.
- **Left over.** Signed messages are still off; both sides wait for a shared secret (MX-012).
- **Better next time.** If a person must do it more than once, build the page first. LL-020, LL-052.

## 5. Production set-up and first deployment (18 to 19 Dec)

- **Task and reason.** A launch was planned for the evening of 19 Dec.
- **Approach.** Make a wrong setting impossible to run rather than writing a warning. Medusa refuses to start with a live key outside production, a test key on production without a switch, a staging address, weak secrets or simulated payment. A read-only script says READY or NOT READY.
- **What changed.** [PR 10](https://github.com/WB-DevWorld/CETECH_Medusa/pull/10), [PR 13](https://github.com/WB-DevWorld/CETECH_Medusa/pull/13), [PR 14](https://github.com/WB-DevWorld/CETECH_Medusa/pull/14), [PR 17](https://github.com/WB-DevWorld/CETECH_Medusa/pull/17); `src/lib/launch-checks.ts`, `src/lib/launch-readiness.ts`, `ops/compose.production.yml`, `ops/monitor.mjs`, `.github/workflows/uptime.yml`, runbook, go/no-go, monitoring.
- **Trouble.** The outside check on GitHub's schedule skipped hours at a time. One of its settings was never saved, yet the run was green, because that part was skipped when the setting was missing. The alert setting was not passed through staging's compose file.
- **Outcome.** Deployed and seeded with the owner's typed approvals. A backup was restored into a scratch database with equal counts. Readiness said NOT READY for the right reason: no products.
- **Left over.** The launch waited for products from ERPNext's production.
- **Better next time.** Treat "is there anything to sell?" as the first launch question. It depended on another team and was the real blocker. LL-032, LL-034, LL-060.

## 6. Ghana's tax lines (18 to 19 Dec)

- **Task and reason.** Receipts must show VAT, NHIL and GETFund separately, inside the price.
- **Approach.** Our own tax provider. Each tax is rounded once per order and the net is what remains, so the lines always add up to the amount paid. ERPNext became the only source of rates while this was being built, and the plan changed with it (CM-022, CM-023).
- **What changed.** [PR 11](https://github.com/WB-DevWorld/CETECH_Medusa/pull/11), [PR 12](https://github.com/WB-DevWorld/CETECH_Medusa/pull/12), [PR 15](https://github.com/WB-DevWorld/CETECH_Medusa/pull/15); `src/modules/ghana-tax/`, `src/lib/ghana-tax.ts`, `src/api/store/*/tax-split/`, [GHANA-TAX.md](../handover/GHANA-TAX.md).
- **Trouble.** Medusa writes the last tax's description into every line that shares a rate, so only `code` can be trusted. Consolidated Businesses' short word also changed, from `consolidated` to `cb`.
- **Outcome.** Tested in CI and seen on staging.
- **Left over.** The rename missed products (found 19 Dec, [PR 16](https://github.com/WB-DevWorld/CETECH_Medusa/pull/16)) and delivery codes (found 23 Dec, [PR 44](https://github.com/WB-DevWorld/CETECH_Medusa/pull/44)).
- **Better next time.** A rename needs a search of the whole database for the old word. LL-011, LL-014.

## 7. Switching Paystack keys in Admin (18 Dec, research only)

- **Task and reason.** The owner asked whether keys could be changed from Medusa's screens.
- **Outcome.** Researched, **not built** (Reported). Keys stay in the server's settings, which are read at start and checked by the launch checks.
- **Why it is listed.** Someone will ask again. The research should be reused, not repeated.

## 8. Audit of the whole ecosystem (19 Dec, read only)

- **Task and reason.** An independent look at Medusa, Matlao, ERPNext, the PIM and the Bridge together.
- **Outcome.** The base was judged sound. The large gaps were in how the business is set up, not in code: who legally sells, how the lowest price is set, returns, and tax-authority invoices (Reported).
- **Trouble.** Its facts were already out of date four days later when it was read again.
- **Better next time.** Put the audit's open items in a repository list with an owner. That happened only for Medusa's part. LL-041.

## 9. One company sells everything (20 to 21 Dec)

- **Task and reason.** ERPNext's team and the owner decided that Consolidated Businesses sells every online order and the other businesses supply it (CM-024). The next day the owner corrected a too narrow reading: Matlao is a marketplace, so every product keeps its owner's name (CM-025).
- **Approach.** Check what Medusa already does before building. No split payment existed yet, so nothing had to be undone.
- **What changed.** [PR 18](https://github.com/WB-DevWorld/CETECH_Medusa/pull/18), [PR 19](https://github.com/WB-DevWorld/CETECH_Medusa/pull/19), [PR 22](https://github.com/WB-DevWorld/CETECH_Medusa/pull/22); `src/workflows/hooks/sales-channel-guard.ts`, `src/scripts/channel-company.ts`.
- **Trouble.** (a) Medusa checks stock in a channel's locations but not whether the product is in the channel, so a withdrawn product could still be bought. (b) A staging order with goods of two owners became **two** orders in ERPNext, because the customer picked a pickup point whose location was still linked to the shop.
- **How solved.** A guard refuses such lines when they are added or raised, never when they are removed and never after payment. A script unlinks a company's location from a channel.
- **Outcome.** Tested on staging: one basket, one payment, one order (Reported by the ERPNext team).
- **Left over.** Production needs the same two commands.
- **Better next time.** Test a mixed basket with **every** delivery choice. LL-012, LL-013.

## 10. Quality standard and paid-without-order check (21 Dec)

- **Task and reason.** The owner's quality standard had to mean something for a system without screens.
- **Approach.** Three habits: one maintained description of behaviour, one living list of problems, one gate in every pull request with four honest answers (Verified, Failed, Unverified, N/A).
- **What changed.** [PR 20](https://github.com/WB-DevWorld/CETECH_Medusa/pull/20), [PR 21](https://github.com/WB-DevWorld/CETECH_Medusa/pull/21), [PR 23](https://github.com/WB-DevWorld/CETECH_Medusa/pull/23), [PR 24](https://github.com/WB-DevWorld/CETECH_Medusa/pull/24); `docs/quality/`, `src/jobs/paystack-reconcile.ts`, `src/subscribers/order-lines-outside-channel.ts`.
- **Trouble.** The first look found the worst gap: a customer could pay while the order failed, and nobody would know (MX-001).
- **Outcome.** Every 15 minutes a job compares Paystack with Medusa and alerts. It never creates orders or refunds. It ran on staging and found none.
- **Left over.** MX-003, 004, 005, 008, 009, 010 and 012 are open.
- **Better next time.** Ask "what if this half succeeds?" when the payment is built. LL-021.

## 11. Full review and safeguards (22 to 23 Dec)

- **Task and reason.** The owner wanted work to merge by itself where possible. The review found the protection for that did not exist: `main` was open and every push went straight to staging.
- **Approach.** Safeguards first, freedom later (CM-030).
- **What changed.** [PR 25](https://github.com/WB-DevWorld/CETECH_Medusa/pull/25), [PR 35](https://github.com/WB-DevWorld/CETECH_Medusa/pull/35); `.github/owner-paths`, `scripts/owner-gate.mjs`, `.github/workflows/staging.yml`, `ops/release-staging.sh`, `scripts/check-live.mjs`, `GET /release`, [CONTINUOUS-DELIVERY.md](../handover/CONTINUOUS-DELIVERY.md).
- **Trouble.** The new gate refused the owner's first real approval. GitHub hides a private organisation membership from a workflow's token. The gate now asks for the person's permission on the repository.
- **Outcome.** Checked releases work on staging: `/release` proves which version runs.
- **Left over.** On 23 Dec `main` was still not protected (Verified), and a real rollback has not been tried on the staging server.
- **Better next time.** Try a new gate with a real approval before depending on it. LL-024, LL-025.

## 12. Medusa security update, held (23 Dec)

- **Task and reason.** Medusa 2.24.0 is in the range of CVE-2026-154363, fixed in 2.24.2.
- **Outcome.** [PR 27](https://github.com/WB-DevWorld/CETECH_Medusa/pull/27) passed its build and test checkout, and was **closed on purpose** until after the launch: the weakness is low for us while no shop uses customer accounts, and production deploys from `main`.
- **Left over.** Must be done before any shop has customer accounts. LL-026.

## 13. Delivery choices and pickup address (23 Dec)

- **Task and reason.** The published delivery terms had to exist in checkout: next day, same day, bus station and pickup (CM-031). Built by the Delivery Engine team in this repository ([PR 32](https://github.com/WB-DevWorld/CETECH_Medusa/pull/32)).
- **Approach.** Medusa's own shipping options and a price rule for free delivery, not a new service. The seed adds them; one script switches the old flat delivery off once Matlao shows the new ones.
- **Outcome.** Merged, on staging, prices of a small basket checked from outside with `scripts/check-delivery.mjs` ([PR 40](https://github.com/WB-DevWorld/CETECH_Medusa/pull/40)).
- **Left over.** Free delivery on large orders is untested: no staging product has enough stock. Cut-off times are words in a description, not enforced.

## 14. Matlao's plans paid through Medusa (23 Dec)

- **Task and reason.** We believed Matlao's plans were a separate matter. The owner said they should also be paid here, now (CM-032).
- **Approach.** A server-to-server address with its own secret: one exact amount for each invoice, a signed message when paid. Matlao keeps the plans and prices. A second company sells them. Off until a secret is set.
- **What changed.** [PR 34](https://github.com/WB-DevWorld/CETECH_Medusa/pull/34), [PR 44](https://github.com/WB-DevWorld/CETECH_Medusa/pull/44); `src/modules/matlao-plan-payment/`, `src/api/matlao/plan-payments/`, [MATLAO-PLAN-PAYMENTS.md](../handover/MATLAO-PLAN-PAYMENTS.md).
- **Trouble.** Two branches changed the same Paystack settings block; a careless merge would have sent plan payers to the shop's page. Matlao also asked for each answer to say test or live, so a test payment can never start a real plan.
- **Outcome.** Merged on both sides, off. Tested only against a pretend Paystack.
- **Left over.** *In progress:* a staging payment waits for the shared secret. LL-022, LL-043.

## 15. Manual Mobile Money (23 Dec)

- **Task and reason.** Many shoppers pay from their own phone. The order waits 15 minutes, once extended, for a transaction ID and a screenshot; staff confirm (CM-033, [PR 33](https://github.com/WB-DevWorld/CETECH_Medusa/pull/33)). Built by the Delivery Engine team in this repository.
- **Trouble found in review.** (a) The settings were not passed through the compose files, so the account would never have reached Medusa. (b) The Bridge and Matlao both treated a placed order as a paid one. (c) If staff used Medusa's own Capture button, the timer later cancelled a paid order and recorded a refund that never happened.
- **How solved.** Compose files corrected. Both teams changed to wait for "captured". [PR 39](https://github.com/WB-DevWorld/CETECH_Medusa/pull/39) fixed the timer. The last fault was found while answering a question from Matlao's team.
- **Outcome.** The shopper's half passed on staging ([PR 45](https://github.com/WB-DevWorld/CETECH_Medusa/pull/45)). *In progress:* confirm, reject and refund by staff.
- **Better next time.** Test what staff can do in the **standard** screens, not only in ours. LL-015, LL-016, LL-031.

## 16. Launch plan, status page and staff guides (23 Dec)

- **Task and reason.** Five teams aim for one date.
- **Approach.** One plan by team; a public status page on a side branch, refreshed about every 15 minutes, because every push to `main` starts a build; staff guides; rehearsals.
- **What changed.** [PR 36](https://github.com/WB-DevWorld/CETECH_Medusa/pull/36), [PR 37](https://github.com/WB-DevWorld/CETECH_Medusa/pull/37), [PR 38](https://github.com/WB-DevWorld/CETECH_Medusa/pull/38), [PR 41](https://github.com/WB-DevWorld/CETECH_Medusa/pull/41), [PR 42](https://github.com/WB-DevWorld/CETECH_Medusa/pull/42); `LAUNCH-*.md`, `STAFF-GUIDE-*.md`.
- **Trouble.** (a) We reported that Matlao's work was missing. It was on branches we had not fetched. (b) The shared staging server ran out of disk space and all teams had to stop. (c) The staging update waited about ten hours for a signed-in browser. (d) Proposed clock times were withdrawn when the owner asked for "as soon as possible".
- **Outcome.** The update and the way back were rehearsed on a throwaway database. LL-042, LL-044, LL-033, LL-050.

## 17. Staging brought up to the launch version (23 Dec)

- **Task and reason.** Matlao, ERPNext and our own tests needed the new version.
- **Outcome.** Done in the evening and proven with `/release`. Running the outside check found the old delivery codes within minutes, though the rename was four days old.
- **Better next time.** Run the outside check after every staging change, not only before a launch. LL-014, LL-027.

## 18. Three servers that take over from each other (23 Dec)

- **Task and reason.** The owner wanted the shop to survive the loss of a server without anyone acting, and to launch on that set-up (CM-034).
- **Approach.** Three equal servers, each running everything: PostgreSQL under Patroni, Redis with Sentinel, etcd for the vote, HAProxy and Caddy, behind the provider's load balancer. Built and broken on purpose on one machine first (`ops/cluster/rehearse.sh`).
- **What changed.** [PR 43](https://github.com/WB-DevWorld/CETECH_Medusa/pull/43), [PR 46](https://github.com/WB-DevWorld/CETECH_Medusa/pull/46); `ops/compose.cluster.yml`, `ops/cluster/`, [PRODUCTION-CLUSTER.md](../handover/PRODUCTION-CLUSTER.md).
- **Rehearsal** (Reported in that guide): four kinds of loss, saving paused 6 to 30 seconds, every confirmed basket kept.
- **Trouble on the real servers.** (a) The first written steps were not clear enough; steps in another team's format worked. (b) The cloud console hid a subnet without a gateway address, against our own instruction. (c) Shared settings held references instead of values. (d) The public name was moved before the servers had data; harmless, because the shop was closed. (e) The certificate waited on a lock held by the other servers while a proxy stood in front of the name. (f) Plain `http` answered 400, because Caddy's own redirect ignored the PROXY setting.
- **Outcome.** Running and joined. The old data was copied with all 151 tables equal, and the old shop key works on the new servers (Reported, 23:47).
- **Finished 24 Dec.** Each real server was crashed in turn: longest pause 30 seconds, every confirmed basket kept. Off-site backups run, encrypted, and one was restored. The owner received the test alert. Not tried on the real servers: a cut private network, a wiped disk, a payment during a takeover. LL-035 to LL-039, LL-053.

## 19. The day before the holiday: opening moved, staging stopped (24 Dec)

- **Task and reason.** Bring everything ready for the opening, then planned for 26 December, now with CETECH's own shop beside Matlao.
- **Done.** Medusa 2.24.3 and customer sign-in released; production updated twice, alerts on; this knowledge base written; `main` protected. The CETECH shop's team placed a signed-in test order on staging (Reported). A fault that took money without an order when a promotion ended was found and repaired ([PR 81](https://github.com/WB-DevWorld/CETECH_Medusa/pull/81)); on staging, not yet on production.
- **Decisions.** The owner moved both openings to Monday 28 December (CM-041), gave a temporary returns rule (CM-042) and named two sellers for the CETECH shop's first orders (CM-043). Paying the rider directly is offered beside paying for delivery online (CM-040, in [PR 79](https://github.com/WB-DevWorld/CETECH_Medusa/pull/79)).
- **Trouble.** At 20:02 Docker crashed on the shared staging server and many teams' sites stopped; ours were back at 20:15 with the same data. Production was not affected. The same server was short of disk space for most of the day, so merges had to wait.
- **With the other teams.** Shared rules for storage, product data and the whole architecture were discussed in the teams' repositories. The results are proposals; the owner has not approved them.
- **Better next time.** Rehearse a crash of Docker alone, and keep the monitor on another server. LL-066.

## 20. Christmas Day: the opening version is ready and waits (25 Dec)

- **Task and reason.** Finish the version for Monday 28 December, and prepare what comes after it.
- **Done.** The record of 24 December, the storage report and the restart setting were merged together at 01:30 (PRs [82](https://github.com/WB-DevWorld/CETECH_Medusa/pull/82), [75](https://github.com/WB-DevWorld/CETECH_Medusa/pull/75), [83](https://github.com/WB-DevWorld/CETECH_Medusa/pull/83)). Staging runs `f57be45` and passed its checks from outside at 01:40. The teams' engineers agreed one text on product kinds.
- **Decisions.** The owner approved production's update to exactly `f57be45`. By 20:20 it had not started: it waits for one setting that only the owner types. The owner also wants Paystack and manual Mobile Money both open on Monday, and agreed to merge the limits on Mobile Money orders (CM-045, [PR 85](https://github.com/WB-DevWorld/CETECH_Medusa/pull/85)) after that update.
- **Built, not merged.** Delivery words (CM-047) and a holiday list (CM-048); no uploads in Medusa Admin (CM-046, [PR 87](https://github.com/WB-DevWorld/CETECH_Medusa/pull/87)); rules for amounts and stopped products. Most wait until after the opening, so that the opening version stays small.
- **With the other teams.** Nine teams agreed a storage plan. The storage and product texts are proposals; the owner has not approved them.
- **Better next time.** One setting held up everything behind it for more than 18 hours. Ask for settings the day before they are needed ([LL-050](LESSONS_LEARNED.md#ll-050)). New lessons: LL-067 to LL-074.

## 21. The opening moves, and all teams read each other (26 Dec)

- **Task and reason.** Get the opening version onto production, and close what the teams find while they walk through whole orders.
- **Done.** Production runs `f57be45` on all three servers since 16:13, updated one server at a time. The limits on Mobile Money orders (CM-045, [PR 85](https://github.com/WB-DevWorld/CETECH_Medusa/pull/85)) were merged at 16:31 and are on staging.
- **Decisions.** The two shops do not open on Monday 28 December. They open together with ERPNext's live system, and the new date is not set (*Reported* by the ERPNext team in [issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95)). The owner's rule for delivery: ordering and paying are open day and night; hours and holidays only change the delivery choices.
- **Trouble.** A declined payment that is then paid on the same page makes no order ([issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)). The repair ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99)) went before everything else that waited: on staging at 21:43 and on all three production servers at 21:57, with the limits of PR 85. Production now runs `80c54d5`.
- **With the other teams.** All nine teams, and a tenth, CashNarra, now write on one [shared noticeboard](https://github.com/WB-DevWorld/POII/issues/446).
- **Better next time.** LL-078 to LL-082.

## 22. One product walks the way, and the dates part (27 Dec)

- **Task and reason.** The first real order from the shop to the hand-over on staging, planned by the ERPNext and CETECH shop teams, and quiet days before anything opens.
- **Done.** The test product was published on staging. Four teams agreed how products become visible on production ([issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95), [LL-085](LESSONS_LEARNED.md#ll-085)). Nothing was merged to `main`: the teams keep the shared staging server quiet until Monday 28 December, 12:00 UTC.
- **Decisions.** *Reported* by the CETECH shop's team: its new shop opens in January 2028. Matlao's day is not set.
- **Trouble.** Our documents still said that Paystack keeps one webhook address. Matlao's team read it and asked two other teams to wait for our answer. The statement had been true when it was written, and nobody had looked at it again ([LL-023](LESSONS_LEARNED.md#ll-023)).
- **Better next time.** LL-083 to LL-085.

## 23. The January release (28 Dec)

- **Task and reason.** Everything finished since 26 December had waited for the opening. The owner asked to move fast, so it was joined, tested as a whole and released in one step.
- **Done.** One pull request ([PR 105](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105), `c72c2a7`) replaced nine. Staging had it at 16:21 and all three production servers at 17:11, one server at a time. The public address was asked 1,329 times during the update and always answered.
- **Decisions.** The owner said yes to staging and then production. *Reported* by the teams: Matlao opens as soon as it is ready, with no fixed date; CETECH's own new shop in January 2028.
- **Not tested.** A payment that a person completes on Paystack's page with this version, the staff pages on a real server, and a whole purchase on production, where no product is published.

## 24. The release after it, and a pause for an audit (29 to 31 Dec)

- **Task and reason.** Matlao's wallet top-ups, the kind of delivery on each order, and the repair of mixed-up tax lines. Then smaller releases for the shared staging server, goals for speed, and an audit that the owner asked for.
- **Done.** [PR 112](https://github.com/WB-DevWorld/CETECH_Medusa/pull/112) (`d40421a`) is on staging and all three production servers since 30 December, 01:06. [PR 115](https://github.com/WB-DevWorld/CETECH_Medusa/pull/115) (`78196ec`) is merged and **not** on staging: a check failed after the merge ([LL-106](LESSONS_LEARNED.md#ll-106)).
- **Built, not merged.** Cancelling an unpaid Mobile Money order ([PR 116](https://github.com/WB-DevWorld/CETECH_Medusa/pull/116)), images built at GitHub ([PR 117](https://github.com/WB-DevWorld/CETECH_Medusa/pull/117)) and two Medusas on each production server ([PR 118](https://github.com/WB-DevWorld/CETECH_Medusa/pull/118)).
- **Decisions.** The owner paused building, merging and releasing on 31 December until the audit is read. Watching, backups and health checks go on.
- **Better next time.** [LL-107](LESSONS_LEARNED.md#ll-107) and [LL-108](LESSONS_LEARNED.md#ll-108).

## 25. One place ID for all shops, and a question about four countries (31 Dec and 1 Jan)

- **Decision.** The owner said yes on 31 December to one shared place ID beside each delivery address, built after the pause. Words come first, an address without an ID stays valid, and the ID decides no price. The [final text](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8266034892) was agreed by the teams in one evening. *Reported* by the Delivery Engine: the list is published since 1 January.
- **Waits here.** Two repairs, not started: an ID that stays behind when staff correct an address ([LL-110](LESSONS_LEARNED.md#ll-110)), and our own address step for dollar baskets, which must take the field. Until both are live, no shop sends IDs to the live system.
- **Asked, not decided.** On 1 January the owner asked all teams what opening in Ghana, Nigeria, Kenya and South Africa on one day would mean. It is an assessment; nothing is built from it.
- **Also.** The CETECH shop's team measured buying on staging with up to ten practice buyers at once, without a fault (*Reported*).
