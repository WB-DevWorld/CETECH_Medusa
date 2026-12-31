# Keeping the documents true

Documentation is part of the work here, not a report at the end (the owner, 24 Dec 2026). A change is not finished while a document still says something else.

## Principles

1. **One owner for each fact.** Other pages link to it. Where two disagree, the page named in [PROJECT_KNOWLEDGE_INDEX.md](PROJECT_KNOWLEDGE_INDEX.md) for that subject is right; correct the other.
2. **The same pull request** changes the code and its documents.
3. **Don't copy what a file already says.** Point to `package.json` for versions, and to the compose files for limits.
4. **Date what can change.** "24 Dec 2026, on staging" ages honestly. "Now" does not.
5. **Replace old text; keep old records.** Pages about today are rewritten. History, decisions and lessons are never erased: add a dated note.
6. **Public repository.** No secrets, server addresses, dashboard links, personal data or private business details. Those stay in the owner's private notes.
7. **Plain English,** result first, for a reader who was not there.
8. **Write a new page only when no page owns the subject.** Then add it to the index.

## Labels

| Label | Meaning |
|---|---|
| **VERIFIED** | Seen in the code, a commit, a test run or a recorded check. Say which |
| **HISTORICAL** | Agreed or true at the date given; the source is a person or an older document |
| **INFERRED** | Our reading of the facts. Someone could read them differently |
| **RECOMMENDED** | Our advice. Not a decision |
| **UNKNOWN** | Nobody has established it. Never guess instead |

Older pages also use DOCUMENTED (a document says so, not checked) and, in `docs/knowledge/`, *Reported*, *Conclusion* and *Recommendation*. What has **state** uses only the status words of [AGENTS.md](AGENTS.md#hard-rules): planned, built, merged, deployed, tested, accepted, production-ready.

## What to update when

| When this changes | Update |
|---|---|
| What is live, off or next | [NEXT-ACTIONS.md](docs/handover/NEXT-ACTIONS.md) |
| A decision | [DECISION-REGISTER.md](docs/handover/DECISION-REGISTER.md): next CM number. When it is replaced, say by which, and keep the row |
| An address | [API_REFERENCE.md](docs/architecture/API_REFERENCE.md), and the shop's or Bridge's contract, before merging |
| A setting | [CONFIGURATION.md](docs/development/CONFIGURATION.md), the compose files, [.env.template](.env.template) |
| A table, column or metadata field | [DATABASE_DESIGN.md](docs/architecture/DATABASE_DESIGN.md) |
| A module, job, subscriber or hook | [ARCHITECTURE.md](docs/handover/ARCHITECTURE.md), and [DATA_FLOWS.md](docs/architecture/DATA_FLOWS.md) if a flow changes |
| A script | [DEVELOPMENT_GUIDE.md](docs/development/DEVELOPMENT_GUIDE.md) |
| A server, backup or alert | [PRODUCTION-CLUSTER.md](docs/handover/PRODUCTION-CLUSTER.md), [MONITORING.md](docs/handover/MONITORING.md), [OPERATIONS_GUIDE.md](docs/operations/OPERATIONS_GUIDE.md) |
| What staff see or do | The staff guides |
| Anything a user, operator or other team notices | [CHANGELOG.md](CHANGELOG.md) |
| A fault found and fixed | [TROUBLESHOOTING.md](docs/development/TROUBLESHOOTING.md) |
| A finding about shoppers or staff | [EXPERIENCE-AUDIT.md](docs/quality/EXPERIENCE-AUDIT.md): next MX number |
| A company, a shop, a connection, a step of the workflow, or another team's part of them | The page in `docs/ecosystem/` that owns it ([list](PROJECT_KNOWLEDGE_INDEX.md#the-whole-ecosystem)) |
| A requirement is met, changed or found missing | [REQUIREMENTS_AND_GAPS.md](docs/ecosystem/REQUIREMENTS_AND_GAPS.md): RQ and GAP numbers, never reused |
| Something another project could learn from | [LESSONS_LEARNED.md](docs/knowledge/LESSONS_LEARNED.md): next LL number, never reused |
| A risk | [RISKS_AND_MITIGATIONS.md](docs/project/RISKS_AND_MITIGATIONS.md) |
| Known work, not started | [BACKLOG.md](docs/project/BACKLOG.md); remove it when done |

## The automatic check

`node scripts/check-docs.mjs`, also part of `pnpm test`, so it runs on every pull request. It fails when:

- a link inside the repository, or a heading it points to, does not exist;
- a document is missing from the index;
- a file named in `backticks` under `src/`, `scripts/`, `ops/`, `test/`, `.github/` or this repository's `docs/` folders does not exist;
- the code or a compose file uses a setting that [CONFIGURATION.md](docs/development/CONFIGURATION.md) does not name;
- an address in `src/api/`, a module, job, subscriber, hook or script is not documented;
- a CM, LL or MX number is defined twice;
- a page holds something shaped like a key, a public server address, a private host name or a real email address.

It cannot tell whether a sentence is true. People do that, below. If it is wrong about a line, correct the check in the same pull request and say why; do not work around it.

## The review by people

| How often | Who | What |
|---|---|---|
| Every pull request | Author and reviewer | The table above |
| Every 15 minutes until the launch | The launch thread | The live launch status, on GitHub and in the owner's local folder |
| Every day | The scheduled look at lessons ([rules](docs/knowledge/README.md#the-daily-look-at-lessons)) | Write down the day's lessons; read the other teams' new ones; tell the shared noticeboard what matters to others |
| Every morning | The scheduled comparison ([below](#the-daily-comparison)) | What changed in all repositories since the last look, against what is written here |
| Every 3 days | The scheduled lessons update ([rules](docs/knowledge/README.md#the-update-every-3-days)) | Run the check; read the pull requests merged since the last run; correct what they made out of date; add what was learned |
| Every month (RECOMMENDED) | This team | Read [CURRENT-STATE-AUDIT.md](docs/handover/CURRENT-STATE-AUDIT.md), the risks and the backlog against the code |
| Every release of Medusa | Whoever updates it | [DEPENDENCIES.md](docs/development/DEPENDENCIES.md), and every page that describes Medusa's own behaviour |

Each run writes one line in its log, also when nothing changed.

## The daily comparison

Three truths can drift apart: what the business wants, what the systems do, and why it was decided (CM-075). A scheduled task compares them each morning, so that nobody has to recover them again.

1. **Read the list** in [PROJECT_AUDIT_STATUS.md](PROJECT_AUDIT_STATUS.md#what-was-read), and ask each repository for its newest commit. Nothing new: write only the date.
2. **Read what changed:** changelogs, decisions, state pages, release files and new comments on the shared issues (ours: 95, 102) first; code where they are unclear. Look also at the owner's new words in the project's memory.
3. **Correct the page that owns the fact.** A new decision gets a row. A decision that was replaced keeps its row and names what replaced it.
4. **When code and decision differ,** don't choose a side: open a gap, and ask the owner only if it needs a decision.
5. **Once a week** also read one part marked "not read" or "not verified", and check five facts of these pages at their source.
6. **Write the new commits, and one line in the log.**

The task reads other teams' repositories and never writes there. What must stay private goes to the owner's private notes. It cannot see servers, switches or accounts; those rows stay as old as their last proof, with a date.

## The copy in the owner's local folder

The owner's `CETECH_Medusa` folder holds a plain copy of the repository's files, not a Git clone. **GitHub is the original.** The copy is for reading, searching and safe keeping.

- After a merge to `main`, the files are copied again from GitHub. `LAUNCH-STATUS.md` is left out: the launch thread writes that one directly, every 15 minutes until the launch.
- A file changed only in the folder is never overwritten without first keeping it. Changes belong in a pull request.
- Folders that were there before, such as the owner's design standard, are not touched and not published.
- While the computer is off or the Claude app is closed, GitHub goes on and the copy stands still until the next run that reaches it. `LOCAL-COPY.md` in the folder says which commit it holds.

## Retiring a page

Move what is still true to the page that owns it. Put one line at the top of the old page: what replaced it and when. Keep the file while other repositories link to it.
