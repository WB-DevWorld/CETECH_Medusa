# Risks and mitigations

Reviewed 24 Dec 2026, before the shop opened. Likelihood and impact are our judgement (**INFERRED**); each row's evidence is linked. Findings about shoppers' experience are kept in the [experience audit](../quality/EXPERIENCE-AUDIT.md), and debt in [known issues](../knowledge/KNOWN_ISSUES_AND_TECHNICAL_DEBT.md). This page says what could go wrong and who should act.

| Id | Risk | Likelihood | Impact | What protects us today | What is still needed | Who |
|---|---|---|---|---|---|---|
| R-01 | A shopper pays and has no order | Low | High | Exact-amount check; a job compares Paystack with orders every 15 minutes (MX-001) | A real payment on production has not tested it yet. Alerts reach the owner since 24 Dec | This team |
| R-02 | Nobody hears that production is in trouble | Low | High | Watchers run on all three servers; alerts reach the owner since 24 Dec ([MONITORING.md](../handover/MONITORING.md)) | A check from outside the provider (layer 3) | Owner |
| R-03 | A change with failing checks is merged | Low | High | GitHub refuses it: `main` is protected since 24 Dec ([rules](../../.github/ruleset-main.json)) | Nobody loosens the rules in a hurry | Owner |
| R-04 | A secret is committed to this public repository | Low | High | Rules, reviews, the documentation check, and GitHub's secret scanning and push protection (on since 24 Dec) | Someone reads the alerts and replaces a key at once | Owner, this team |
| R-05 | A return or refund goes wrong between systems | Medium | High | Staff guide; refunds in Medusa Admin | A returns flow agreed by all teams (MX-005). No real refund has been tried | All teams |
| R-06 | The first live payment shows something tests did not | Medium | High | A practice order and go/no-go list come first | One small live payment, then its refund | Owner, this team |
| R-07 | A person deletes data; every server copies the deletion | Low | High | Dumps every 6 hours kept 30 days, and copied off the servers | Up to 6 hours of orders must be rebuilt from Paystack and ERPNext | This team |
| R-08 | The whole region is lost | Low | High | Off-site dumps | A written and timed rebuild elsewhere has never been tried | This team |
| R-09 | Orders to ERPNext wait or split | Medium | Medium | One seller for each shop (CM-024, CM-028); hourly read | Signed messages switched on (MX-012) | Owner, Bridge team |
| R-10 | A package we depend on is hijacked or has a known weakness | Medium | High | Exact versions in the lockfile, waiting days in Dependabot, pinned Actions | Dependabot alerts are on since 24 Dec; someone must read them. See [DEPENDENCIES.md](../development/DEPENDENCIES.md#known-weaknesses) | Owner, this team |
| R-11 | Mobile Money screenshots pile up: personal data with no end date | Low | Medium | **Closed 28 Dec:** a daily job deletes them 90 days after the order is closed (CM-039) | Nothing | This team |
| R-12 | One person holds every key and approval | Medium | High | Steps are written down | A second trusted person with documented access | Owner |
| R-13 | Other teams' work decides the opening date | High | Medium | Live status pages, contracts | One real product through the whole chain first ([LL-060](../knowledge/LESSONS_LEARNED.md#ll-060)) | All teams |
| R-14 | Documents drift from the code again | Medium | Medium | [Automatic check](../../scripts/check-docs.mjs) and the review every 3 days | Keep to [DOCUMENTATION_MAINTENANCE.md](../../DOCUMENTATION_MAINTENANCE.md) | Everyone |
| R-15 | The community Paystack plugin is abandoned | Low | Medium | Wrapped by our own module; version fixed | Review at each update; replace behind the same module if needed | This team |
| R-16 | Another team's work stops our staging: the server is shared, its disk is small, and one command stopped 71 containers on 24 Dec | High | Medium | Builds only with enough free disk; a written way to start again ([LL-066](../knowledge/LESSONS_LEARNED.md#ll-066)) | Builds in GitHub instead of on the server; a monitor that does not run on the same server | All teams |
| R-17 | CETECH's own shop is not ready for Monday 28 December | | | **Closed 28 Dec:** the shop opens in January 2028 | Nothing | |
| R-18 | A staff password becomes known to somebody else | Medium | High | Few Admin users; sign-ins only for invited people, with long passwords | The second sign-in step: built (CM-067), waits for the owner's key | Owner, staff |
| R-19 | An emergency Deploy on production installs what is on `main`, tested on staging or not | Medium | High | A written rule: Rebuild only; one branch at the approved commit | Production follows a release branch or tag ([GAP-03](../ecosystem/REQUIREMENTS_AND_GAPS.md#gaps)) | Owner, this team |
| R-20 | Knowledge is lost or contradicts itself again, across eight teams and many sessions | Medium | High | The living record and its daily comparison (CM-075) | It must be on `main` to reach every session; the owner's word where two decisions differ | This team, owner |

**Closing a risk:** write what closed it and the date in the row, then remove the row at the next review. New risks take the next number.
