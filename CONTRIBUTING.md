# Contributing

For people and AI agents. Agents read [AGENTS.md](AGENTS.md) first: its rules win over this page.

## Your first day

1. Read [PROJECT_KNOWLEDGE_INDEX.md](PROJECT_KNOWLEDGE_INDEX.md), then the [project overview](docs/project/PROJECT_OVERVIEW.md).
2. Set up your machine with the [development guide](docs/development/DEVELOPMENT_GUIDE.md) and run the checks before changing anything.
3. Read [NEXT-ACTIONS.md](docs/handover/NEXT-ACTIONS.md): what is live, what is off, what comes next.
4. Pick something small from the [backlog](docs/project/BACKLOG.md), and ask if it is still wanted.

## The path of a change

1. **Look for others.** `git fetch --all`, open pull requests, open issues. Someone may be on the same file.
2. **Branch** from the newest `main`. One goal for each branch.
3. **Change the code and its documents together.** [What to update when](DOCUMENTATION_MAINTENANCE.md#what-to-update-when).
4. **Check:** `pnpm typecheck && pnpm test && pnpm build`. Add a test for each new rule.
5. **Pull request:** fill in the template, the quality gate included. "Unverified" is a fine answer; a tick for something nobody checked is not.
6. **Owner's approval** when a file in [.github/owner-paths](.github/owner-paths) changed. It covers one exact commit.
7. **Merge by squash,** checks green, after telling whoever runs a launch. A merge to `main` goes to staging by itself.
8. **Look at staging** with the [outside checks](docs/development/DEVELOPMENT_GUIDE.md#scripts).
9. **Production** only with the owner's typed approval ([CONTINUOUS-DELIVERY.md](docs/handover/CONTINUOUS-DELIVERY.md)).

## Commit messages

Say what changed for a person, in plain English, with its number when there is one: `Each shop has its own Paystack return page and payment label (CM-035)`. Start a change to documents alone with `docs:`. Say why in the body when it is not obvious. This is the habit of the existing history; Conventional Commits is not used.

## Never

- commit a secret, a server address or personal data (see [SECURITY.md](SECURITY.md));
- force-push `main` or another person's branch, or rewrite shared history;
- delete a volume, a database, or a branch that is not yours;
- skip or loosen a check;
- edit another team's repository. Write them a request as an issue or in their contract document;
- type products, prices or stock into Medusa. They come from ERPNext.

## Reviewing

Look for, in this order: money and totals; who may call it; what happens when it is sent twice or fails half-way; what the shopper is told; whether the documents still say the truth; then style.

## Questions and decisions

Engineering choices are the team's: decide, and record it in the [decision register](docs/handover/DECISION-REGISTER.md) if someone will later ask why. Business choices are the owner's: ask once, with a recommendation and what happens if there is no answer.
