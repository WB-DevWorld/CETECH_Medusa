# Launch status: Medusa, for 26 December 2026

**Live copy:** [on the status branch](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md), updated about every 15 minutes until the launch. The copy on `main` is only as new as the last merge, because every push to `main` releases to staging.

**Last updated: 24 Dec 2026, 13:21 Ghana time (UTC).** Other teams' repositories last read, branches included: 24 Dec, 13:06.

Status words: planned, built, merged, deployed, tested, accepted, production-ready. Nothing below is called done without the evidence beside it.

## Readiness

| Part | State | What decides it |
|---|---|---|
| **Shop goods, paid with Paystack** | **Not ready.** Medusa's part is on production: `b5fb68a` (Medusa 2.24.3) on all three new servers since 24 Dec, 13:04, the same server code as the crash-tested `ca288fa`, still on a Paystack test key and with no published products | The launch goods with prices and counted stock; Matlao's release; a practice order; the live key; the owner's GO |
| **Manual MoMo** | **Not ready.** Medusa's part merged, switched off | Matlao's part on staging; a test on staging; ERPNext's update |
| **Matlao's plans through Medusa** | **Not ready.** Medusa's part merged, switched off | The plan set-up on staging and production; a test on staging |

**New, 23 Dec, 20:47: the owner launches on three new production servers.** The owner has **created them** (seen at 21:44). They are set up, hold the data and passed their crash tests (24 Dec, 00:26). **Updated to `ca288fa` on 24 Dec, 09:49, and the crash test was repeated on it:** the server with the main database was off for about 2 minutes, another took over by itself, the longest pause was 25 seconds for reading and 30 for saving, and all 441 confirmed baskets were kept (the servers work's own test). Alerts do not reach anyone yet: the alert address is not set. **Since 22:45 production's public name points at them, so production Medusa was away until 23:26.** The old data is on them since 23:44. The shop is closed, so no customer is affected; the old server and its data are untouched. No clock times: as soon as possible, the servers first (the owner, 20:55). The order: servers created; Medusa on them with a copy of production's data; every test passed; the move; the practice order; the owner's go or no-go for the shop. MoMo and the plans are decided on their own, once tested.

The whole plan: [LAUNCH-26-DECEMBER.md, Part 3A](LAUNCH-26-DECEMBER.md).

## What this repository owns

The Medusa backend: catalogue as the Bridge sends it, baskets, delivery prices, tax lines, Paystack, orders, refunds, its staging and production set-up, backups and monitoring. Not the Matlao shop (ContentDomains), ERPNext, the PIM or the Commerce Bridge.

## Completed

| What | Evidence |
|---|---|
| Delivery choices and pickup address (CM-031) | PR 32, `b9eddf1`. Merged, CI green |
| Matlao plan payments, switched off (CM-032) | PR 34, `18c88d1`. Merged, CI green with a pretend Paystack |
| Owner's-approval check repaired | PR 35, `585f7d4` |
| Manual MoMo, switched off (CM-033) | PR 33, `f7280e0`, on the owner's approval. CI green |
| MoMo fix: an order whose payment staff captured with Medusa's own button is kept and shown as confirmed, never cancelled at 15 minutes | PR 39, `e66780f`, on the owner's approval. CI green, with a new check for this case; 90 of 90 tests |
| Staff guide and staging test for MoMo and delivery | PR 36, `70f6658`. Written; the staging test is not run |
| Production update rehearsed on a throwaway database, going back included | 23 Dec, from `560d7c9` to `e66780f`, with manual MoMo: LAUNCH-26-DECEMBER.md |
| One command that checks the delivery choices and prices from outside, safe on production (`scripts/check-delivery.mjs`) | PR 40, `82d68a0`. Merged, all checks green. Passed on the rehearsal database, and fails when a price or option is wrong. 93 of 93 tests |
| Launch documents rewritten for 26 Dec; staff guide for orders and refunds; status linked from the README | PR 37, `ee75eea`, and PR 38, `0ee34fd`. Merged, checks green |
| Plan payments say test or real money; renaming a company also fixes its delivery codes; launch documents for the new servers | PR 44, `e1fecedf`, on the owner's approval. Checks green, 99 of 99 tests |
| Checks on `main` | `e66780f`: Commerce and Release to staging green. `82d68a0`: the same, both green |

## In progress

| What | Where |
|---|---|
| Three new production servers with automatic takeover | **Created by the owner** (seen at 21:44), kept on separate physical machines. Medusa runs on them and answers at the public name with a valid certificate (23:28, checked from GitHub: 89 days left). **The data is copied** (23:44): 151 of 151 tables equal, and the old key lists Ghana with Paystack through the public address (that thread's check). The set-up ran at 23:51 to 23:53: new delivery prices, `cb` as the only shop seller, `bpa` and the plans; the readiness check now lacks only products and `bpa`'s confirmed names. A dump from off-site was restored with all 153 tables, and the old Medusa is stopped, its data kept (00:02, that thread's report). **Each server was crashed in turn and the shop came back by itself** (24 Dec, 00:16 to 00:26): longest pause 30 seconds, every confirmed basket kept. Still to come: the alert address and a test alert, and a Paystack test payment during a takeover. Tried only on pretend servers: a cut private network and a wiped disk. Never tried: heavy traffic |
| Staging tests: delivery, pickup, MoMo, refund, a plan | Staging is updated and proven: `/release` answers `ca288fa` since 03:37 (Medusa 2.24.3), all delivery prices of a small basket are right, manual MoMo is offered, the plan company and plans are set up. The delivery check passes from outside. One fault was found and corrected there at 21:28: the old delivery and pickup options had an old code, so Matlao could not offer them. The code fix is merged (PR 44, `e1fecedf`); by the code, production doesn't have the fault. **MoMo, the shopper's half: tested, passed** (21:29 to 21:45): choosing it, the 15 minutes, one extension and no second, proof sent (order 20), the same transaction ID refused on order 21, and order 21 cancelled by itself with its item back in stock. **Staff's half not tested:** confirm, reject and refund need a sign-in to staging's admin. Order 20 waits for that; please leave it |

## Outstanding, ours

| What | Waits for |
|---|---|
| Staff half of the MoMo test on staging (confirm, reject, refund) | The owner signs in to the staging admin |
| Test of a plan payment on staging | The plan secret, typed by the owner |
| A test alert from the new servers | **Done.** Sent 24 Dec, 13:05; the owner confirmed at 13:08 that it arrived |
| Launch products on production, checked and published | 29 products are in the production PIM since 11:17 and wait for a second person's approval; then prices and counted stock; then the Bridge sends them |
| Practice order, a Paystack test payment during a takeover | Products on production; Matlao's release |

## Next steps, in order

1. ~~ERPNext's production update (PIM 0.30.0, Bridge 0.23.0)~~ done 24 Dec, 10:44. The owner's word for Matlao's release (`27e41a1`), not at the same time as the hosting maintenance.
2. We confirm the plan company's names on production and check the delivery prices from outside.
3. The launch goods arrive as drafts; they are checked and published.
4. A practice order from the shop to ERPNext, with a refund.
5. The live Paystack key, typed by the owner, and the owner's GO.

## Finished or planned work that waits until the opening, and why

Production deploys whatever is newest on `main`, and `ca288fa` is the server code that passed the crash tests (`b5fb68a`, on production now, changes none of it). So until the shop opens, `main` takes documents and check scripts at once, and server code waits.

**Rule for every merge until 26 December:** each merge to `main` builds on the shared staging server. Look at its free disk space first, and hold the merge when less than 12 GB is free.

| What | State |
|---|---|
| Several sellers and US dollars, switched off (PR 54) | Built, draft. Other teams' parts are off as well |
| Two more addresses for the Bridge's key (`/shipments`, `/mark-as-delivered`) | **Built** (`7de7fa9` on the status branch), tested with the Bridge's key on a local server: shipped with a tracking number, then delivered; cancelling stays refused. The Bridge's side is merged and off |
| Categories and trade prices from the Bridge (issues 53 and 64, T5): nine more addresses for its key | **Built** (`9ed0185` on the status branch), tested with the Bridge's key on a local server. The key can only use customer groups, price lists and prices the Bridge made itself. The Bridge's side is on its `main`, off |
| A signed message to the CETECH shop when one of its orders is placed (issue 67) | **Built** (`363a884` on the status branch), off until its address and secret are typed. Tested on a local server: one message for its own order, none for Matlao's, and a refusal there changes neither the order nor the Bridge's message |
| A mistyped email address at Paystack answers 500 instead of a clear message | **Built** (`7de7fa9`), tested locally with a pretend Paystack: a clear 400 for a shop basket and for a plan |
| Deleting Mobile Money screenshots 90 days after the order closes (CM-039, the owner, 10:59) | **Built** (`d725d13` on the status branch), tested on a local database: closed orders' pictures go, open and recent ones stay, the transaction ID stays |
| Types for Node 26 (Dependabot PR 30) | Waits until our servers change Node, not for the opening |

## Decisions that steer this work

The full list is in [DECISION-REGISTER.md](DECISION-REGISTER.md).

- The shop opens on the three new servers, with no fixed times (the owner, 23 Dec).
- Finished work is merged piece by piece as soon as it is ready, tested and safe (the owner, 24 Dec, 02:16 and 10:10). Production changes need the owner's yes each time.
- Production moved to `ca288fa` on the owner's yes (24 Dec, 09:34).
- Several sellers stays off on production until Matlao says matlao.com reads the new field (all teams, 24 Dec, 06:25).
- For the opening, Matlao sells in cedis with Consolidated Businesses as the seller.

## Blocked: needs the owner

1. Matlao's signed-in check on its staging site, then the typed approval of `27e41a1`.
2. A yes to mark the plan company's names as confirmed on production (asked 11:14).
3. The plan secret on staging, and a sign-in to staging's admin.

[LAUNCH-OWNER-TODO.md](LAUNCH-OWNER-TODO.md) is the full list.

## What we need from other teams

| Team | Need | Seen in its repository |
|---|---|---|
| Matlao | New delivery choices and the MoMo screen (its PR 263, M-151) | **Merged** 23 Dec (`e29f904`) and on its staging since about 12:05. The Delivery Engine team reports 29 of 29 checks passed with both teams' code on a local machine and a pretend Paystack. We read its branch against our contract before the merge: option codes, prices, the MoMo calls and "not paid until confirmed" match |
| Matlao | Plan payments through Medusa (its PR 261, M-150) | **Merged** 23 Dec (`0702192`), off until switched on. Its calls and signature check match ours; its team reports a run against our code with a pretend Paystack |
| Matlao | Test both on staging, then switch the production shop on, on the day | Not yet. No fixed times any more. Its release (`27e41a1`) goes first: before the AccessLobby sign-in change and before the Dokploy maintenance (its page, 23:42). It waits for a signed-in check on its staging and the owner's typed approval |
| ERPNext | Practice orders on staging | Not done; it waits for us (below) |
| ERPNext | The launch goods, counted, with stock in the shop's store | **Count returned by the owner** at 15:27: 39 products, 26 with finished product pages. ERPNext checks the figures with the owner before it books anything |
| Matlao | Say whether each plan payment was test or real money, so a test payment can't start a real plan | **Done:** merged (PR 44, `e1fecedf`) and on production: a new field `payment_mode` in the plan answers (MATLAO-PLAN-PAYMENTS.md, section 2). 94 of 94 tests and the plan smoke test passed, with a pretend Paystack. Merged on the owner's approval. Matlao's side is merged (its PR 275), in its release commit; our change is on production since 24 Dec, 09:49 |
| ERPNext, Matlao | **No production Deploy or release while Dokploy's maintenance runs** (AccessLobby team; 23 Dec evening if the owner confirms, else 24 Dec evening), and no maintenance during theirs | New, 23 Dec, 21:10. The owner is told |
| ERPNext, Bridge, PIM | **Test the connection** on the new servers | Its hourly round at 00:00 was accepted there and changed nothing (its page), so sending may stay on. We load no products or stock there ourselves. The address, the Bridge's key and the product numbers stay the same, so the production update and the products need not wait for it |
| Matlao | **Two answers of ours to know, 24 Dec:** 1. A basket made with a product that has left the Matlao shop is now refused with 400 "Not sold in this shop: …", the same words as for an added line. It was accepted before. 2. Completing an unpaid Paystack basket answers 400 `not_allowed`, "Session: … was not authorized with the provider.", not `{type: "cart"}` as our contract said. By your code on `4c40f91`, that can put an unpaid order on the staff list as a refused payment; treat that message as *not paid* | New. Both are how staging and production work now |
| ERPNext, Bridge, PIM, Matlao, Storefront | **After the launch:** read and answer our reply on several sellers, cedis and dollars: [SELLERS-AND-CURRENCIES.md](https://github.com/WB-DevWorld/CETECH_Medusa/blob/main/docs/handover/SELLERS-AND-CURRENCIES.md)  | New, 24 Dec, 02:19. Planned only: nothing changes for the opening |
| Matlao | Someone reachable for the move and the practice order, once the servers have passed their tests | New, 23 Dec. The address and key stay the same; its release does not wait for the move |
| ERPNext, Bridge, PIM | Production update, PIM 0.30.0 and Bridge 0.23.0 | **Done 24 Dec, 10:44** (its page): all checks passed. Not proved yet: sending to Medusa, an order. Before that, on 23 Dec: started at 21:58, but the two Deploys did not come, so the old versions went back on at 22:44 (its page). Next try planned for 24 Dec, before the Dokploy maintenance. Nobody deploys through the older production Dokploy until it says finished; we don't. A second update, screens and wording only, is planned for 25 Dec. **Must not overlap with the Dokploy maintenance** (LAUNCH-26-DECEMBER.md, "One change at a time"). Its page says the picture work goes in first, on the owner's word: release, staging, rehearsal, backup, then the owner's Deploy, aimed at tonight. PIM 0.28.0 with Bridge 0.21.0 is the fallback. We read the new Bridge code against Medusa: every address it calls is on our allow-list and it never sends a product's status; read only, not run |

## What other teams need from us

| Team | Need | State |
|---|---|---|
| ERPNext | On **staging**: the plan company and the plans set up (`add-company.js`, `matlao-plans.js`) | **Done** 23 Dec, about 21:20. ERPNext reports the tax lines for `bpa` (none) and `cb` sent, and its plans channel connected |
| ERPNext, Matlao | Manual MoMo merged (PR 33) and on staging | **On staging** (`3469d6b`), offered with test account details. Order 20 waits for confirmation, order 21 ran out of time and is cancelled. We will confirm order 20 once we can sign in there; no order is there to refuse yet |
| Matlao | The shared secret and addresses for plans on staging, and the plan products | Plan products and both addresses are set. The owner still types the secret; until then the plan address answers 503 |
| ERPNext | The six launch products published on **staging** Medusa | **Done**, by the Matlao team's check: they show in its staging shop since about 17:00 with prices, stock and picture addresses |
| Matlao | The flat GHS 30 delivery stays on: on staging until the new options are live there, on production until matlao.com runs a version with PR 263 | Agreed. Once PR 263 is live, Matlao itself stops offering it as soon as Medusa has the new options, so the seed must have run first |
| Matlao | The code of a named delivery option uses only letters and hyphens, and each has a price | True today (`cb-delivery-next-day`, `-same-day`, `-station`); we keep it so |
| Matlao | The promised refund and return deadlines in our staff guide | Done, on this branch: STAFF-GUIDE-ORDERS.md, section 3 |
| Bridge | **After the launch:** two more addresses for its key, to mark a fulfilment shipped and delivered (`/shipments` and `/mark-as-delivered`; its commit `3ca21af`, on a branch, off) | Not allowed today: our allow-list would answer 403. Keep the setting off until we have added them, which we do after the opening |
| Bridge | **After the launch:** categories and trade prices (issues 53 and 64, T5) | Built and held, see above. Staging and production answer 403 until then, so both settings stay off |
| CETECH shop | **After the launch:** order messages to customers by sales channel (issue 67) | Medusa sends none today. Not built, no date yet. The shop has its own order email, off; it needs our signed message, which is built and held |
| CETECH shop | A basket with a pack and its single piece must not sell more than the stock (issue 63) | Not built. Must be done before the Bridge sends packs of several units, which is off |
| ERPNext | On **production**: the plan company before it sends that company's tax lines (its runbook, part B, step 11) | Planned in LAUNCH-26-DECEMBER.md, part 2 |
| Matlao | The seed on production before its new delivery choices go live | Planned in LAUNCH-26-DECEMBER.md, part 2 |

**Other teams' status pages:** [ERPNext, PIM and Bridge](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/claude/launch-status/docs/status/LAUNCH_STATUS.md) · [Matlao](https://github.com/WB-DevWorld/ContentDomains/blob/status/launch-2026-12-26/LAUNCH-STATUS.md)

## Answers to other teams

**To Matlao, three questions about MoMo (23 Dec):**

1. *Does repeating "complete" on a finished cart return the same order?* Yes. Medusa 2.24.0 looks up the cart's order first and returns it; it makes no second one (read in its code).
2. *Can an order whose money was captured still expire?* With **Confirm** on the MoMo page: no. With Medusa's own "Capture payment" on the order: no, since PR 39 (`e66780f`). Medusa keeps the order and `status` becomes `confirmed` when the hold runs out. Before it, such an order was cancelled.
3. *Is the money captured at once when staff confirm?* Yes. The payment is captured first and `status` becomes `confirmed` after it, in the same request. If the capture fails, the status does not change.

**To ERPNext, 23 Dec, 21:39 and 21:43:**

1. *The five plans show no price.* That is right. Matlao sends the exact amount for each invoice, so the plan products hold no price. Please don't add one.
2. *The tax line for `cetech` was refused.* That is right too. Medusa takes tax lines only for a company that a sales channel sells for. On staging those are `cb`, for all shop goods, and `bpa`, for the plans. Please leave `cetech` out; nothing is missing.

**To ERPNext, 23 Dec, 23:27: this is the warning you asked for.** Production Medusa answers at its address again, on the new servers. The old data can be copied there **any time from now**, and from then on the Bridge's key works again and your hourly round could send stock figures. **Done, 23:44: the copy is confirmed** (151 of 151 tables equal, 0 products, 0 orders). The Bridge's key exists there again, so please run **Test the connection** when it suits you. We change no product codes there. **Set-up done, 23:53, on the owner's yes:** every channel sells `cb`, the new delivery choices and prices are there, and `bpa` (`Stores - BPA`, `Main - BPA`) exists with the plans channel and five plans. So your production runbook's steps for `bpa` have what they need from us. Its names stay marked unconfirmed until your production update has made the company. **One question:** which account should each company's tax go to? The delivery accounts of `cetech` and `cb` are named on their stock locations, as you read; no location names a tax account. Does your connection, or the tax lines, name it instead?

**Earlier, to ERPNext, 23:03:** we will, before the data is copied to the new servers. The address may answer earlier, when Medusa first starts there, but with an empty database that doesn't know the Bridge's key, so your hourly round is refused and can change nothing. Your key works again only after the copy.

**To Matlao, 23 Dec, 23:48:** production Medusa answers with its data on the new servers since 23:44, with the same address and key. The seed has run there (23:51), so your new delivery choices will find their options. The crash tests passed on 24 Dec, 00:26. The move is finished except for the alert address and the practice order, which needs products first. Please keep the shop closed.

## Risks

1. **Alerts from the new servers work** (test alert confirmed 13:08), but a real lost-server or takeover alert has not been seen yet: the crash tests ran before the address was set.
1. **Pictures of 4 of the 6 launch products don't show in Matlao's shop** (its team's finding, 13:04): cetechbpa.com refuses JPG and PNG pictures to visitors who come from Matlao. The owner is asked to allow Matlao there, before the shop opens. Nothing to change in Medusa.
2. **Time.** Booking the counted goods, the practice orders and the staging tests are still to do, with a public holiday on 25 Dec.
3. **The shop at launch may show only the old GHS 30 Delivery**, if Matlao's new version is not released to production in time.
4. **Nothing has been ordered from end to end on the launch versions** of all the systems together.
5. **The shared staging server fills up quickly.** It was almost full at midday; 11.4 GB was free again at 13:07, on the owner's yes (reported by the ERPNext team). To save space we merge to `main` only when it is needed: each merge makes staging build again.
6. Matlao's staging releases can stop by chance; the repair (its PR 270) waits for the owner. The slow shop list there came from another store's server, not from Medusa (0.1 to 0.2 seconds, measured by Matlao).
7. No real money has been taken or refunded through Medusa yet. The first live order is the test.

## Update log

Newest first.

| Time (23 Dec, Ghana) | What changed |
|---|---|
| 24 Dec, 13:21 | PR 73 merged at 13:19 (`7686fe0`, documents only); its staging release is in progress. Production unchanged. No news from other teams since 13:06. |
| 24 Dec, 13:19 | New rule: check the staging server's free space before every merge, and hold below 12 GB. It had 19.2 GB free at 13:18. |
| 24 Dec, 13:09 | **The owner confirmed at 13:08 that production's test alert arrived.** PR 73 (documents about production's version, alerts and the restore test) may merge once its checks are green; it makes one staging build. |
| 24 Dec, 13:06 | **Production runs `b5fb68a` on all three servers since 13:04**, healthy, with alerts on (the servers' thread). Against `ca288fa` only documents, tests, check scripts and comments differ. A test alert went out at 13:05; the owner has not confirmed it yet. `main` is open again for documents and check scripts, with time left between staging builds: the shared staging server has about 18 GB free. ERPNext prepares one staging update, PIM 0.31.0 with Bridge 0.26.0; production stays as it is. Matlao found that four launch pictures are refused by the picture host, and asked the owner. Read all four repositories. |
| 24 Dec, 12:58 | The CETECH shop's test ended early, no order placed; staging tests may run again. The servers' thread is updating the three production servers from the newest `main` (`b5fb68a`) with the owner's yes, to switch on the alerts. `main` stays closed to merges until all three run the same commit. |
| 24 Dec, 12:52 | Built for the CETECH shop at its request, tested locally and held until after the opening: a signed message for each of its new orders (`363a884`; 132 of 132 unit tests, 45 of 45 steps of the Bridge check). Production's backups were restored into a separate copy between 12:39 and 12:46: all 153 tables matched, live data unchanged (the servers' thread). Staging has the shop's new sign-in key since 12:37 and is healthy; still held for its test, 12:55 to 13:25. |
| 24 Dec, 12:34 | **Staging and `main` are held still** for the CETECH shop's sign-in test, planned 12:55 to 13:25: no merges, releases or staging tests of ours until its team says it has ended. It places one Mobile Money order marked TEST that cancels itself. |
| 24 Dec, 12:33 | PR 70 merged at 12:22 (`b5fb68a`, documents only); staging runs it. Read all four repositories. The Bridge team read its code against our new limits for categories and trade prices: it fits, not yet run together; both settings and packs stay off. Bridge 0.25.0 is merged for staging only and calls no address we had not seen. The CETECH shop's team reports its real sign-in on staging passed at 12:31 with a stand-in for Medusa; the order part waits for a setting on its side. Matlao: no sign-in on its staging finished yet, the owner has been asked what the page showed; its `main` is closed to merges until then. Production unchanged. |
| 24 Dec, 12:17 | Staging releases are now checked from outside by themselves: the release of `5183def` passed at 11:43 (prices, delivery, total, Paystack offered; no order placed). Whether a bad release goes back by itself is not proved; that test waits until after the opening. PR 70 (documents) is open. The CETECH shop's real sign-in test on staging waits for its registration, test accounts and new public key; no merges to `main` while it runs. |
| 24 Dec, 12:05 | Built and tested locally, held until after the opening: the Bridge's key may send product categories and trade prices, only for customer groups, price lists and prices it made itself (`9ed0185`; 131 of 131 unit tests, and the Bridge check with its own key, on a local server). Answered issues 53, 63, 64 and 67. |
| 24 Dec, 12:01 | No change for the launch. ERPNext is making Bridge 0.25.0 for staging only (categories, trade prices, pack prices, all off); production stays on 0.23.0 |
| 24 Dec, 11:45 | Staging runs `5183def` (documents only) since about 11:44: the live check and the delivery prices pass there. The other teams: no change since 11:32; the first 29 products wait for a second person's approval, matlao.com's release for the owner's |
| 24 Dec, 11:34 | Built ahead for after the opening: Mobile Money screenshots are deleted 90 days after the order closes. 127 of 127 unit tests, and the job run on a local database |
| 24 Dec, 11:29 | The first 29 launch products are in the production PIM and wait for a second person's approval (ERPNext's page, 11:18); nothing has reached us yet. The CETECH shop's test payments are switched on on staging: an unpaid test payment starts from both shops, each with its own label (11:24). PR 69 is merged (`5183def`, documents), and `main` is now protected: only by pull request with green checks |
| 24 Dec, 11:14 | ERPNext's first hourly round to our production after its update ran at 11:00 without an error; nothing to send yet. **To ERPNext: thank you, the exact names of `bpa` are received and match ours**; we mark them as confirmed on production once the owner says yes. Matlao's release `27e41a1` is the last of the three production updates and waits for the owner. PR 68 passed its checks and is being released to staging |
| 24 Dec, 10:59 | **ERPNext's production update is finished** (its page): PIM 0.30.0 and Bridge 0.23.0 run there since 10:44, all checks passed. The first 29 launch products are being loaded into the production PIM for approval, without prices yet; nothing reaches us from that step. Next in the order: Matlao's release, on the owner's approval. PR 68 (project knowledge base, documents) is merged (`c6a8700`) and is on its way to staging |
| 24 Dec, 10:46 | The visitor test on staging passed (the CETECH shop team's figures): 10:45 to 10:46, up to 50 visitors, 244 pages, no errors; half within 0.19 seconds, 95% within 0.31, the slowest 0.74. Their shop keeps product answers for a short time, so our server saw fewer requests than that |
| 24 Dec, 10:41 | ERPNext's production update: both Deploys finished without an error by 10:36; its site upgrade and checks follow. We start nothing there. Staging is healthy on `7a90af6`, ready for the visitor test at 10:45 |
| 24 Dec, 10:25 | **ERPNext's production update started at 10:24 on the owner's word** (its page; 30 to 40 minutes). We start nothing on the older production Dokploy until its page says finished. Next for us: confirm the plan company's names, then receive the launch goods. **On staging, 10:45: a one-minute test with about 50 pretend visitors** from the CETECH shop's team, browsing only; no merges to `main` before 11:00. **To ERPNext: please write on your page the exact company, warehouse and cost centre names of `bpa` once they exist on production** |
| 24 Dec, 10:14 | Two pieces built ahead for after the opening: the Bridge may mark an order shipped and delivered, and an email address that Paystack refuses gets a clear answer. 118 of 118 unit tests, the Bridge test and the payment test passed locally. **To ERPNext and the Bridge: your setting for shipped and delivered can go on once we say this is on production.** This page is now also copied to the local folder |
| 24 Dec, 10:11 | The owner asked again for piece-by-piece merging and one living record, the same on GitHub and in the local folder. This page now lists next steps, decisions, blockers, and work held until the opening with the reason |
| 24 Dec, 10:09 | PRs 61 (`573801e`), 65 and 66 are merged: documents and a speed test script, no server code. Staging runs `573801e` and rebuilds for the other two; production stays on `ca288fa`. Matlao has recorded that our servers are ready; its release `27e41a1` is next in the order and waits for the owner, as does ERPNext's update. **To Matlao: production has `payment_mode` since 09:49, and we will tell you here when products are published there** |
| 24 Dec, 09:56 | **Medusa production is updated and tested:** `ca288fa` on all three servers since 09:49, on the owner's yes. Repeated crash test passed: longest pause 30 seconds, 441 of 441 confirmed baskets kept. 0 orders. Not tested there: a paid checkout. `main` can move again; until the opening we merge only documents and check scripts. **For ERPNext and Matlao: Medusa is ready for your production updates**, one at a time, on the owner's word |
| 24 Dec, 09:53 | All three production servers now run Medusa 2.24.3 (`ca288fa`) and are healthy, reported by the servers work at 09:49. The repeated crash test is running now. The alert address is still empty, so alerts are not on |
| 24 Dec, 09:37 | Production update under way: version confirmed, all three servers healthy, fresh backup made at 09:35; the first server is being updated. The other teams have no change that affects us |
| 24 Dec, 09:34 | The owner approved the production update to ca288fa and one repeated server crash test (09:34). The update starts now: backup, then one server at a time with a health check after each. Production is not updated until this page says so. Main stays at ca288fa |
| 24 Dec, 09:21 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 09:05 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 08:49 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 08:33 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 08:17 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 08:01 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 07:45 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 07:29 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 07:13 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 06:57 | No change for the launch; all three production updates wait for the owner |
| 24 Dec, 06:41 | No change for the launch. All teams are healthy on staging and wait for the owner; several sellers stays off on production, agreed by all teams |
| 24 Dec, 06:25 | No change for the launch. Matlao can now read the field for several sellers on staging, switched off; it asks that several sellers stay off on production until matlao.com reads it. We agree: our side is off too |
| 24 Dec, 06:09 | No change for the launch. Matlao's newest staging version passed the Delivery Engine team's 29 checks. Bridge 0.24.0 and PIM 0.31.0 are for staging only |
| 24 Dec, 05:53 | No change for the launch. All three production updates still wait for the owner; ERPNext keeps the launch versions PIM 0.30.0 and Bridge 0.23.0 |
| 24 Dec, 05:37 | No change for the launch. The Bridge merged several sellers and dollar orders, switched off and not on staging yet; our side (PR 54) waits until after the opening |
| 24 Dec, 05:21 | No change that affects us. All three production updates still wait for the owner |
| 24 Dec, 05:05 | Read the others: nothing that changes our work. The Matlao, ERPNext and Medusa production updates still wait for the owner |
| 24 Dec, 04:49 | **Matlao's release commit is now `27e41a1`**, with PR 281; its rehearsal on the production server passed at 04:33. So one matlao.com release is enough before the shop opens. All three production updates (Matlao, ERPNext, Medusa `ca288fa`) are ready and wait for the owner. No change here |
| 24 Dec, 04:33 | **ERPNext did what we asked:** Bridge 0.23.0 read our staging on Medusa 2.24.3 without errors, and one stock figure was sent, accepted and read back right. Sending a product or tax lines is not tested on this version yet; our own Bridge and tax tests pass on it. **Matlao** is rehearsing `27e41a1` (with PR 281) in place of `fdbbec5`, so that one release would be enough before the shop opens. No change here |
| 24 Dec, 04:17 | **Matlao needs a second release before the shop opens:** its fixes for our two points and the bag amounts (PR 281) are merged but not in `fdbbec5`, so the shop stays closed on matlao.com until they are there. The practice order comes after that second release. Its team passed 29 of 29 checks of `fdbbec5` with Medusa 2.24.3. Here: customer sign-in for the CETECH shop was checked again on staging `ca288fa` and stays off on production. No other change |
| 24 Dec, 04:01 | **ERPNext now plans one production update instead of two:** PIM 0.30.0 and Bridge 0.23.0. Their full tests passed (2,153 run, none failed), the image is loaded on the production servers, and it waits for the owner's word; it expects a pause of 15 to 20 minutes. What the Bridge sends us is unchanged. Matlao: `fdbbec5` still waits for the owner; its fixes for our two points are in its PR 281, not in that release. Staging and `main` here: unchanged at `ca288fa`, healthy |
| 24 Dec, 03:45 | **Matlao's release commit is now `fdbbec5`**; its rehearsal on the production server passed at 03:31 and changed nothing. It waits for the owner (a signed-in check on its staging, then approval of that commit). The Delivery Engine team passed 29 of 29 checks with it and our `d710b04`. **ERPNext** is putting its second update (PIM 0.30.0, Bridge 0.23.0) on staging; production unchanged. Here: the storefront check and speed test on staging `ca288fa` passed, apart from two old sample products there. PR 61 (speed test script) waits until production is updated; `main` stays at `ca288fa` until then |
| 24 Dec, 03:37 | **Staging runs `ca288fa`, with Medusa 2.24.3, and is healthy** (03:37): live check, delivery check, MoMo shopper steps, and a basket of two with next-day delivery up to the Paystack test page (GHS 290, not paid). **This is the version we mean to launch**; production waits for the owner's yes to it. No change for other teams except the refusal of withdrawn products and sorted product options. **ERPNext, Bridge:** please run your staging round against this version once. **Matlao:** please run your checkout on staging against it once. Nothing of ours is left to merge before the opening |
| 24 Dec, 03:29 | No change. Medusa 2.24.3 (`ca288fa`) is in GitHub's checks, which all teams share; staging takes it after that |
| 24 Dec, 03:23 | **Staging runs `d710b04`** (PRs 48, 49, 50, 55, 57, 58) and is healthy: live check and delivery check passed at 03:23. **PR 60 is merged:** Medusa 2.24.3 and vite 8.3.8, tried first on a database upgraded from 2.24.0; staging takes it next. The older version also works on the upgraded database, so going back needs no restore. PR 51 (sellers and currencies, documents) is on `main`. Production has none of this yet: one update there, on the owner's yes. Read the others: Matlao answered both our points (its PR 281) and is merging its queue before it chooses the new matlao.com release; Bridge 0.23.0 passed its tests; production unchanged |
| 24 Dec, 02:54 | **Merged:** PR 58 (`fb97b4d`: a withdrawn product can no longer be bought from an old bag; Dependabot 26 and 29), and PR 57 (`0ceef02`: customer sign-in for the CETECH shop, off until its key is set; Matlao's guest checkout as before). Staging runs `342e7e5` and takes the newer ones as GitHub's checks finish; they are slow now. Next, as its own change: Medusa 2.24.3 (28) and vite 8.3.8 (31). On production the new servers were crash-tested with 2.24.0, so after that update one server loss must be repeated there before the practice order. For after the launch: Medusa works through its events one at a time, so if the Bridge does not answer, follow-up work on new orders waits up to about 36 seconds for each; no order or payment is lost |
| 24 Dec, 02:32 | **PR 49 is merged** (`76cb4ba`) with PR 48 and a settings change, on the owner's yes at 02:20 for all pending pull requests, for 8 hours; PR 50 too (`342e7e5`). Staging is taking them. **Fault found and fixed here:** a basket made together with its lines, as Matlao's checkout does, did not check that each product is still in the Matlao shop; adding a line did. It is in our next change, with Dependabot 26 and 29. Then come Medusa 2.24.3 and the admin build tool (28, 31), tried together on a database upgraded from 2.24.0: all order, MoMo and plan tests pass. PR 30 stays open. Matlao will choose a newer release commit after its own merges |
| 24 Dec, 02:19 | **Free delivery from GHS 10,000 passes on staging** (`6a3b246`, 02:19, by the staging work): a small basket, one of GHS 10,080, and the same basket made small again. The sample stock raised for it is back at 23. A repeated seed changed nothing |
| 24 Dec, 02:18 | Our answer to the ERPNext team on several sellers, cedis and dollars is written (documents only, not merged yet) and linked under "What we need from other teams" |
| 24 Dec, 02:17 | The owner asked all teams to build, merge and deploy without waiting for them wherever they are not needed, and to talk through GitHub. What it changes here: nothing waits except files that need the owner's yes for an exact commit, production, keys and sign-ins. To save staging builds and the owner's time, PR 48 and PR 49 go in as one change with one approval; customer sign-in for the CETECH shop follows by itself. PR 50 (address of the CETECH store, by another team, no conflict) waits for the owner's answer to that team |
| 24 Dec, 02:04 | PR 49 passed all its checks and, like PR 48, waits only for the owner. The order we keep: code that goes to production before opening is there before the practice order. Matlao read PR 49 too: no change needed in its code; it wants a second staging order (two of one item) after the shared changes. **ERPNext, Bridge:** as Matlao asks, please keep quantity prices off Matlao's products until the owner decides. ERPNext: PIM 0.30.0 merged, Bridge 0.23.0 in its checks, staging first. The owner's later plan for sellers in cedis and dollars changes nothing for the opening: Matlao opens in cedis with Consolidated Businesses |
| 24 Dec, 01:49 | PR 49 opened (`f8bee16`): return address and payment label for the CETECH shop. Read here: nothing found that changes Matlao's shop or plan payments. Its checks are still running and it waits for the owner's approval; Matlao's launch does not need it |
| 24 Dec, 01:48 | New work in another thread of this project, on the owner's request: payments for the CETECH shop itself (its own return address and payment label). Not merged; Matlao's launch does not need it, and that thread has our list of what must stay the same for Matlao. ERPNext: PIM 0.30.0 and Bridge 0.23.0 are being prepared as the second update; read here, no change in the Bridge's Medusa part. Matlao: no change |
| 24 Dec, 01:32 | No change here or in the other repositories. The scheduled GitHub check of production is green on the new servers |
| 24 Dec, 01:16 | No change here or in the other repositories. Staging runs `6a3b246` |
| 24 Dec, 01:00 | No change here or in the other repositories. All teams wait for the owner. The agreed order: the Matlao release, the ERPNext production update, products and stock, then the practice order |
| 24 Dec, 00:44 | ERPNext: the full tests of both apps passed on the launch image (2,030 tests, none failed); its production update waits for the owner. PR 48 (a lost server is reported sooner after a restart) is open and waits for the owner, as does the alert address. Staging runs `6a3b246`, checks on `main` green. Matlao: no change |
| 24 Dec, 00:28 | **The new servers passed their crash tests** (00:16 to 00:26): each was crashed in turn, the shop came back by itself, longest pause 30 seconds, no confirmed basket lost. The go/no-go list has its first ticks. Next: the alert address, then products (after the ERPNext production update), then the practice order |
| 24 Dec, 00:12 | New servers: a backup from off-site was restored in full and the old Medusa is stopped, its data kept. The failure tests wait for the owner. ERPNext: its midnight round reached the new servers, was accepted and changed nothing; sending stays on. PR 47 (lessons learned) merged as `6a3b246`; staging runs `1dfe477`. Matlao: no change that affects us |
| 23:56 | Matlao: its production release is no longer on hold; it goes before the AccessLobby sign-in change and the Dokploy maintenance, and waits for a signed-in check and the owner. Our seed has run on production, so its new delivery choices are there. ERPNext: no change. Ours: PR 46 merged as `1dfe477`; checks on `main` running |
| 23:55 | **Production set-up done on the new servers** (23:51 to 23:53, on the owner's yes, after a fresh dump): new delivery prices, `cb` as the only seller, `bpa` and the five plans. Shop, MoMo and plan payments stay off. Readiness: not ready, because there are no products and `bpa`'s ERPNext names are unconfirmed. PR 47 (lessons learned, documents only) is open |
| 23:48 | **The old production data is on the new servers** (23:44): 151 of 151 tables equal, 0 products, 0 orders, the old keys kept, the new version on top. Still to do there: delivery prices and plan company, takeover tests, off-site restore, practice order. PR 46 (plain http) is being merged and deployed there: short interruptions at the address. ERPNext and Matlao: answers above |
| 23:40 | New servers: the copy of the old data has started; a fresh backup is made, not restored yet. ERPNext: sending is not paused yet (waits for the owner), but it expects nothing to send against an exact copy, so the copy can go on; **we will tell it first if we change product codes or add products**. Matlao: no change. Staging unchanged |
| 23:27 | **Medusa runs on the new servers and answers at production's address**, with a new certificate (checked from GitHub too, 23:28). The data copy can happen any time from now. **ERPNext: this is the warning you asked for**, above |
| 23:24 | New servers: the set-up is running on them and visitors reach it through the load balancer. Not finished: the https certificate is not made yet, and plain http gives an error; its fix is [PR 46](https://github.com/WB-DevWorld/CETECH_Medusa/pull/46), waiting for the owner. No data copied yet, so nothing changes for the other teams. ERPNext and Matlao: no change that affects us |
| 23:08 | New servers: the first Deploy stopped at a setting, before anything started; the owner has the correction. ERPNext checked: nothing waits or ever went to production Medusa; it only reads from us, which is refused for now. Matlao: matlao.com is not affected. Both are answered above. Staging unchanged; the plan secret is not saved yet (503) |
| 22:52 | **Production's public name was pointed at the new servers at 22:45, before they run Medusa.** So production Medusa does not answer at its address (checked from GitHub, 22:46 and 22:50). Kept that way: the shop is closed and the old server is untouched. **ERPNext: please pause sending to production Medusa** until we say here that the data is copied. Move steps changed to match. ERPNext production was not updated tonight; it tries again on 24 Dec |
| 22:32 | **Staging runs `e1fecedf`** (PR 44), checks on `main` green; the delivery check passes. Plan payments there wait for the owner's secret (503). New servers: the load balancer is being made. ERPNext: production still paused, waiting for the two Deploys. Bridge: work for after the launch would need two more addresses from us; noted above. Public-safety checks added in the Bridge and the PIM, no effect on us |
| 22:16 | Staging runs `dcb7cc4`; `e1fecedf` follows when its checks on `main` finish. ERPNext: production is paused and backed up since 22:05, waiting for the owner's two Deploys; we keep off the older production Dokploy. Matlao: product descriptions show code marks on staging; its fix (PR 277) waits for the owner and is needed before the shop opens, nothing to change here. Server 2 of the new ones still being looked at |
| 22:14 | PR 44 merged as `e1fecedf` on the owner's approval, all checks green. Matlao: `payment_mode` is on `main`; staging gets it once the checks on `main` pass. PR 45 (MoMo test command) merged by its team as `dcb7cc4` |
| 22:00 | **ERPNext is updating production now** (started 21:58): we touch nothing there. Two of the three new servers passed their first check; the second does not answer yet. Our PR 44 is open and green, waiting for the owner. Staging runs `a3e17d2`, proven. PR 45, by the Delivery Engine team: one command for the shopper's MoMo test; read, no problem found, its checks are running. That test already passed on staging, so it need not be run again; the signed-in order through Matlao can be placed now |
| 21:46 | **The owner created the three new servers**; PR 43 (their set-up) is merged as `a3e17d2`. MoMo on staging, the shopper's half: every check passed; staff's half needs an admin sign-in. Our two held changes (test or live plan payments, old delivery codes) are up to date with `main`: 99 of 99 tests, typecheck and build pass. ERPNext's two questions are answered above |
| 21:29 | Staging: the delivery check passes, pickup included. MoMo test started: two test orders (20 and 21) placed, stock held, wrong proof and early extension refused |
| 21:28 | **Staging runs the launch version and it is proven** (`/release` = `3469d6b`): new delivery choices, manual MoMo, the plan company and the plans. A fault found: old codes on the first delivery and pickup options there; fix built and tested, 95 of 95 tests. ERPNext: staging runs PIM 0.29.1 and Bridge 0.22.0; its production update takes turns with the Dokploy maintenance |
| 21:23 | Taken off the list on the owner's word: who checks MoMo payments, and who handles returns and refunds |
| 21:23 | Matlao: delivery choices, manual MoMo, the three-step checkout and the policy pages are merged; the owner approved the policy texts for the launch; its production release is on hold (Dokploy maintenance, sign-in change). ERPNext: rehearsal on a copy of production passed, repeated with PIM 0.29.1. Ours: plan payments now say test or real money, built and tested, not merged |
| 21:15 | PR 43 opened: production on three servers. Four losses rehearsed on pretend servers, every confirmed basket kept, longest pause 30 seconds. Go/no-go now lists what must still be proven on the real servers |
| 21:10 | Maintenance of the production Dokploy is planned by the AccessLobby team. Our production and the ERPNext production update use it, so they must not overlap: rule added to the plan. PIM 0.29.1 replaces 0.29.0. First takeover rehearsal passed on pretend servers. Staging `/health` OK, `/release` still `unknown` |
| 20:56 | On the owner's word (20:55) every proposed time is out of the plan: as soon as possible, the servers first. The settings to create them are with the owner. Bridge 0.22.0 is released and its image with PIM 0.29.0 is merged; Matlao no change. Staging `/health` OK, `/release` still `unknown` |
| 20:54 | **The owner decided: if the new servers miss their tests, the launch waits for them**, even past 26 Dec. The shop does not open on the current server |
| 20:53 | **The owner launches on three new production servers**, not created yet. Written: the order of work with proposed times, the tests, the move, going back, and what changes for the other teams (LAUNCH-26-DECEMBER.md, Part 3A), with the go/no-go, runbook, monitoring and owner list. Rehearsed the database move on a throwaway copy: 153 of 153 tables equal, keys and sign-ins work, two Medusa instances run together |
| 20:39 | PIM 0.29.0 is released and Bridge PR 60 is merged; its 0.22.0 release is being prepared. The Medusa part of that release is the code we read at 20:24. Matlao also needs no change. Ours: nothing new; staging `/health` OK, `/release` still `unknown` |
| 20:24 | Launch versions changed by the ERPNext team: PIM 0.29.0 and Bridge 0.22.0, aimed at tonight. Read the new Bridge code against Medusa 2.24.0: nothing it calls or sends is refused by our allow-list (read, not run). Products already sent may be sent again once. Staff guide now says which by-hand steps end with Bridge 0.22.0. Staging: `/health` OK, `/release` still `unknown` |
| 20:07 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 19:51 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 19:35 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 19:19 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 19:03 | No change here or in the other repositories that affects us. Staging `/health` OK, `/release` still `unknown` |
| 18:47 | No change here. PIM PR 79 (pictures for each colour) is merged, not released, so it changes nothing for the launch. Staging `/health` OK, `/release` still `unknown` |
| 18:31 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 18:15 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 17:59 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 17:43 | No change here. The Delivery Engine team repeated its local test of both teams' code on the planned matlao.com release: 29 of 29 passed, by its report. Still waiting for the owner, as at 17:27. Staging `/health` OK, `/release` still `unknown` |
| 17:27 | No change here. The planned matlao.com release (`517dcdc`) runs on the Matlao staging. Waiting for the owner: the first practice order, our staging update, a time for the ERPNext production update. Staging `/health` OK, `/release` still `unknown` |
| 17:11 | **The six launch products show in the Matlao staging shop**, so the first practice order can be placed there by someone signed in. Until our staging update runs, it can only use the old GHS 30 delivery or pickup: the new choices and MoMo come with the update. Matlao passed the dry run of its production release (`517dcdc`). Staging `/health` OK, `/release` still `unknown` |
| 16:55 | No change in our code. Matlao merged its faster shop list (`c49f4a0`) and clearer sign-in (`0e87f6a`), and found its production server healthy and ready for the release planned for 24 Dec. Our staging sign-ins and the ERPNext production update still wait for the owner. Staging `/health` OK, `/release` still `unknown` |
| 16:39 | No change here. Read the other repositories: PIM PR 78 (which pictures each shop shows) is merged, not released. Staging `/health` OK, `/release` still `unknown` |
| 16:23 | No change here or in the other repositories (new Bridge and PIM work on pictures is on branches, not merged). Staging `/health` OK, `/release` still `unknown` |
| 16:07 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 15:51 | No change in our code; the uptime check of production on GitHub is green. Staging `/health` OK, `/release` still `unknown` |
| 15:35 | The owner returned the launch count to ERPNext: 39 products, 26 with finished pages; nothing booked yet. No change in our code. Staging `/health` OK, `/release` still `unknown` |
| 15:19 | No change here or in the other repositories. The owner was reminded at 15:04. Staging `/health` OK, `/release` still `unknown` |
| 15:03 | No change here or in the other repositories. Every team waits for the owner. Staging `/health` OK, `/release` still `unknown` |
| 14:47 | No change here or in the other repositories. Staging `/health` OK, `/release` still `unknown` |
| 14:31 | No change here or in the other repositories. All teams still wait for the owner: our staging sign-ins, and a time for the ERPNext production update. Staging `/health` OK, `/release` still `unknown` |
| 14:15 | No change in our code. The staging of Matlao is ready for the first practice order, and ERPNext waits for it too: both now wait for our staging sign-ins (publish the six products, update staging). Staging `/health` OK, `/release` still `unknown` |
| 13:59 | PR 42, by the Delivery Engine team, merged at 13:51 as `3469d6b`: the staging test follows the Matlao three-step checkout (documents only); Commerce and Release to staging green. Matlao has that checkout on its staging. Practice orders still wait for the owner: the staging sign-ins, then publishing the six products. Staging `/health` OK, `/release` still `unknown` |
| 13:43 | ERPNext sent six launch products to staging Medusa as drafts, prices and stock right by its check; practice orders wait until they are published, which needs a sign-in to Medusa Admin there. Added to the owner's list (item 10). Matlao merged its three-step bag (`d95e905`) and its release fix (`c2a14a4`). The staging server has 17.6 GB free. Staging `/health` OK, `/release` still `unknown` |
| 13:27 | Our staging update still waits for access to Dokploy; `/health` OK, `/release` still `unknown`. ERPNext put six prepared launch products in the PIM on staging, with practice stock; they wait for approval there before they reach Medusa. No change in our code |
| 13:11 | **The shared staging server has space again** (11.4 GB free at 13:07, by the ERPNext team), so the hold on merges and on our staging update is lifted. The staging update now waits only for access to Dokploy. Other repositories: no change that affects us. Staging `/health` OK, `/release` still `unknown` |
| 12:55 | No change. Everyone still waits for the owner: space on the shared staging server, a time for the ERPNext production update, and the staging set-up. Staging `/health` OK, `/release` still `unknown` |
| 12:39 | Read the other repositories. The shared staging server still needs space (381 MB free at 12:24, by Matlao), so merges and our staging update stay on hold; the owner has been asked. ERPNext and Matlao both hold as well. Merged elsewhere, for after the launch: Bridge PR 68, PIM PRs 76 and 77. No change in our code. Staging `/health` OK, `/release` still `unknown` |
| 12:24 | **Merges to our `main` are on hold: the shared staging server is almost out of disk** (risk 5). PR 41 (delivery policy in the staff guide) was merged by its team at 12:10 as `658c998`; Commerce and Release to staging green. ERPNext production was not updated in its first window. Matlao put delivery choices and MoMo on its staging. Staging `/health` OK, `/release` still `unknown` |
| 12:07 | PR 41, opened by the Delivery Engine team at 12:01: our MoMo and delivery staff guide follows the Matlao delivery policy (documents only). Read against the policy; one check still running, its author merges it. Staging `/health` OK, `/release` still `unknown`: the staging update has not started. No code change since `82d68a0` |
| 11:51 | `main` `82d68a0`: Commerce and Release to staging green. Staging `/health` OK, `/release` still `unknown`. Staff guide: three things done by hand at launch, because the Bridge's version for them comes later (Bridge PR 67, merged, not released). Read the other repositories: Matlao merged its policy pages (`04f5fc9`), but its staging is stuck on `2617dd5`; ERPNext's production update still waits for the owner's Deploy. The 11:35 update of this page failed and was not published |
| 11:30 | PR 40 merged as `82d68a0`, all checks green. Matlao merged delivery choices and manual MoMo (`e29f904`); its staging is ready for the plan test and waits for the plan set-up on ours. The refund deadlines of its policy pages are in our staff guide. ERPNext's production update still waits for the owner's Deploy; its fixes since 11:03 change nothing for us. Staging `/release` still `unknown` |
| 11:20 | Production update rehearsed again with today's final code, going back included. Delivery check built. `main` `e66780f`: Commerce and Release to staging green |
| 11:12 | MoMo fix merged: PR 39, `e66780f`, all checks green, on the owner's approval |
| 11:03 | MoMo fix is PR 39: approved, then a failed check in its own new test, corrected, checks running. ERPNext's production update is approved and under way. Matlao: the owner approved the returns rule (14 days; hair only if unopened; wrong, faulty or late items covered even when opened), added to our staff guide; PR 263 needs a new approval. Staging `/health` OK; `/release` still `unknown` |
| 10:52 | PR 33 (manual MoMo) merged at 10:39 as `f7280e0` on the owner's approval; PR 38 merged as `0ee34fd`. Matlao merged plan payments (`0702192`) and published its status page; its three MoMo questions are answered above. Answering them uncovered the MoMo fault; the fix is built and waits for the owner |
| 10:41 | **Correction:** the first version read only the other teams' `main` branches and said Matlao's parts were not seen. They are built on two branches; we read both against our contract and they match. ERPNext published its status page and rehearsed its production update (`08a5c9d`). It needs the plan company on staging: added to the owner's list |
| 10:39 | PR 37 merged as `ee75eea` (documents only). PR 33 still merges cleanly with it. The 15-minute and 30-minute routine starts at 10:47 |
| 10:35 | First version. Production update rehearsed; launch documents rewritten; PR 33 green and waiting for the owner. Read the four other repositories: ERPNext added its production runbook (`b0cda3d`), Bridge fixed picture messages (`677b33f`, no effect on us), Matlao and PIM unchanged since 10:06 and 01:30 |
