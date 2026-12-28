# Lessons learned

Each lesson names the task it came from ("Task 9" is in [PROJECT_HISTORY.md](PROJECT_HISTORY.md)), what happened, and what to do. Numbers are permanent: other repositories link to them. Gaps in the numbers leave room.

**For** says who it helps: *Anyone*, *Medusa* (any project on Medusa v2), *Storefront* (any shop built on this backend), or *Here* (only this project).

## The ten that matter most

1. [LL-060](#ll-060) Begin with what the launch waits for from others. Ours was products.
2. [LL-015](#ll-015) "Placed" is not "paid". Agree one meaning across every system.
3. [LL-021](#ll-021) Ask what happens when payment succeeds and the order fails.
4. [LL-016](#ll-016) Test what staff can do in the standard screens, not only in yours.
5. [LL-014](#ll-014) A rename is a data change. Search everything that stored the old word.
6. [LL-013](#ll-013) Test a mixed basket with every delivery choice.
7. [LL-034](#ll-034) A check that skipped something must never look green.
8. [LL-042](#ll-042) Fetch every branch before saying another team has not done something.
9. [LL-002](#ll-002) Make the unsafe setting refuse to start, instead of documenting it.
10. [LL-035](#ll-035) Break it on purpose before you rely on it.

---

## Planning and business rules

### LL-001
**Settle who legally sells before designing the basket.** *Anyone.* Task 1, 9.
The first design had one basket for each company. Six days later the business decided that one company sells everything ([CM-024](../handover/DECISION-REGISTER.md)). It cost little only because payment splitting had not been built.
**Do:** get written answers to "who is the seller on the receipt, whose bank account, who refunds?" before the data model. Keep "who owns this product" as a label on the product, apart from "who sells it" ([CM-025](../handover/DECISION-REGISTER.md)).

### LL-002
**Make a dangerous setting refuse to start.** *Anyone.* Task 5. Worked well.
[launch-checks.ts](../../src/lib/launch-checks.ts) stops Medusa when a live key is outside production, when production has a staging address, a weak secret or simulated payment. Nobody has to remember the rule.
**Do:** for each "never do this" in a runbook, ask whether the program can refuse it.

### LL-003
**Ship new behaviour switched off, turned on by a setting.** *Anyone.* Tasks 13 to 15. Worked well.
Mobile Money and plan payments were merged before anyone could use them. Other teams could read real code and the launch version stayed one version.
**Do:** no setting means exactly the old behaviour, and a test proves it. Say in the documents that it is off.

### LL-060
**Put the slowest outside dependency first in the plan.** *Anyone.* Task 5.
Everything was ready for a launch on 19 Dec except products, which needed another team's production update. It was known from day one and written as one blocker among many.
**Do:** the first line of a launch plan is "what must others deliver, and when will we see the first real example?" Move one real product through the whole chain before building extras.

## Selling, Medusa and storefronts

### LL-010
**Test the set-up script against a shop that already exists.** *Medusa.* Task 3.
Seeding twice worked. Seeding, adding a Paystack key, then seeding again did not enable Paystack ([PR 5](https://github.com/WB-DevWorld/CETECH_Medusa/pull/5)).
**Do:** test three runs: empty, repeated, and repeated **with a new setting**. CI does this in [commerce.yml](../../.github/workflows/commerce.yml).

### LL-011
**Read tax by its code, never by its description, and calculate it once per order.** *Medusa, Storefront.* Task 6.
Medusa gives lines with the same rate the same description. Rounding on each product line can make the taxes miss the total by a pesewa.
**Do:** use the `code` in [GET /store/carts/:id/tax-split](../handover/GHANA-TAX.md). Show whatever lines come back, and do not write rates in a storefront.

### LL-012
**Medusa does not check that a product belongs to the basket's channel.** *Medusa, Storefront.* Task 9.
It checks stock in the channel's locations. An open page or a saved basket can still hold a product you withdrew.
**Do:** guard "add" and "raise quantity" on the server ([sales-channel-guard.ts](../../src/workflows/hooks/sales-channel-guard.ts)). Never block "remove", and never block at completion, because the customer may already have paid. Storefronts must handle an error that starts `Not sold in this shop`.

### LL-013
**A stock location linked to a channel decides its delivery choices, and which company's stock is used.** *Medusa, Storefront.* Task 9.
One leftover link let a customer pick another company's pickup point. One payment became two orders in ERPNext.
**Do:** link each channel to the seller's location only ([channel-company.ts](../../src/scripts/channel-company.ts)). Test goods of several owners against **every** delivery choice.

### LL-014
**A rename is a data migration.** *Anyone.* Tasks 6, 17.
Changing a company's short word missed product labels ([PR 16](https://github.com/WB-DevWorld/CETECH_Medusa/pull/16)), then delivery codes ([PR 44](https://github.com/WB-DevWorld/CETECH_Medusa/pull/44)), found four days later. Matlao could not offer pickup because of it.
**Do:** search the code **and a full database dump** for the old word before calling it done. Better, never let a short business word become an identifier that others match on.

### LL-015
**"Placed" is not "paid".** *Anyone.* Task 15.
With manual Mobile Money the order exists before the money. The Bridge drafted invoices from "authorized" payments and Matlao marked placed orders as paid. Both had to change.
**Do:** write one table of payment states and what each system may do in each. Only **captured** means paid. In Medusa, `authorized` is a promise.

### LL-016
**Test the standard admin buttons too.** *Medusa.* Task 15, [PR 39](https://github.com/WB-DevWorld/CETECH_Medusa/pull/39).
Our own Confirm button was right. Staff could also press Medusa's Capture, and our timer then cancelled a paid order.
**Do:** for each automatic job ask "what else can change this order?" List the standard screens' actions and test each one. This fault appeared because another team asked a precise question; answer those with a test, not from memory.

### LL-017
**The storefront's contract is a document with addresses, fields and failure cases.** *Storefront.* Tasks 1, 13. Worked well.
[MATLAO-STOREFRONT-CONTRACT.md](../handover/MATLAO-STOREFRONT-CONTRACT.md) let two teams build at the same time. Changes only add.
**Do:** add fields, never change what a field means. Keep ids stable once a storefront holds them. A storefront must finish an order by calling `complete` again after an unclear answer; it returns the same order (read in Medusa 2.24.0's code).

### LL-018
**A second storefront is not free here.** *Storefront.* Conclusion from the code, 23 Dec.
The Paystack module has one return address and one source label ([service.ts](../../src/modules/matlao-paystack/service.ts)), and the paid-without-order check knows only Matlao's labels ([paystack-reconcile.ts](../../src/lib/paystack-reconcile.ts)). There is one region, Ghana in cedis.
**Do:** before another shop takes a payment, give each channel its own return address and label, and add the label to the check. Without that its payments return to the wrong shop and are not watched.
**24 Dec 2026:** done here ([PR 49](https://github.com/WB-DevWorld/CETECH_Medusa/pull/49), CM-035). A shop without its own address is now refused, not sent to Matlao. One region is still true.

## Money and access

### LL-020
**Free Medusa has no limited keys, so limit them yourself.** *Medusa.* Task 4.
A secret key has every right of the user who made it.
**Do:** a user without a password for each outside system, plus a list of allowed addresses that answers 403 to the rest ([bridge-access.ts](../../src/lib/bridge-access.ts)), and a test for something that must be refused.

### LL-021
**Find payments without an order.** *Anyone who takes money.* Task 10.
A browser can close, or stock can run out, after the card is charged. Neither system reports it by itself.
**Do:** compare the payment provider's list with your orders on a schedule and alert a person. Do not repair automatically: ours never creates or refunds.

### LL-022
**Say "test" or "live" in every message about money.** *Anyone.* Task 14, [PR 44](https://github.com/WB-DevWorld/CETECH_Medusa/pull/44).
Matlao needed to know so that a test payment could not start a real plan.
**Do:** take it from the provider's own answer, and answer "unknown" rather than guess.

### LL-023
**A payment provider's limits are part of the design.** *Anyone on Paystack.* Tasks 3, 14.
Paystack holds one webhook address for each mode of an account, and refuses `.test` emails.
**Do:** let one system own the account's webhook and pass events on. Use a real domain in test emails. Compare amount and currency yourself before accepting "success".

## Checks, releases and security

### LL-024
**Try a new gate with a real approval before depending on it.** *Anyone.* Task 11, [PR 35](https://github.com/WB-DevWorld/CETECH_Medusa/pull/35).
The gate trusted a comment's `author_association`. A private organisation membership is hidden from the workflow, so the owner looked like a stranger.
**Do:** ask GitHub for the person's permission on the repository. Remember that a change to the gate is judged by the old gate.

### LL-025
**A check protects nothing until the branch requires it.** *Anyone.* Task 11.
The rules file is in the repository, but on 23 Dec `main` was still unprotected. Red checks could be merged.
**Do:** read the setting back (`GET /repos/{owner}/{repo}/branches/main`, field `protected`) and only then call it done.

### LL-026
**Holding a security update is a decision: write why, until when, and what ends the wait.** *Anyone.* Task 12, [PR 27](https://github.com/WB-DevWorld/CETECH_Medusa/pull/27).
**Do:** note the exposure, the date to look again and the trigger. Ours: before any shop has customer accounts.
**24 Dec 2026:** the trigger came (customer sign-in, CM-036) and the update was merged that night ([PR 60](https://github.com/WB-DevWorld/CETECH_Medusa/pull/60)).

### LL-027
**Let the running system say which version it is.** *Anyone.* Tasks 11, 17. Worked well.
`GET /release` ended arguments about what staging ran. It said "unknown" until the hosting tool followed the right branch, which itself showed the set-up was unfinished.
**Do:** build it on day one, and run an outside check after every deploy.

### LL-028
**Checks that place a real order find more than unit tests.** *Anyone.* Tasks 1 to 15. Worked well.
CI starts Postgres, Redis, Medusa and a [pretend Paystack](../../scripts/fake-paystack.cjs), then buys, pays, cancels and calls as the Bridge ([scripts/](../../scripts/)).
**Do:** write the journey test with the feature. Say plainly what was pretended: a pretend Paystack is not Paystack. Wait for a result with a time limit; [PR 39](https://github.com/WB-DevWorld/CETECH_Medusa/pull/39) failed once because its test looked too early.

### LL-029
**An approval tied to an exact commit is strong, and it expires with every push.** *Anyone.* Tasks 13 to 15.
Three approved branches changed the same files, and each merge made the next approval invalid.
**Do:** decide the merge order first, bring the branch up to date, and ask **last**.

## Servers and running it

### LL-030
**Saving a setting is not applying it.** *Anyone on Dokploy.* Task 3.
Dokploy keeps the old values running until Deploy. Settings that were saved looked done and were not in use.
**Do:** end each written step with how to see that it took effect.

### LL-031
**A new setting must be added in every compose file.** *Anyone on Docker Compose.* Tasks 5, 15.
A setting that compose does not pass on never reaches the program, and nothing complains. It happened with the alert address ([PR 14](https://github.com/WB-DevWorld/CETECH_Medusa/pull/14)) and nearly with the Mobile Money account ([PR 33](https://github.com/WB-DevWorld/CETECH_Medusa/pull/33)).
**Do:** put "which compose files?" in the review of each new setting. Better: a test that compares the settings read by the code with those in `ops/`.
**24 Dec 2026:** that test exists (`test/docs.test.ts`). It found one more: [LL-061](#ll-061).

### LL-032
**GitHub's schedule is not a monitor.** *Anyone.* Task 5.
A check set for every few minutes ran 19 times in four days ([PR 25](https://github.com/WB-DevWorld/CETECH_Medusa/pull/25)).
**Do:** watch from a server you control, and keep GitHub's as the second opinion.

### LL-033
**A shared staging server is a shared risk.** *Anyone.* Task 16.
Builds of several teams filled its disk, and releases stopped for all of them.
**Do:** alert on disk space, clean old images on a schedule, and name who may clean up.

### LL-034
**A skipped check must say it was skipped.** *Anyone.* Task 5.
The outside check was green while its most useful part did not run, because a secret was missing. We believed it was set.
**Do:** a missing setting is a warning in the result, or a failure on production.

### LL-035
**Rehearse failure on one machine first, then again on the real servers.** *Anyone.* Task 18. Worked well.
[rehearse.sh](../../ops/cluster/rehearse.sh) starts three pretend servers and kills each kind. It gave numbers (saving pauses 6 to 30 seconds, no confirmed basket lost) before money was spent on servers. It did not find the network faults, which exist only on the real ones.
**Do:** write what the rehearsal cannot show, and do not call the real thing tested until it is broken there too.

### LL-036
**Behind a load balancer that adds the client's address (PROXY), check port 80 as well as 443.** *Anyone on Caddy.* Task 18, [PR 46](https://github.com/WB-DevWorld/CETECH_Medusa/pull/46).
Caddy's automatic redirect ignored the setting and answered 400, so visitors typing plain `http` would have failed.
**Do:** test both ports from outside before moving a name.

### LL-037
**Move the public name last.** *Anyone.* Task 18.
The name moved before data was on the new servers. A proxy in front showed the old certificate, which hid the real state, and new certificates waited for a lock. It was harmless only because the shop was closed.
**Do:** test on a temporary name, copy the data, compare every table, then move. Turn the proxy off while certificates are first made.

### LL-038
**"Deployed successfully" is not "joined and healthy".** *Anyone.* Task 18.
**Do:** ask the cluster itself: one leader, two copies, no delay. Then `/health` from outside.

### LL-039
**A copy of the database is not a backup, and a backup is not proven until restored.** *Anyone.* Tasks 3, 18.
A copy repeats a mistake at once. Also, a dump made before the first migration is empty yet looks fine.
**Do:** restore into a scratch database, compare counts, and repeat after each change of servers. Copy an existing shop to new servers; do not seed it again, or its keys and ids change and others lose them.

### LL-066
**Know how every container comes back when Docker itself crashes.** *Anyone with Docker.* Staging, 24 Dec.
- **What happened:** at 20:02 another team ran `docker buildx history ls` on the shared staging server. It crashed Docker 28.5.0. Docker came back, but 71 containers of several teams stayed stopped, ours for 13 minutes. Our staging monitor runs on that server, so it could not report it.
- **Root cause:** in that version, containers set to `unless-stopped` are not started again after such a crash. On three pretend servers with the same versions, `always` brought all ten services back within 30 seconds ([PR 83](https://github.com/WB-DevWorld/CETECH_Medusa/pull/83)). A crash of the whole server is another case: production passed that.
- **Outcome:** the existing containers were started again, database first, without a new build. No data was lost.
**Do:** kill only Docker in the rehearsal, not just the server. Start the old containers; do not deploy, because that builds. Hold any nightly clean-up until all are back: it removes stopped containers. Watch a server from outside it. Never run `docker buildx history` on a shared server with this version.

## Working with people, teams and agents

### LL-061
**An off switch that was never connected is worse than none.** *Anyone.* Found 24 Dec, documentation review.
- **What happened:** the monitoring page says `PAYSTACK_RECONCILE=off` stops the paid-without-order check. The code reads it, but no compose file passes it, so on a server it does nothing. The same root cause as [LL-031](#ll-031), missed again although the lesson was written.
- **Outcome:** no harm; nobody had needed it. It is written as a known issue, and a test now fails when a new setting reaches no server.
**Do:** try every off switch once, on staging, before you write it in a guide.

### LL-062
**A script that refuses production must look at the address it is given.** *Anyone.* Found 24 Dec, by reading the smoke tests.
- **What happened:** several test scripts refuse to run when `MEDUSA_ENV` is `production`. That is a setting of the computer they run on. Started from a laptop with a production address, they would go ahead and place an order.
- **Outcome:** no sign that it ever happened; the scripts also need an admin password. Two other scripts allow only local or staging addresses, which is the right way round.
**Do:** allow the safe targets by name and refuse all others. Never list the dangerous ones.

### LL-040
**Check a handover against the code on day one.** *Anyone.* Task 2.
Most of ours was right. The wrong part, "the Bridge's link is not built", would have led us to build it a second time.
**Do:** mark each claim verified or not, with a date.

### LL-041
**An audit ages in days. Its open items must live in a list with owners.** *Anyone.* Tasks 8, 11.
**Do:** move findings to one maintained list and re-check a fact before quoting it.

### LL-042
**Fetch all branches before saying that something does not exist.** *Anyone.* Task 16.
A `main`-only copy led us to tell every team that Matlao's work was missing. It was finished, on two branches.
**Do:** `git fetch --all`, look at open pull requests and the team's status page, and write "not found in ..." rather than "not done". Correct mistakes in the place where they were published.

### LL-043
**Work done at the same time collides in shared files.** *Anyone.* Tasks 13 to 15, 18.
The decision register, NEXT-ACTIONS, `medusa-config.ts` and the middleware list were edited by three branches. Two threads added a row with the same number. A merge without conflicts can still be wrong: one could have sent plan payers to the wrong page.
**Do:** reserve decision numbers first, keep a feature's settings in its own module, and re-read the merged file, not only the conflict.

### LL-044
**When merging also deploys, keep fast-changing notes off that branch.** *Anyone.* Tasks 3, 16.
A backup change started a staging deploy before its secrets existed. Later, status updates every 15 minutes were kept on a side branch for this reason.
**Do:** know what a merge sets off. Leave documents out of build triggers.

### LL-050
**Ask for everything that needs a person at one time, early.** *Anyone, agents most of all.* Tasks 16, 17.
Staging tests waited about ten hours for a signed-in browser.
**Do:** at the start of the day list each sign-in, key and approval needed, in one message, with what each unlocks. Carry on with what does not need them, and check again before saying that access is missing.

### LL-051
**Do not fill gaps in what the owner said.** *Anyone.* Tasks 9, 14.
We widened "one account" into whose account it was, and "one seller" into "only that seller's goods". Both were corrected.
**Do:** record the words, mark your own reading as a reading, and ask one question if it matters. Do not ask again what was answered or refused.

### LL-052
**A person who runs a shop needs a page, not a terminal.** *Anyone.* Task 4.
**Do:** if a step will be repeated by a person, build a small Admin page with a plain message for each result.

### LL-053
**Write set-up steps one screen at a time.** *Anyone.* Task 18.
Our first instructions for the servers were not clear. Numbered steps, each with the menu path and a table of setting and value, worked. Another team had already written them that way.
**Do:** ask who has done this before. Say what each step should show when it worked.

### LL-054
**Report without being asked, in plain words, with exact status words.** *Anyone.* Tasks 5, 16.
A promised check was done late and not reported, and the owner had to ask.
**Do:** report a promised check at its time, even with no change. Use the status words in [AGENTS.md](../../AGENTS.md). When asked "what is still undone?", answer with a list.

### LL-063
**Documents drift in days, not months. Let the build notice.** *Anyone, agents most of all.* Documentation review, 24 Dec.
- **What happened:** six days after the handover was written, its architecture page said one server (there were three), an unbuilt Bridge (it was live on staging) and an untested Paystack. Every pull request had updated some document, but not all that repeated the fact.
- **Root cause:** one fact in many places, and nothing that compares pages with code.
- **Action:** one page owns each fact, one index leads to it, and `scripts/check-docs.mjs` fails the build for a missing address, setting, module or link.
**Do:** link, don't repeat. Check by machine what a machine can check, and read the rest at a fixed time.

### LL-064
**"No addresses in the public repository" needs a machine, not a rule.** *Anyone with a public repository.* Documentation review, 24 Dec.
- **What happened:** the rule stands in [AGENTS.md](../../AGENTS.md) and in every pull request's list, and staging's address was still published in a test guide. The box had been ticked.
- **Outcome:** removed from the page. It stays in the history, which is not rewritten. The address opens nothing without a key or a password.
**Do:** search for keys, addresses and emails in the test run. Turn on GitHub's secret scanning as well: ours finds only the shapes we thought of.

### LL-065
**A build that mixes your code with its packages stores every package again on each release.** *Anyone who builds images.* Storage audit, 24 Dec.
- **What happened:** the [Dockerfile](../../Dockerfile) removes the development packages in the same step that builds our code, and copies the result. A one-line change to our code therefore writes all packages again: 788 MB in the image, 1.7 GB on disk with the build cache, measured on a test machine. Emptying the cache each night hid it.
- **Outcome:** with the packages in a stage of their own, the same change wrote 42 MB and built in 15 seconds, not 55. The two images held the same files. Proposed as the next step in [STORAGE.md](../operations/STORAGE.md); not in the Dockerfile yet.
**Do:** before cleaning up, change one line, build, and look at which layers are new. What changes daily must not share a step with what changes monthly.

### LL-086
**Cut everything at once, and ask the shop, not the server, whether it is back.** *Anyone with servers that take over from each other.* Rehearsal of 28 Dec on pretend servers.
- **What happened:** every loss of one server had passed since 23 Dec. The first cut between all three at once left the shop down for good, while the cluster called itself healthy and the alert said FIXED. The database had started without its network address and listened only to itself.
- **Outcome:** one setting on each server, and a watcher that asks for real shop data instead of a health page.
**Do:** in a drill, also lose what all servers share. Let the test, and the alarm, end only when a customer could buy again.

### LL-087
**A server that loses its power does not hang up.** *Anyone with a database behind other servers.* The same rehearsal.
- **What happened:** a restore was refused because four connections were still open, from a server that had been "dead" for minutes. PostgreSQL keeps such a connection, and any row it had locked, for about 2 hours by default.
- **Outcome:** `tcp_keepalives_*` and `tcp_user_timeout` drop it after about a minute (measured before: still held after 154 s; after: gone in 62 s).
**Do:** set them on every database that is reached over a network. Test it with a half-finished save, not an idle connection.

### LL-088
**An error message is customer data.** *Anyone who sends errors to a phone or a chat.* The same rehearsal; see also what the error file of a restore can show.
- **What happened:** our alerts promised "no customer details". The text of a database error holds the whole statement with its values, and the alert sent its beginning to an outside service. Seen with a shop key; no customer had bought yet.
- **Outcome:** alerts name the action, the table and the reason only, with a test that types a name, an email and a phone.
**Do:** build an alert from parts you chose. Never pass on a text that another program wrote.
