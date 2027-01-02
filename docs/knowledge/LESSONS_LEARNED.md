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
**24 Dec 2026:** done here ([PR 49](https://github.com/WB-DevWorld/CETECH_Medusa/pull/49), CM-035). A shop without its own address is now refused, not sent to Matlao. One region is still true. A further shop needs only a setting (CM-051).

### LL-067
**Before payment starts, check again everything that can change after the basket was priced.** *Anyone who takes money.* Found 24 Dec, tests before the opening.
- **What happened:** a promotion that ended while the customer was on the payment page made Medusa refuse the order after the money was taken ([issue 78](https://github.com/WB-DevWorld/CETECH_Medusa/issues/78)). A basket with a pack and loose pieces of the same item was sold above the stock, because each line is checked alone ([issue 63](https://github.com/WB-DevWorld/CETECH_Medusa/issues/63)). The Complicated Storefront team found both on local copies; no customer was affected.
- **Root cause:** Medusa checks parts of a basket at different moments, and payment happens between them.
- **Outcome:** the promotion is repaired ([PR 81](https://github.com/WB-DevWorld/CETECH_Medusa/pull/81)): a changed total is refused once **before** the payment page, and after that the price stands. The stock repair came with [the January release](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105), on production since 28 Dec.
**Do:** list what can change between basket and order (offer, price, stock, product withdrawn, delivery choice). Check the whole basket once when payment starts. After payment, keep the promise and never refuse.

### LL-068
**An extra step on a paid order needs a time limit, not only error handling.** *Anyone.* Review of the delivery holidays (CM-048), 25 Dec, before they were merged.
- **What happened:** a new step copies the list of holidays onto each order. It handled an error well. When the reviewer blocked its database read for 12 seconds, completing the paid order took 11.7 seconds.
- **Outcome:** the step now gives up after about 2 seconds and adds the list later. The same test took 2.4 seconds.
**Do:** test each optional step twice: once failing, once **hanging**. Say too how "nothing to report" differs from "could not read": here an empty list means no holidays, and a missing field means unknown.

### LL-069
**Running the set-up script again can undo what staff changed.** *Medusa, anyone with a seed.* Review of the delivery words (CM-047), 25 Dec, before they were merged.
- **What happened:** the plan was to run the seed on production to change four descriptions. The reviewer compared a whole local database before and after. The seed also put back our currency, tax rate, store name and default channel: 15% tax became 20%, and a second currency was gone.
- **Outcome:** not run. A small script now changes only our own earlier words, shows what it would do first, and leaves words typed by hand.
**Do:** once a shop is live, change data with a script for that one thing. Before any script runs on production, compare a full copy before and after, not only the rows you meant.

### LL-070
**Try the platform on a throwaway copy before you design on what you think it does.** *Medusa, Storefront.* Product data and architecture talks, 24 and 25 Dec. Worked well.
Tried on local copies of Medusa 2.24.3. Each of these would have been a wrong assumption:

| Subject | What Medusa does |
|---|---|
| Part quantities | Rounds them without a word: 0.5 and 1.4 both become 1 |
| A sale and quantity prices together | Charges the lower one. The sale's end date can't be read by a shop |
| Product metadata | All of it is public, it is not translated, and a shop can't filter by it |
| A category | Listing by `category_id` leaves out the products of its child categories |
| Barcodes | The same one on two variants is refused |
| Countries | A country belongs to one region only |
| Stock changes | Do not move the product's `updated_at`, so a copy kept by date misses them |
| Taking a payment in full | Moves the payment's time, not the order's `updated_at`. *Reported* by the [CETECH shop's team](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#an-orders-last-change-didnt-move-when-it-was-paid), who tried it on our code, 27 Dec |
| A database change that fails half-way | Is undone as a whole, and the version before starts again without help. Tried on 27 Dec with a change of our own that had three steps, the last one wrong. Teams on Prisma and on Compose's one-time migration service saw [the opposite](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8102500654) |
| Admin API, pictures | Drops metadata on a picture without an error |
| Admin API, words of a delivery choice | `POST /admin/shipping-options/:id` with a changed `type` answers 200 and changes nothing. `POST /admin/shipping-option-types/:id` does it. Seen by the [CETECH shop's team](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-change-that-medusa-took-and-didnt-make), true for ours, 28 Dec |
| Admin API, list of orders | Ignores a filter it doesn't know, without an error: `?display_id=999` and `?email=x` returned all orders. The Store API's product list refuses an unknown one with 400. 28 Dec |
| An order's `total` after a refund | Falls by the refund, down to 0, while the lines and their taxes keep the full amounts. `total` + `credit_line_total` is what was ordered. 28 Dec |
| The lines of a basket | Come without a promised order. In 18 of 30 baskets of five products they did not come in the order they were added. Sort by `created_at`, then by id. Seen first by the [CETECH shop's team](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-basket-that-shuffled-its-lines), 29 Dec |
| A database connection that is cut while somebody saves | That one request answers 500, and Medusa stays up. We cut 130 connections in 20 seconds; afterwards it answered as before without a restart. 29 Dec |
| A save that the database refuses | The shopper gets "An unknown error occurred" and nothing else. Medusa's log, and PostgreSQL's, get the whole statement with name, address, phone and email. Tried on 31 Dec with an invented person, for a basket and a customer. So a log is customer data: search it for names before anybody copies a piece of it out |
| The same, with PostgreSQL's short log form | `log_error_verbosity=terse` takes the line with the whole row away, and name, address, phone and email stay, because Medusa writes the values into the command itself and that is logged too. With `log_min_error_statement=panic` beside it, on a small table, only the error and the name of the rule were left. Medusa's own log keeps the values either way. Tried on 1 Jan 2027, PostgreSQL 16, after the [CETECH shop's team](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8289384496) had shown the first setting. What the second one costs: a failed command is no longer there to look at |
| Two addresses on one order | The payer's and the receiver's names, addresses and phones stay apart, for staff and for the Bridge. Tried on 1 Jan 2027. Our own "find your order" knows only the receiver's phone: the payer's gets "not found" |
| An address corrected in Admin | Keeps its metadata. An ID that names the old area stays beside the new words ([LL-110](#ll-110)). 31 Dec |
| "Are you sure?" in Admin, with Enter held down | Medusa's own question puts "Cancel" first, and nothing was deleted, held up to 3 seconds. A page of your own that uses the browser's `confirm()` is answered with yes by the held key: use Medusa's `usePrompt`. Tried on 31 Dec with a real key in Chromium; the fault was seen first by the [CETECH shop's team](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#a-held-key-that-said-yes) |
| The amounts of an order's lines | Come only when the order's `total` is asked for too: `fields=id,*items` gives lines without a total. 28 Dec |
| Services | One sent with the default shipping profile is refused at checkout |

**Do:** write the test down with the version, and run it again after an update. Never put anything private in product metadata.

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
Paystack refuses `.test` emails. One account has one secret key for each mode, shared by every shop on it, so renewing it for one shop stops payments in the others.
- **Corrected 27 Dec:** we wrote here that Paystack holds one webhook address for each mode. That is out of date. By [its guide](https://paystack.com/docs/payments/webhooks/) an account can have several, separately for test and live, and each gets its own copy of an event. Read, not tried. Our own steps still told people to point the one address at Medusa, which could have cut off another shop.
**Do:** add your address beside the others and never replace one. Leave alone the payments you don't know. Before you renew a key, ask who else uses it. Read a provider's limit again before you act on an old note about it. Use a real domain in test emails. Compare amount and currency yourself before accepting "success".

### LL-079
**"Declined" is not the end of a payment. The customer may still pay on the same page.** *Medusa, Storefront, anyone with a payment page.* [Issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98), found by the Matlao team, 26 Dec.
- **What happened:** a first try was declined, the shop asked Medusa to finish the basket, and the customer then paid on the page that was still open. The money was taken and no order was made. Both shop teams and we saw it with a pretend Paystack; nobody has tried the real one, and no real customer was affected.
- **Root cause:** the payment package turns "failed" into an error, and Medusa never accepts a payment in that state again. Our tests had a payment that works and one that fails, never one that fails first.
- **Outcome:** a repair answers "still waiting" instead, with a check that runs on every change ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99), on production since 26 Dec, 21:57). Still open: a real test payment, declined first and then good, to see what the real Paystack does. An hour before the report we had told the other teams that nothing was missing in Medusa's code.
**Do:** test each payment as a story: declined, asked, paid, and the message arriving first or alone. Say "nothing that we know of" when you mean that.

### LL-083
**The package that talks to your payment company may repeat a refund, and may wait for ever.** *Anyone who takes money.* Reading `medusa-payment-paystack` 2.1.1 while repairing LL-079, 26 Dec.
- **What happened:** the package asks again up to three times when the connection breaks, for every call. For a question that is right. A refund that was already made, but whose answer was lost, would have been sent again, up to four times in all. The package also had no time limit, so a silent Paystack kept the basket locked.
- **Outcome:** each call ends after 15 seconds, a refund after 60, and a refund is sent once only ([PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99), on production since 26 Dec). Tried with a pretend Paystack that cuts the line or says nothing. No real refund was sent twice; the shop has had no real payments.
**Do:** for each call to a payment company, look up two things in the package you use: how long it waits, and what it repeats. Repeat questions, never a payment or a refund. When the answer to a refund is lost, look at the payment company's list before anybody presses again.

### LL-091
**"Cancelled" does not mean "paid back".** *Medusa, anyone who refunds.* Walking the whole journey of an order, 28 Dec ([CM-068](../handover/DECISION-REGISTER.md)).
- **What happened:** when the payment company did not make the refund, Medusa cancelled a paid order all the same and only wrote the refusal to its log. The order said cancelled while the customer's money was not on its way back. Seen with a pretend Paystack; no real order was affected.
- **Root cause:** cancelling and refunding are two steps, and the second was allowed to fail quietly. Two people working on one order could also cross each other.
- **Outcome:** in [the January release](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105), on production since 28 Dec. Without a confirmed refund the order stays open, staff read why, and an alert goes out. Changes to one order take turns. Before each refund Medusa looks at the refunds that Paystack already has. Not tried yet with a real refund.
**Do:** make the payment company refuse a refund in a test, and look at what the order, the staff and the customer are told. Look at the provider's list before anybody refunds again ([LL-083](#ll-083)).

### LL-092
**One receiver that stays silent can hold up everybody's payments.** *Medusa, anyone who sends messages to other systems.* Joining the January release, 28 Dec ([CM-066](../handover/DECISION-REGISTER.md)).
- **What happened:** Medusa's workers take one event at a time. With the Commerce Bridge silent on a local copy, each order's message waited 6 to 36 seconds, and Paystack's "paid" stood behind them all: 146 seconds.
- **Outcome:** each receiver has a waiting line of its own, beside Medusa's events, in [the January release](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105), on production since 28 Dec. A restart loses no message; one may be sent twice, with the same id.
**Do:** switch each receiver off in a test and measure how long a **payment** takes. A message to another system never belongs in the line that carries payments. A receiver drops repeats by their id.

### LL-093
**A shop's key says which goods it shows. It does not say whose basket it may open.** *Medusa with several shops.* 28 Dec ([CM-065](../handover/DECISION-REGISTER.md)).
- **What happened:** Medusa's publishable key chooses the sales channel for products. Medusa's own calls for baskets, orders and payments look only at the id. For one shop that is enough; for several shops with separate owners it is not.
- **Outcome:** our Medusa now answers another shop's id like an id that nobody has, in [the January release](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105), on production since 28 Dec.
**Do:** with more than one shop on a Medusa, test each call with the other shop's key before a second business gets one. A customer record is still one for all shops: decide early whether that is right.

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

### LL-080
**A check that starts with `!` or ends in `| tee` may never fail.** *Anyone with shell steps in CI.* Reading DonLoft's lesson on `tee`, 26 Dec.
- **What happened:** after a third seed, our CI looks for words that would mean that something was changed: `! grep -q "…" file`. Bash does not stop on a line that begins with `!`, unless it is the last one. The seed before it was written to that file through `tee`, whose own success hides a failure. We tried both in a shell: the script went on. So this check could not fail since 18 Dec.
- **Outcome:** it had hidden nothing: the last run's log shows the third seed ending well, without any of those words. Repaired in [PR 99](https://github.com/WB-DevWorld/CETECH_Medusa/pull/99), 26 Dec.
**Do:** write `if grep -q "…" file; then exit 1; fi`, and put `set -o pipefail` first (in GitHub, `shell: bash` does it). Break each new check once and see it fail ([LL-035](#ll-035)).

### LL-081
**Pieces that each pass can stop the server together. Join them before you release them.** *Medusa, anyone with waiting work.* 25 and 26 Dec.
- **What happened:** more than ten finished pieces wait for the opening, each tested alone. Joined on one machine, Medusa did not start: two of them answered the same hook (`orderCreated`), and Medusa allows one answer for each. Other pieces only worked together after small repairs. POII met the same on its main branch, with eight merges in eight minutes ([their lesson 67](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8100812712)).
- **Outcome:** all waiting pieces are kept joined and tested on one local branch, with the order and the solved conflicts written down.
**Do:** join waiting work often, not on the day of release. In Medusa, look for a second user of the same hook first.

### LL-094
**Tie waiting work to a reason, not to a date. When the date moves, ask again.** *Anyone.* The January release, 28 Dec. Worked well in the end.
- **What happened:** nine finished pull requests waited with the words "after the opening". That was right while the opening was days away. Then the opening moved, and the words stayed: the shops would have opened without repairs that were ready. The [CETECH shop's team](https://github.com/WB-DevWorld/Complicated-Storefront/blob/main/LESSONS_LEARNED.md#after-the-opening-had-come-to-mean-a-year) met the same.
- **Outcome:** one joined release, tested as a whole, one question to the owner instead of nine, and live on staging and production the same day, before any customer.
**Do:** write "waits because …" beside each held piece. When a date moves, read that list first. Closed shops are the best time for a large release.

### LL-105
**When you set a test's clock, set it for every program the test starts.** *Anyone.* 31 Dec, after the ERPNext team's 580 tests failed because 2027 had begun in their test site's time zone.
- **What happened:** we ran ours with other dates. Up to 3 January all passed; from February "a good dump removes the old ones" failed. That was no fault of the backup. The test starts a shell script with only `PATH` set, so the false clock did not reach it: the test wrote dates of February, and `find` compared them with December.
- **Outcome:** nothing to repair. On a throwaway shop whose Medusa and PostgreSQL both believed it was 1 January 2027, 10:00, eleven whole checks passed: basket, checkout, delivery days and settings, delivery area, rider, Paystack, its messages, Mobile Money, staff, the Bridge and the whole journey. Not run that way: taxes, plans, offers, several sellers and sign-in.
**Do:** before a new year, and before the first day of any new rule, run the checks with that day's date. When one fails, ask first whether each program saw the same date. `faketime` does it for most programs; our Redis would not start with it and kept the real time.

### LL-106
**The same commit passed once and failed once: look at what the test only hopes for.** *Anyone.* The stop test, 31 Dec. *Reported* by the storage work.
- **What happened:** a change passed all checks as a pull request, and the same files failed after the merge. The test sent ten orders, waited a tenth of a second and stopped the server. On a slow machine some requests had not been read yet, so they were dropped. None of those had begun an order. GitHub's log doesn't prove that this was the cause; making the wait shorter or the machine busier brought the same failure, with up to 8 of 10 dropped.
- **Outcome:** the test now waits until the server says that it has each request, and 0 of 70 were lost ([PR 117](https://github.com/WB-DevWorld/CETECH_Medusa/pull/117), not merged).
**Do:** don't just run it again. Make the rare moment common, and replace each "wait a moment" by a sign that the thing has happened.

### LL-107
**Before you pause, write down what still moves by itself.** *Anyone with automatic releases.* The owner's pause for the audit, 31 Dec.
- **What happened:** a change had been merged and its check was red, so nothing was released. "Do nothing" was not enough to keep it so. Running that check again, or merging any page of text, would have released the change; so would an ordinary deployment for another reason.
- **Outcome:** every thread was told the three things not to press, and why. The audit's own documents stay on a branch.
**Do:** when `main` is ahead of what runs, say so in one place, with the version that runs, what would release the rest, and the way to deploy only the approved version in an emergency.

### LL-109
**A test of "both at the same moment" must know when the other side really acts.** *Anyone who takes payments.* 1 Jan 2027, after [ERPNext's L-118](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/knowledge/LESSONS_LEARNED.md): a payment message and the customer's return came together there, and the stock was taken twice.
- **What happened:** we had a check for it, with the shopper and Paystack's message sent together, and it was green. But Medusa keeps a payment message for about 5 seconds before it acts on it, and our check looked after 1.5. It ended before the second side had begun, and it counted orders and not the stock.
- **Outcome:** tried again on a throwaway shop, with the shopper coming back 0 to 6 seconds after the message, most of them around the fifth second. Fourteen baskets gave fourteen orders, each with one payment and one piece promised. The same message three times, without the shopper, gave one order too. One Medusa process, a pretend Paystack. The check in the repository is not changed yet.
**Do:** find out how long each side waits before it acts, and spread the tries around that moment. Look at everything that could happen twice: the order, the payment, the stock.

### LL-110
**When you put an ID beside words, try every way the words can change.** *Anyone with addresses, or any value kept in two forms.* The shared place ID, 31 Dec.
- **What happened:** the teams agreed that an address may carry the ID of its area. Sending it worked at the first try. Then we corrected the area as staff would, in Medusa Admin: the words changed and the old ID stayed, so the two named different places. When a shop sent the address again without the ID, the ID was gone, as it should be.
- **Outcome:** found before any shop sent an ID. No shop sends one to the live system until the repair is there; it is not started.
**Do:** list who can change the words (customer, staff, another system, an import), try each, and decide for each whether the ID is replaced or removed. An ID that contradicts the words is worse than none.

### LL-111
**A package that you patch no longer gets its updates by itself.** *Anyone with Dependabot and pnpm patches.* Found on 1 Jan 2027, when [Matlao's team](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8289587614) advised everybody to look at what each automation last did.
- **What happened:** we patch two of Medusa's packages, each patch tied to one exact version. On 30 December Dependabot tried to bring Medusa 2.25.4. It stopped at the main package, because the patch for 2.24.3 would have had nothing to apply to, and its run ended red. Yet it opened [a pull request](https://github.com/WB-DevWorld/CETECH_Medusa/pull/108) that moves four of Medusa's packages and leaves the main one behind. Nothing in that pull request says so.
- **Outcome:** nothing was merged, and its checks are red. Nothing was missed either: the security repair in 2.25.4 is one of our two patches since December. Nobody had looked at the red run for two days.
**Do:** beside each patch, write who updates that package now. Read the log of the update run, not only its pull request, and never merge half a family of packages that belong at one version.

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
**25 Dec 2026:** what worked was taking turns. Teams write "started" and "done" in one shared issue and look at the free space first. Three of our merges went in together, so staging built once, not three times.

### LL-034
**A skipped check must say it was skipped.** *Anyone.* Task 5.
The outside check was green while its most useful part did not run, because a secret was missing. We believed it was set.
**Do:** a missing setting is a warning in the result, or a failure on production.
**24 Dec 2026:** it happened again in a new way. The secrets were added while a release was already waiting in GitHub's queue, and that release ran without the check. The next one was checked. After adding a secret, look at a run that **started** later.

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

### LL-071
**Find what gives way first before adding a cache or a server.** *Anyone.* Load test on throwaway copies, 24 Dec (Reported).
- **What happened:** under load the limit was one processor core for each Medusa program, not the database. Medusa's product cache made pages much faster, but a sale planned for a set time did not appear on time, and the cache shares its memory with orders and background jobs.
- **Outcome:** the cache stays off. Nothing on a server was changed.
**Do:** measure first, on a copy. Test a cache with a **planned** price change, not only a manual one, and give it memory of its own.

### LL-072
**Delete an old backup only after a new one has succeeded.** *Anyone.* [Issue 74](https://github.com/WB-DevWorld/CETECH_Medusa/issues/74), found by the Complicated Storefront team, 24 Dec.
- **What happened:** our script removes dumps past their keep time after every attempt, also a failed one. If dumps kept failing, it would delete the last good one. It was found by reading; it has not happened.
- **Outcome:** repaired and tested with a failing dump, in [the January release](https://github.com/WB-DevWorld/CETECH_Medusa/pull/105), on production since 28 Dec. An alert for a too old dump covers the rest.
**Do:** put the clean-up in the success branch, and always keep the newest few whatever their age. Let another team read your scripts.

### LL-075
**A damaged backup can empty the database you are trying to save.** *Anyone with PostgreSQL.* Reading the other teams' lessons, 25 Dec. The [Delivery Engine](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/blob/batch/m3-m8-2026-11/LESSONS_LEARNED.md#61-try-the-way-back-with-a-backup-that-is-broken) had met it with another database.
- **What happened:** we tried our own written restore command with a cut-off file, on a throwaway PostgreSQL 16 with 50,000 test orders. `pg_restore --clean` removed the live tables first, then failed on the file: 0 orders left. Listing the same file with `pg_restore -l` had reported no problem.
- **Outcome:** with `--single-transaction` the same three damaged files left all 50,000 orders in place. Tried on test tables, not on a copy of a real shop.
- **26 Dec 2026:** that option alone is not enough. [LL-078](#ll-078) has the better way, and the restore steps follow it.
**Do:** restore into a scratch database first and count. Then follow [LL-078](#ll-078). Rehearse with a broken file as well as a good one.

### LL-076
**A restore brings back what people had ended, and leaves behind what came later.** *Anyone.* Same test, 25 Dec. DonLoft, AccessLobby and POII each learned the first half separately.
- **What happened:** after a good dump we revoked a key, cancelled an order, took a new order and added a table. The restore reported success. The key worked again, the order was no longer cancelled, the new order was gone, and the new table was still there with its old rows.
- **Root cause:** a dump knows only its own moment. `--clean` removes only the tables that the dump contains.
- **Outcome:** a list of what to check after a restore stands in the [restore steps](../handover/DEPLOYMENT-AND-INFRASTRUCTURE.md#backups-and-restore).
**Do:** before a restore, save what changed since the dump: revoked keys, cancelled and refunded orders, new orders. Afterwards apply it again before opening. Always restore into a new database ([LL-078](#ll-078)).

### LL-078
**Never restore over the database in use. Restore beside it, compare, then swap the names.** *Anyone with PostgreSQL.* 26 Dec, after [AccessLobby's test](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8077874026). Corrects the advice of LL-075.
- **What happened:** we had just added `--single-transaction` and thought the steps were right. AccessLobby tried a backup from before an update. We repeated it on a throwaway PostgreSQL 16, with a newer table that points at the orders. Over the live database the restore failed, because the old table could not be replaced. Without `--single-transaction`, deleted customers came back while the orders stayed new: a mixture of two days. With it, nothing was lost, and nothing was restored either.
- **Outcome:** into a new database the same backup went in completely, and the swap of names worked. The [restore steps](../handover/DEPLOYMENT-AND-INFRASTRUCTURE.md#backups-and-restore) say so now. Not tried on a copy of a real shop.
**Do:** rehearse with the mess that a real accident leaves: a newer version, a cut file, the wrong file. A lesson you have just published is worth testing again when another team adds a case.

### LL-084
**A failed restore writes your customers' details into a log.** *Anyone who restores real data.* 27 Dec, after [AccessLobby's warning](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8125989734).
- **What happened:** we repeated it with invented customers on a throwaway PostgreSQL 16. With a wrong type, `pg_restore` printed the email on the screen and the server wrote it to its log. With a doubled number, both named that number. With a **cut-off file** the screen showed only "end of file", but the server's own log held a whole customer: number, email and phone.
- **Root cause:** PostgreSQL says which row it was working on, to help. A clean screen is no proof of a clean log.
- **Outcome:** the [restore steps](../handover/DEPLOYMENT-AND-INFRASTRUCTURE.md#backups-and-restore) say what not to copy. None of our real restores is known to have failed this way.
- **28 Dec, a better setting:** `log_error_verbosity=terse` leaves a value of the wrong type in the log. [AccessLobby's newer advice](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8129713271) held in our test: `PGOPTIONS='-c log_min_messages=fatal' pg_restore … 2>/dev/null; echo "exit $?"`. A doubled number, a wrong type and a cut-off file left nothing of a customer in the server's log or on the screen, and the exit code still said 1. It needs the **database's administrator**: for an ordinary user the connection is refused and nothing is restored.
**Do:** use that line for every restore of real data. Never paste the output of a failed restore or the database's log into a chat, an issue or a build log. Say in your own words which table and what kind of error.

### LL-096
**Two ways back. Try the one that loses nothing first.** *Anyone with a database.* Rehearsal on a test machine, 29 Dec ([result](https://github.com/WB-DevWorld/AccessLobby/issues/367#issuecomment-8192157657)).
- **What happened:** we updated the live release to the next one, took more practice orders, and went back in two ways. The old version on the database as it was: healthy after 15 seconds, all 26 orders there. The old version with the backup from before the update: healthy after 14 seconds, and the 13 orders made since then were gone.
- **Why it matters:** "restore the backup" sounds like the safe way. It is the way that loses orders.
- **Limits:** this update changed nothing in the database. After one that does, the old version may not start on it; that has to be tried for each such update. Not tried on the three servers together.
**Do:** for each release write down whether it changes the database, and which way back was tried. Restore only when the data itself is damaged.

### LL-097
**Let the command check where it runs.** *Anyone with several servers.* 29 Dec.
- **What happened:** the page that lists our servers got new ones while we worked, and the buttons moved. A terminal opened on another server than the one we meant. Only commands that read were typed, so nothing changed.
- **Outcome:** each command now begins with a check of the server's name and does nothing on any other.
**Do:** write `[ "$(hostname)" = the-server ] && …`, and read the terminal's title before typing. A place in a list is not a name.

### LL-098
**A test at the wrong moment proves nothing. Measure when it happens first.** *Anyone with a program behind a web server.* 30 Dec. Corrects what we wrote on 29 Dec.
- **What happened:** other teams warned that a form can be lost when the program hangs up an idle connection just as the web server uses it. Medusa's answer says "timeout=5", so we sent most of 19,562 requests around 5 seconds, lost none, and told all teams so. [AccessLobby](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8199475496) then lost 40 of 4,050 in a trial of its own. We measured: Medusa hangs up after **6.0** seconds, because Node adds one. Most of our requests had missed the moment.
- **Outcome:** sent between 5.96 and 6.04 seconds, 31 of 1,260 were lost behind Caddy and 11 of 1,260 behind Traefik, on one machine. The sender gets a 502, and nothing sends the form again. Two repairs, each with 0 of 1,260 lost: the web server lets go after 4 seconds (Caddy: `transport http { keepalive 4s }`), or the program keeps the connection for 95. With the second, also look at [how long the program takes to stop](https://github.com/WB-DevWorld/POII/issues/446#issuecomment-8233312709).
**Do:** before you write "none lost", make the test fail once: on an unrepaired copy, or with the moment measured. A large number of tries is no proof that one of them was the right one.

### LL-099
**Count the fault just before the repair, with the same check as after.** *Anyone who repairs something that happens now and then.* Mixed-up tax lines ([LL-090](#ll-090)), 30 Dec. Worked well.
- **What happened:** the fault came only in some baskets. Just before the release our check on staging found 9 of 48 basket lines wrong; just after it, 162 of 162 were right. The [storefront team](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95) looked by itself the next morning: 24 of 24.
- **Outcome:** nobody had to believe that it was gone.
**Do:** without the number from before, "all good" may only mean that the check doesn't see the fault. Ask the team that reported it to look too.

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
- **Outcome:** with the packages in a stage of their own, the same change wrote 42 MB and built in 15 seconds, not 55. The two images held the same files. In the Dockerfile since the change of 29 Dec; its limits are in [LL-095](#ll-095) and [STORAGE.md](../operations/STORAGE.md).
**Do:** before cleaning up, change one line, build, and look at which layers are new. What changes daily must not share a step with what changes monthly.

### LL-073
**One place, one voice and one owner for each question between teams.** *Anyone.* Shared storage and product data talks, 24 and 25 Dec.
- **What happened:** six teams each built a storage tool for the same servers on one day. Two shared discussions were then opened at the same minute. Later, two of our own branches used the field name `closed` with different meanings, one a weekday and one a list of dates.
- **Outcome:** one issue became the only place ([issue 77](https://github.com/WB-DevWorld/CETECH_Medusa/issues/77) points to it), and all nine teams answered there in half a day. The field was renamed before a shop relied on it.
**Do:** search for an open discussion before you build or open one. Let one thread answer for the team. Write a shared field's name, shape and "empty" meaning in one table first. When every team is an agent on the same model, agreement is weak evidence: ask for tests. And teams agreeing is not the owner's yes.

### LL-074
**Let someone who did not write it try to break it.** *Anyone, agents most of all.* Reviews of 25 Dec. Worked well.
All of the author's tests passed for LL-068 and LL-069. A second thread, given the change and asked where to look hardest, found four faults in the first and changed the plan of the second, in minutes.
**Do:** for money, orders and production data, give the change to a fresh reader who **runs** it. Name what worries you. Ask for findings, not for a yes.

### LL-077
**Writing lessons down is half the work. Somebody has to read them.** *Anyone.* The owner's request of 25 Dec to all teams.
- **What happened:** nine teams wrote lessons, and most reviewed their own every three days. [POII](https://github.com/WB-DevWorld/POII/issues/446) looked and found the same lessons learned separately by up to six teams. Not one of our own documents linked to another team's lessons either. Our first evening of reading them led to LL-075 and LL-076 and a corrected restore command.
- **Outcome:** one [shared noticeboard](https://github.com/WB-DevWorld/POII/issues/446) for all teams, and [our record of what we took over](LESSONS_FROM_OTHER_TEAMS.md).
**Do:** read the others' lessons on a schedule. For each one that fits, try it on your own system the same day, and write down what you did with it. A lesson that costs others money, data or a day goes on the noticeboard the day you learn it.

### LL-082
**Look at the switch before you agree who does what.** *Anyone.* [Who packs an order](https://github.com/WB-DevWorld/cetech-woocommerce-delivery-engine/issues/285#issuecomment-8078964692), 25 Dec.
- **What happened:** three teams agreed that staff pack every order in Medusa Admin. That fitted a switch in ERPNext that we all took to be off on production. Its team read it: it was on, so each order would have been sent twice. The staff guide had to be written three times in two hours.
- **Outcome:** two clear ways, with a table that tells staff which one applies ([guide](../handover/STAFF-GUIDE-ORDERS.md#2-packing-and-sending)). Nothing had gone to staff yet.
**Do:** let the team that owns a setting read it on the live system and write the time beside it, before anybody writes instructions on top of it.

### LL-085
**Agree who makes a thing visible before the first one arrives.** *Anyone whose products come from another system.* [issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95), 27 Dec.
- **What happened:** the first product for a planned walk through an order reached staging as a draft, as designed. Then nobody was there to publish it: the team that sends products never changes the status afterwards, and neither shop's team knew of a person of theirs with a sign-in to Medusa Admin. The sending team noticed it less than five hours before the walk, and saw that the same question was open for production.
- **Outcome:** published within half an hour of the question. Four teams then agreed on two stages: the first products arrive as drafts, are checked, and are published together on the owner's word; later ones are published at once, because a person has already approved them. The owner's yes was still open on 27 Dec.
**Do:** for each state in which something waits (draft, paid, packed), write down who ends it and where that person sees it. Ask it when the connection is designed, not when the first item gets stuck.

### LL-108
**The answer may be there already. Look where it would have landed.** *Anyone, agents most of all.* The audit of 31 Dec.
- **What happened:** the audit read sixteen repositories and listed two open questions for the ERPNext team. That team had answered both the evening before, in an issue of ours. The audit had read documents and code, and not the open issues.
- **Outcome:** a second thread knew the answer and pointed to it, and one gap was rewritten and lowered.
**Do:** before you ask or call something unknown, search the issue where that question was first raised, and read its newest comments. Write the answer on the page that asked.

### LL-086
**A guide that stands at the bottom of the page guides nobody. Look at the rendered page.** *Anyone who adds to Medusa Admin.* Staff steps, 26 Dec.
- **What happened:** three new boxes were put in zones called `.before`. Types, tests and the build passed, and each box showed at the very end of its page. Since Medusa 2.17.2 those endings no longer place anything: every box goes last. The first repair did nothing either, without a word, because the saved layout names a box as `widget:<id>` and not `<id>`.
- **Outcome:** [guidance-first.ts](../../src/migration-scripts/guidance-first.ts) saves the shared layout once, and a test keeps its names equal to the boxes'.
**Do:** walk through the page in a browser at each change, at a desktop's and a phone's width, before you call it built.

### LL-087
**Cut everything at once, and ask the shop, not the server, whether it is back.** *Anyone with servers that take over from each other.* Rehearsal of 28 Dec on pretend servers.
- **What happened:** every loss of one server had passed since 23 Dec. The first cut between all three at once left the shop down for good, while the cluster called itself healthy and the alert said FIXED. The database had started without its network address and listened only to itself.
- **Outcome:** one setting on each server, and a watcher that asks for real shop data instead of a health page.
**Do:** in a drill, also lose what all servers share. Let the test, and the alarm, end only when a customer could buy again.

### LL-088
**A server that loses its power does not hang up.** *Anyone with a database behind other servers.* The same rehearsal.
- **What happened:** a restore was refused because four connections were still open, from a server that had been "dead" for minutes. PostgreSQL keeps such a connection, and any row it had locked, for about 2 hours by default.
- **Outcome:** `tcp_keepalives_*` and `tcp_user_timeout` drop it after about a minute (measured before: still held after 154 s; after: gone in 62 s).
**Do:** set them on every database that is reached over a network. Test it with a half-finished save, not an idle connection.

### LL-089
**An error message is customer data.** *Anyone who sends errors to a phone or a chat.* The same rehearsal; see also what the error file of a restore can show.
- **What happened:** our alerts promised "no customer details". The text of a database error holds the whole statement with its values, and the alert sent its beginning to an outside service. Seen with a shop key; no customer had bought yet.
- **Outcome:** alerts name the action, the table and the reason only, with a test that types a name, an email and a phone.
**Do:** build an alert from parts you chose. Never pass on a text that another program wrote.

### LL-090
**A check that looks once can pass on a fault that comes one time in three.** *Anyone with several taxes on one line, or any list whose order is not fixed.* Found by the storefront team on staging, 28 Dec ([issue 95](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95)).
- **What happened:** after one more piece was added, an item could show VAT, GETFund and GETFund, without NHIL, or lose its VAT. It looked like two requests at once, but one was enough. Medusa gives each new tax line the id of the item's **first** old one, so three taxes land on one row. Which row is first is chance, so about one basket in three stays right. The total was right all the time, and no real customer had bought. Our checks changed no basket after the first item.
- **Outcome:** a patch to Medusa that matches tax lines by their code, takes away what is left over, and gives the same rows back when a change is undone. A basket that is already wrong is put right by its next change. Not repaired in Medusa itself up to 2.25.6.
**Do:** check the parts, not only the total. Repeat a check that depends on an order nobody promised, and change a thing after making it.

### LL-095
**The same digest is not the same disk space.** *Anyone whose server builds its own images.* Storage work of 29 Dec, on a test machine.
- **What happened:** to make an unchanged packages layer cost nothing after the nightly emptying of the build cache, we gave every file a fixed time. The layer then had the same digest at each build, but the disk still grew by 750 MB a build. With the overlay2 store, a rebuilt layer that Docker already knows is written a second time, and that copy stayed after its image, all other images and the build cache were removed. `docker system df` doesn't show it. Seen on Docker 28.5.2 and 29.10.2. It needs every layer below to be the same too: with a `RUN` step under the packages that differs at each build, nothing was left behind, and nothing was saved after an emptied cache either.
- **Outcome:** no fixed times in our Dockerfile. A layer that differs is freed with its image. On the same small test, the containerd store kept one copy and freed it, and so did overlay2 with images pulled from a registry.
**Do:** fixed times only where the image is built elsewhere and pulled. Measure the disk itself (`du`, `df`) over three releases and after removing everything, not the digest and not Docker's own count.
