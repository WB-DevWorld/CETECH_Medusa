# What has been checked, and what hasn't

The working page of the living record ([CM-075](docs/handover/DECISION-REGISTER.md)). It says how far to trust the rest. **Every comparison run updates it.**

**Building is paused** since 31 Dec 2026, 15:53 (the owner): no significant building, merges, releases or changes to architecture and production settings until the owner has read the audit and lifted it. Watching, backups and health checks go on. Nobody re-runs the failed check on `main`, because a green one releases to staging by itself.

| | |
|---|---|
| Last full audit | 31 Dec 2026 |
| Last comparison | 2 Jan 2027, 05:30 |
| Next | Each morning, by a scheduled task ([how](DOCUMENTATION_MAINTENANCE.md#the-daily-comparison)) |

## Phases of the audit of 31 December

| Phase | Done means | Result |
|---|---|---|
| 1 Inventory | Every repository and place is named, with what was not reached | Done: [PROJECT_INVENTORY.md](docs/ecosystem/PROJECT_INVENTORY.md) |
| 2 Business | Each company and shop has owner, market, seller, money, difference | Done, four things unknown: [BUSINESS_ECOSYSTEM.md](docs/ecosystem/BUSINESS_ECOSYSTEM.md) |
| 3 Decisions, history | Each has a date, a source, a status | Done: [DECISIONS_AND_HISTORY.md](docs/ecosystem/DECISIONS_AND_HISTORY.md) |
| 4 Systems | One writer for each fact | Done: [SYSTEMS_AND_DATA.md](docs/ecosystem/SYSTEMS_AND_DATA.md) |
| 5 Workflow A to I | Each stage has a person, a system, an exception, a state | Done: [BUSINESS_WORKFLOW.md](docs/ecosystem/BUSINESS_WORKFLOW.md) |
| 6 Code against intention | Each requirement has a status and evidence | Done for Medusa's code; for other teams by reading: [REQUIREMENTS_AND_GAPS.md](docs/ecosystem/REQUIREMENTS_AND_GAPS.md) |
| 7 Integrations | Each connection has sender, receiver, failure, state | Done by reading; none was exercised |
| 8, 9 Knowledge base, continuity | Way in, order of sources, upkeep | Written. **Reaches other sessions through GitHub only when it is on `main`** |
| 10 Gaps | Priority, evidence, recommendation | 24 gaps |
| 11, 12 Status, report | This page; a report for the owner | Done |

## What was read

The daily comparison looks at these commits. A newer one means: read what changed.

| Repository | Commit read | Date | How deep |
|---|---|---|---|
| CETECH_Medusa | `78196ec` | 31 Dec | Code structure, configuration, guards, all documents of the index at least in part; tests and types run |
| CETECH-ERPNext | `ea6e7b7` | 2 Jan | Architecture, connections, decisions 1 to 15 and 25 to 28, state pages, risks, known issues, companies; 1 Jan: its new `docs/business/` and ADR-0045 |
| cetech_pim | `511e42d` | 31 Dec | Decisions, list of services, changelog; code by search |
| cetech_commerce_bridge | `84c10ad` | 2 Jan | Data flows, shop contract, timed jobs, changelog; Medusa part by search |
| ContentDomains | `5e7031f` | 2 Jan | Index, commerce pages, returns, plan payments; code by search |
| Complicated-Storefront | `21e40d3` | 2 Jan | Architecture, stores and sellers, readiness; code by search |
| cetech-woocommerce-delivery-engine | `d928687` | 24 Dec | Register of decisions, state page. **Code not read** |
| AccessLobby | `2f75df7` | 2 Jan | Index and overview. **Code not read** |
| DataPlane | `2fc40fc` | 2 Jan | README and folders |
| DonLoft | `6493d22` | 31 Dec | README |
| Tool-Tracker | `74aad69` | 1 Jan | README |
| POII | `0c41042` | 26 Dec | README |
| Monitoring-Stack | `c85762b` | 2 Jan | README, rules for updates |
| cetech-open-places | `4feaa7b` | 2 Jan | README |
| cetech-pwa-pos | `c49045d` | 20 Sep | README |
| cetech-erp | `c3c847e` | 19 Oct | README |

Also read: the owner's requirement documents of 19 and 26 December in full, other briefs in part, the project's memory, and earlier audits of 19, 22 and 25 December.

## Not reached, or not checked

| What | Why | What it could change |
|---|---|---|
| ERPNext, PIM and Bridge on real servers: settings, switches, data | No access from here. States come from that team's pages | Which switches are on in production |
| Medusa's production from inside | Nothing was run there in this audit; its version is from the release record | Little: it was looked at on 30 Dec |
| WooCommerce's admin, WordPress, both shops' settings | Another team's; only public pages answered | Payment and delivery set-up |
| Paystack, Mobile Money, Flutterwave accounts | The owner's | Whose account, limits, receipts |
| Private repositories: `Product-Data-Analaysis`, `deliveryPeople`, `cetech-platform` (archived); also `local-wp-site`, `delivery-engine-training` | Not opened here, or not found under that name | Old decisions of October and November |
| Whole long chats: Paystack and escrow (6.7 MB), Delivery Engine, AccessLobby | Searched or skimmed only; the results they led to are in the register | Reasons behind some decisions |
| Bodies of the proposals ADR-0016 to 0044, most PIM decisions in full length | Read as summaries | Detail |
| Any payment, order, refund or message | Nothing was tried, so that no data changed | Everything marked "not verified" |
| Law and tax | No adviser's paper exists here | GAP-04 |

## Facts seen today

- Staging Medusa answers and runs `d40421a`. Production runs the same (record of 30 Dec). `main` is one commit ahead: `78196ec`.
- `main`'s check `commerce` is red; `image` is green. The cause is the timing of the stop test, by the storage work's own reading.
- 332 tests, 327 passed, 5 skipped, types clean, on `78196ec` with fresh packages. The same tests failed four times with packages from an earlier version: install before you judge.
- Public pages answer: matlao.com, its shop page, cetechbpa.com and its `/gh`, flairoc.com. `cetechbpa.com/intl` answers "not found", as expected before its opening.
- Open pull requests: 106, 113, 114, 116, 117, 118, and four from Dependabot.

## Questions nobody could answer from the records

1. Is Robo Jewelry now one of the seven companies, or was it dropped? No page of the ERPNext team names it either (1 Jan). (GAP-05)
2. Legal form, tax number and VAT registration of each company? (GAP-04)
3. In whose name is the Paystack account, and may it collect for several sellers? (GAP-10)
4. Does the Complicated Storefront project replace CM-009? (GAP-13)
5. Where do outside sellers live? (GAP-09)
6. Is Stripe still wanted? (GAP-11)
7. *Answered:* does an approval in the PIM already reach production Medusa? Yes, after a second step, as a draft ([answer of 30 Dec](https://github.com/WB-DevWorld/CETECH_Medusa/issues/95#issuecomment-8238554457), GAP-16)
8. Which switches are on in production ERPNext? *Answered for our shops:* products and stock figures on; prices, reading orders, publishing at once off (same answer). The other switches: open (GAP-07)

## Next exact steps

1. The owner reads the report and says whether the pause ends, and what comes first.
2. Bring this branch to `main` with the next allowed release, joined with [PR 114](https://github.com/WB-DevWorld/CETECH_Medusa/pull/114). Then CLAUDE.md works for everybody.
3. Refresh the copy on the owner's computer.
4. Go on with the parts marked "not read" above, one repository in each weekly look.

## Log of comparisons

| Date | What changed, what was corrected |
|---|---|
| 31 Dec 2026 | First full audit. Corrected here: register rows, state of the servers, returns, price rule, screenshots, risks. Written: `CLAUDE.md`, this page and `docs/ecosystem/` |
| 31 Dec 2026, later | Questions 7 and 8 were already answered on issue 95 on 30 Dec and had been missed; GAP-16 rewritten and lowered. **Read the open issues too, not only documents** |
| 1 Jan 2027 | Seven repositories moved. **New decisions:** prices only from ERPNext (EC-24), one optional place ID (EC-25, CM-076), the new shop asks for the place first (EC-26). **New gaps:** the seller's code isn't shown (GAP-21), discounts (GAP-22), a place ID that stays behind (GAP-23). **Changed:** ERPNext's production runs PIM 0.44.0 and Bridge 0.39.0 since 31 Dec, 20:01, returns included. The ERPNext, Matlao, DonLoft and Tool Tracker teams now keep such a record too: the ERPNext team's [wanted and real](https://github.com/WB-DevWorld/CETECH-ERPNext/blob/main/docs/business/WANTED_AND_REAL.md) is the better source for its systems, so compare with it instead of copying. Medusa unchanged. Not read: code changes line by line, and the two issues at AccessLobby |
| 2 Jan 2027 | Eight repositories moved; Medusa didn't. **New decisions:** four countries with the shop off (EC-27), updates in four levels (EC-28), finished staging work goes to production (EC-29), a second shop for FLAIROC (EC-30, reported, not confirmed here). **New gap:** that shop meets the pause (GAP-24). **Filled in:** speed with up to ten buyers (RQ-29), tax research (GAP-04), planned opening stock (GAP-06). **Unknown:** whether the separate companies were set up on 1 January (GAP-05). ERPNext's next version is not on its staging, so its update of 2 January waits. Not read: code changes, the issues at AccessLobby and CETECH-ERPNext |
