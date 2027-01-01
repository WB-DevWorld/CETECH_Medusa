# Project knowledge index

**Start here.** Every document of CETECH Medusa, by what you want to know. If a fact matters, one document owns it and this page leads to it. How this stays true: [DOCUMENTATION_MAINTENANCE.md](DOCUMENTATION_MAINTENANCE.md). The automatic check fails when a document is missing here.

CETECH Medusa is the online selling core behind the owner's shops: catalogue for sale, baskets, payments and orders ([overview](docs/project/PROJECT_OVERVIEW.md)).

**State on 31 Dec 2026:** building is paused until the owner has read the audit ([what was checked, and what wasn't](PROJECT_AUDIT_STATUS.md)).

## The whole ecosystem

The business around this repository: what the owner wants, who sells what where, and how all systems work together. Read these before any larger piece of work.

| Question | Document |
|---|---|
| What is the business? Which companies and shops exist, and how do they differ? | [BUSINESS_ECOSYSTEM.md](docs/ecosystem/BUSINESS_ECOSYSTEM.md) |
| Which systems exist, what does each own, how are they connected? | [SYSTEMS_AND_DATA.md](docs/ecosystem/SYSTEMS_AND_DATA.md) |
| How does a product and an order go the whole way, and who does what? | [BUSINESS_WORKFLOW.md](docs/ecosystem/BUSINESS_WORKFLOW.md) |
| What was decided for all teams, why, and what still holds? | [DECISIONS_AND_HISTORY.md](docs/ecosystem/DECISIONS_AND_HISTORY.md) |
| What was asked for, what exists, what is missing? | [REQUIREMENTS_AND_GAPS.md](docs/ecosystem/REQUIREMENTS_AND_GAPS.md) |
| Which repositories and places are there? | [PROJECT_INVENTORY.md](docs/ecosystem/PROJECT_INVENTORY.md) |
| What was checked, when, and what never? | [PROJECT_AUDIT_STATUS.md](PROJECT_AUDIT_STATUS.md) |

**Which source wins** when two disagree, and how to begin a session: [CLAUDE.md](CLAUDE.md).

## Read this first, by who you are

| You are | Read, in order |
|---|---|
| New developer | [Overview](docs/project/PROJECT_OVERVIEW.md), [contributing](CONTRIBUTING.md), [development guide](docs/development/DEVELOPMENT_GUIDE.md), [architecture](docs/handover/ARCHITECTURE.md), [data flows](docs/architecture/DATA_FLOWS.md) |
| AI agent | [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md), [next actions](docs/handover/NEXT-ACTIONS.md), [agent guide](docs/knowledge/AI_AGENT_GUIDE.md), then your task's document |
| Taking over running the shop | [Operations guide](docs/operations/OPERATIONS_GUIDE.md), [production cluster](docs/handover/PRODUCTION-CLUSTER.md), [monitoring](docs/handover/MONITORING.md), [rollback](docs/handover/GO-NO-GO-AND-ROLLBACK.md) |
| Staff | [Orders and refunds](docs/handover/STAFF-GUIDE-ORDERS.md), [Mobile Money and delivery](docs/handover/STAFF-GUIDE-MOMO-AND-DELIVERY.md) |
| Building a shop on this Medusa | [Storefront guide](docs/handover/STOREFRONT-GUIDE.md), [API reference](docs/architecture/API_REFERENCE.md) |
| Architect or auditor | [Architecture](docs/handover/ARCHITECTURE.md), [decisions](docs/handover/DECISION-REGISTER.md), [security](SECURITY.md), [risks](docs/project/RISKS_AND_MITIGATIONS.md) |
| Another project that wants to learn | [Knowledge transfer](docs/knowledge/KNOWLEDGE_TRANSFER.md), [lessons](docs/knowledge/LESSONS_LEARNED.md), [what we would do differently](docs/knowledge/WHAT_WE_WOULD_DO_DIFFERENTLY.md) |

## What is true right now

| Question | Document |
|---|---|
| What is live, off, and next? | [NEXT-ACTIONS.md](docs/handover/NEXT-ACTIONS.md) |
| How is the launch going? | [Live launch status](https://github.com/WB-DevWorld/CETECH_Medusa/blob/claude/project-thread-vemhgr/docs/handover/LAUNCH-STATUS.md), every 15 minutes until the launch. [LAUNCH-STATUS.md](docs/handover/LAUNCH-STATUS.md) on `main` is an older copy |
| What is blocked, and on whom? | [OPEN-ISSUES-AND-BLOCKERS.md](docs/handover/OPEN-ISSUES-AND-BLOCKERS.md), [LAUNCH-OWNER-TODO.md](docs/handover/LAUNCH-OWNER-TODO.md) |
| What is known but not done? | [BACKLOG.md](docs/project/BACKLOG.md), [PROJECT-ROADMAP.md](docs/handover/PROJECT-ROADMAP.md) |
| What was checked in the code, and when? | [CURRENT-STATE-AUDIT.md](docs/handover/CURRENT-STATE-AUDIT.md) |
| What changed? | [CHANGELOG.md](CHANGELOG.md) |

## The project

| Subject | Document |
|---|---|
| Purpose, users, scope, capabilities | [PROJECT_OVERVIEW.md](docs/project/PROJECT_OVERVIEW.md) |
| Words | [GLOSSARY.md](docs/project/GLOSSARY.md) |
| Other repositories, tools, standards | [REFERENCES.md](docs/project/REFERENCES.md) |
| Risks | [RISKS_AND_MITIGATIONS.md](docs/project/RISKS_AND_MITIGATIONS.md) |
| The story by task; by session; the first handover | [PROJECT_HISTORY.md](docs/knowledge/PROJECT_HISTORY.md), [HISTORY.md](docs/handover/HISTORY.md), [MASTER-PROJECT-HANDOVER.md](docs/handover/MASTER-PROJECT-HANDOVER.md) |

## Architecture

| Subject | Document |
|---|---|
| The parts, who owns what, how it is built | [ARCHITECTURE.md](docs/handover/ARCHITECTURE.md) |
| How facts move, and who confirms them | [DATA_FLOWS.md](docs/architecture/DATA_FLOWS.md) |
| Tables and metadata | [DATABASE_DESIGN.md](docs/architecture/DATABASE_DESIGN.md) |
| Every address we add | [API_REFERENCE.md](docs/architecture/API_REFERENCE.md) |
| Technology and why; dependencies | [DEPENDENCIES.md](docs/development/DEPENDENCIES.md) |
| **Decisions**, all of them | [DECISION-REGISTER.md](docs/handover/DECISION-REGISTER.md); how the main ones turned out: [TECHNICAL_DECISIONS.md](docs/knowledge/TECHNICAL_DECISIONS.md) |

## Features and contracts

| Subject | Document | Decisions |
|---|---|---|
| Companies, channels, sellers | [MULTI-COMPANY-AND-SALES-CHANNELS.md](docs/handover/MULTI-COMPANY-AND-SALES-CHANNELS.md) | CM-024 to CM-029 |
| Any shop | [STOREFRONT-GUIDE.md](docs/handover/STOREFRONT-GUIDE.md) | |
| Matlao's shop | [MATLAO-STOREFRONT-CONTRACT.md](docs/handover/MATLAO-STOREFRONT-CONTRACT.md) | CM-003 |
| The Commerce Bridge | [MEDUSA-FOR-THE-BRIDGE.md](docs/handover/MEDUSA-FOR-THE-BRIDGE.md), [ERPNEXT-PIM-COMMERCE-BRIDGE-INTEGRATION.md](docs/handover/ERPNEXT-PIM-COMMERCE-BRIDGE-INTEGRATION.md) | CM-015 to CM-018 |
| Paystack | [PAYMENTS-AND-PAYSTACK.md](docs/handover/PAYMENTS-AND-PAYSTACK.md) | CM-024, CM-035 |
| Manual Mobile Money | [MANUAL-MOMO.md](docs/handover/MANUAL-MOMO.md) | CM-033 |
| Matlao's plans | [MATLAO-PLAN-PAYMENTS.md](docs/handover/MATLAO-PLAN-PAYMENTS.md) | CM-032 |
| Ghana's taxes | [GHANA-TAX.md](docs/handover/GHANA-TAX.md) | CM-022, CM-023 |
| Delivery choices and prices | [STAFF-GUIDE-MOMO-AND-DELIVERY.md](docs/handover/STAFF-GUIDE-MOMO-AND-DELIVERY.md#4-delivery-choices-and-the-cut-offs-you-apply) | CM-031, CM-040, CM-076 (place ID, not built) |
| Customer sign-in | [SHOP-SIGN-IN.md](docs/handover/SHOP-SIGN-IN.md) | CM-036 |
| Staff sign-in, the second step, joining and leaving | [STAFF-SECOND-STEP.md](docs/handover/STAFF-SECOND-STEP.md) | CM-067 |
| Several sellers and dollars (planned) | [SELLERS-AND-CURRENCIES.md](docs/handover/SELLERS-AND-CURRENCIES.md) | CM-037 |

## Building and changing it

| Subject | Document |
|---|---|
| How to contribute; rules for agents | [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) |
| Set-up, code layout, standards, tests, scripts | [DEVELOPMENT_GUIDE.md](docs/development/DEVELOPMENT_GUIDE.md) |
| Every setting | [CONFIGURATION.md](docs/development/CONFIGURATION.md) |
| Something does not work | [TROUBLESHOOTING.md](docs/development/TROUBLESHOOTING.md) |
| Checks, merging, staging, approvals | [CONTINUOUS-DELIVERY.md](docs/handover/CONTINUOUS-DELIVERY.md) |
| How the Medusa core was set up, and why (first guide) | [MEDUSA.md](docs/MEDUSA.md) |

## Running it

| Subject | Document |
|---|---|
| Routine, backup and recovery, disasters, incidents | [OPERATIONS_GUIDE.md](docs/operations/OPERATIONS_GUIDE.md) |
| Disk space: what may be removed, the storage report, the safety tests | [STORAGE.md](docs/operations/STORAGE.md) |
| The three production servers | [PRODUCTION-CLUSTER.md](docs/handover/PRODUCTION-CLUSTER.md) |
| Staging, and one-server deployment | [DEPLOYMENT-AND-INFRASTRUCTURE.md](docs/handover/DEPLOYMENT-AND-INFRASTRUCTURE.md) |
| Watching and alerts | [MONITORING.md](docs/handover/MONITORING.md) |
| Launching | [LAUNCH-26-DECEMBER.md](docs/handover/LAUNCH-26-DECEMBER.md), [PRODUCTION-LAUNCH-RUNBOOK.md](docs/handover/PRODUCTION-LAUNCH-RUNBOOK.md) |
| Go or no-go, and undoing | [GO-NO-GO-AND-ROLLBACK.md](docs/handover/GO-NO-GO-AND-ROLLBACK.md) |
| Staff's work | [STAFF-GUIDE-ORDERS.md](docs/handover/STAFF-GUIDE-ORDERS.md), [STAFF-GUIDE-MOMO-AND-DELIVERY.md](docs/handover/STAFF-GUIDE-MOMO-AND-DELIVERY.md) |
| A test to do by hand on staging | [STAGING-TEST-DELIVERY-AND-MOMO.md](docs/handover/STAGING-TEST-DELIVERY-AND-MOMO.md) |

## Quality, security and governance

| Subject | Document |
|---|---|
| How we compare with OWASP, ISO, WCAG and others | [STANDARDS_ASSESSMENT.md](docs/governance/STANDARDS_ASSESSMENT.md) |
| Security, reporting a weakness, personal data | [SECURITY.md](SECURITY.md) |
| The quality standard and service promises | [docs/quality/README.md](docs/quality/README.md) (CM-027) |
| The gate for each pull request | [QUALITY-GATE.md](docs/quality/QUALITY-GATE.md) |
| Findings (MX-xxx) | [EXPERIENCE-AUDIT.md](docs/quality/EXPERIENCE-AUDIT.md) |
| How documents are kept true | [DOCUMENTATION_MAINTENANCE.md](DOCUMENTATION_MAINTENANCE.md) |

## What was learned

| Subject | Document |
|---|---|
| **Lessons (LL-xxx).** The one lessons file, looked at every day | [LESSONS_LEARNED.md](docs/knowledge/LESSONS_LEARNED.md) |
| What other teams learned, and what we took over | [LESSONS_FROM_OTHER_TEAMS.md](docs/knowledge/LESSONS_FROM_OTHER_TEAMS.md) |
| What another team should learn, reuse, avoid and adopt | [KNOWLEDGE_TRANSFER.md](docs/knowledge/KNOWLEDGE_TRANSFER.md) |
| How the lessons are kept, and what was reviewed | [docs/knowledge/README.md](docs/knowledge/README.md) |
| An honest judgement of the work | [PROJECT_RETROSPECTIVE.md](docs/knowledge/PROJECT_RETROSPECTIVE.md) |
| What we would do differently | [WHAT_WE_WOULD_DO_DIFFERENTLY.md](docs/knowledge/WHAT_WE_WOULD_DO_DIFFERENTLY.md) |
| Known issues and technical debt | [KNOWN_ISSUES_AND_TECHNICAL_DEBT.md](docs/knowledge/KNOWN_ISSUES_AND_TECHNICAL_DEBT.md) |
| What should happen next | [RECOMMENDATIONS.md](docs/knowledge/RECOMMENDATIONS.md) |
| Advice for agents | [AI_AGENT_GUIDE.md](docs/knowledge/AI_AGENT_GUIDE.md) |

## Finding something by its number

| Number | Where |
|---|---|
| EC-xx (decisions of all teams) | [DECISIONS_AND_HISTORY.md](docs/ecosystem/DECISIONS_AND_HISTORY.md) |
| RQ-xx, GAP-xx (requirements, gaps) | [REQUIREMENTS_AND_GAPS.md](docs/ecosystem/REQUIREMENTS_AND_GAPS.md) |
| IN-xx (connections between systems) | [SYSTEMS_AND_DATA.md](docs/ecosystem/SYSTEMS_AND_DATA.md) |
| CM-xxx, M-xxx (decisions) | [DECISION-REGISTER.md](docs/handover/DECISION-REGISTER.md) |
| LL-xxx (lessons) | [LESSONS_LEARNED.md](docs/knowledge/LESSONS_LEARNED.md) |
| MX-xxx (findings) | [EXPERIENCE-AUDIT.md](docs/quality/EXPERIENCE-AUDIT.md) |
| R-xx (risks) | [RISKS_AND_MITIGATIONS.md](docs/project/RISKS_AND_MITIGATIONS.md) |
| PR and issue numbers | [GitHub](https://github.com/WB-DevWorld/CETECH_Medusa/pulls?q=is%3Apr) |
