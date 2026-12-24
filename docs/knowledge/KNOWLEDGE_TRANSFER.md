# Knowledge transfer: for another team or project

One page to take away. It points to the full text and does not repeat it. Written 24 Dec 2026, before the shop opened, so nothing here is proven by real customers yet.

## Learn: read these seven first

| Lesson | In one line |
|---|---|
| [LL-060](LESSONS_LEARNED.md#ll-060) | Begin with what you wait for from others |
| [LL-015](LESSONS_LEARNED.md#ll-015) | "Placed" is not "paid" |
| [LL-021](LESSONS_LEARNED.md#ll-021) | Plan for a payment that succeeds and an order that fails |
| [LL-002](LESSONS_LEARNED.md#ll-002) | Make the unsafe setting refuse to start |
| [LL-034](LESSONS_LEARNED.md#ll-034) | A check that skipped something must never look green |
| [LL-035](LESSONS_LEARNED.md#ll-035) | Break it on purpose before you rely on it |
| [LL-063](LESSONS_LEARNED.md#ll-063) | Documents drift in days; let the build notice |

## Reuse: what works anywhere

The files are listed in [Patterns worth copying](RECOMMENDATIONS.md#patterns-worth-copying-to-other-projects). How much must change:

| Take | Works with | Change |
|---|---|---|
| Documentation check ([check-docs.mjs](../../scripts/check-docs.mjs)) and the [upkeep rules](../../DOCUMENTATION_MAINTENANCE.md) | Any repository with Markdown and Node | The folder names and the "must be documented" list |
| Approval of one exact commit for risky files ([owner-gate.mjs](../../scripts/owner-gate.mjs)) | Any GitHub repository | The path list |
| [Quality gate](../quality/QUALITY-GATE.md) with Verified, Failed, Unverified, N/A | Any project | The ten questions |
| Start-up checks, readiness script | Any server | The rules |
| Signed messages ([bridge-webhook.ts](../../src/lib/bridge-webhook.ts)) | Any two systems | Names only |
| Pretend payment provider ([fake-paystack.cjs](../../scripts/fake-paystack.cjs)) | Any Paystack project | Little |
| Three-server set-up and its [rehearsal](../../ops/cluster/rehearse.sh) | Any container with PostgreSQL and Redis | The application's service |

The repository has **no licence** yet, so teams outside this owner's projects need the owner's permission to copy code.

## Only true here

Do not copy these as if they were general rules: one company sells everything (CM-024); prices include Ghana's three taxes; Mobile Money by hand with a 15-minute hold; plans of Matlao; every key typed by one owner; a 14-day return rule.

## Avoid

| Avoid | Because | Lesson |
|---|---|---|
| One shop's name inside shared code | The second shop came within ten days | [LL-018](LESSONS_LEARNED.md#ll-018) |
| Refusing a product after payment | The customer has paid and has no order | [LL-021](LESSONS_LEARNED.md#ll-021) |
| A setting in the code but not in the compose files | Nothing complains | [LL-031](LESSONS_LEARNED.md#ll-031), [LL-061](LESSONS_LEARNED.md#ll-061) |
| Listing dangerous targets instead of safe ones | The new one is not on the list | [LL-062](LESSONS_LEARNED.md#ll-062) |
| Repeating a fact in several documents | They disagree within a week | [LL-063](LESSONS_LEARNED.md#ll-063) |
| Trusting a rule to keep secrets out of a public repository | A tick in a box is not a check | [LL-064](LESSONS_LEARNED.md#ll-064) |
| Several sessions with the same decision number | Numbers clash | [LL-043](LESSONS_LEARNED.md#ll-043) |

## Standards to adopt from the first day

1. One owner for each fact, in the data and in the documents.
2. Status words used exactly: planned, built, merged, deployed, tested, accepted, production-ready.
3. New behaviour switched off until someone turns it on.
4. Protected main branch, secret scanning and dependency alerts **before** the first code. We did not: the alerts and scanning came six days later, and `main` is still open.
5. A written contract with each partner system, changed in the same pull request as the code.
6. Production only by a person's explicit yes, one action at a time.

## Working procedures you can lift

| Procedure | Where |
|---|---|
| From idea to merge | [CONTRIBUTING.md](../../CONTRIBUTING.md) |
| From merge to staging to production | [CONTINUOUS-DELIVERY.md](../handover/CONTINUOUS-DELIVERY.md) |
| Launching; go or no-go; undoing | [Runbook](../handover/PRODUCTION-LAUNCH-RUNBOOK.md), [go/no-go](../handover/GO-NO-GO-AND-ROLLBACK.md) |
| Incident, backup, restore | [OPERATIONS_GUIDE.md](../operations/OPERATIONS_GUIDE.md) |
| Losing a server on purpose | [PRODUCTION-CLUSTER.md](../handover/PRODUCTION-CLUSTER.md) |
| Several AI agents in one repository | [AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md), LL-040 to LL-044 |

## Before you take this project over

| You need | Why |
|---|---|
| TypeScript, and Medusa's modules, workflows and subscribers | All our code is one of these |
| PostgreSQL and Docker Compose; for production also Patroni, Redis Sentinel and HAProxy at reading level | To run and mend it |
| Access, given by the owner: GitHub, both Dokploys, OVHcloud, Paystack, Medusa Admin, the alert channel | Nothing in this repository gives access |
| The contacts of the Bridge, Matlao and Complicated Storefront teams | Most problems cross a border |
| The private facts that are not here: server addresses, domains, who holds which key | The repository is public. Ask the owner |

**First day:** follow the [development guide](../development/DEVELOPMENT_GUIDE.md) until a test order is placed on your own computer. **First week:** one small change all the way to staging, and a restore of a backup into a throwaway database.
