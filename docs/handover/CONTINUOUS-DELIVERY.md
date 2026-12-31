# How a change reaches staging and production

Built 22 Dec 2026 (CM-030). The safeguards come first: **automatic merging without the owner is not switched on.** Until the owner says so, every merge waits for the owner's yes.

## The path of a change

1. **Branch and pull request.** One goal each. Unfinished work stays off behind a setting, so `main` can always be released.
2. **Checks.** `commerce` (types, unit tests, build, database, seed, a full test checkout, Bridge access, tax) and `image` (the image and compose files build).
3. **Owner gate.** `owner-gate` fails when a pull request touches a path in `.github/owner-paths` (money, tax, access, dependencies, checks, servers) without the owner's approval of its last commit.
4. **Merge** by squash, with the checks above green.
5. **Staging.** When the checks pass on `main`, `.github/workflows/staging.yml` puts that commit on the `staging` branch, which Dokploy deploys. It waits until `GET /release` answers the new commit, then checks the shop from outside: health, Ghana region, Paystack offered, basket total, delivery offered, total with delivery (`scripts/check-live.mjs`; no order is placed).
6. **Rollback.** If that check fails and staging was healthy before, the last release goes back on the `staging` branch, is checked again, and the alert channel is told.
7. **Production** never deploys by itself. It needs the owner's typed approval (PRODUCTION-LAUNCH-RUNBOOK.md).

## The owner's approval

After the owner approves a change in their own words, the agent comments on the pull request:

```
Approved-SHA: <the full last commit>
<link to the owner's message>
```

then re-runs the failed `owner-gate` job. Only a comment from an administrator of this repository counts. A new commit needs a new approval. Writing the comment without the owner's yes breaks this rule. Agents work through the owner's GitHub account, so GitHub cannot tell the two apart: the comment is a **record**, not proof.

The rules are read from the base branch, so a pull request cannot loosen its own list. A pull request could still edit `owner-gate.yml` itself, so **always read a change under `.github/` by eye before merging it**. This has to be closed before merging becomes automatic.

## Set-up, once, by the owner

**GitHub** (agents cannot change these settings through their connection). Do 1 after this is merged.

1. **Settings, Rules, Rulesets, New ruleset, Import a ruleset**: choose `.github/ruleset-main.json`, then Create. From then on nobody can push straight to `main`, and nothing merges without `commerce`, `image` and `owner-gate` green. *Done 24 Dec.*
2. **Settings, Advanced Security**: switch on Dependabot alerts, Dependabot security updates, Secret Protection and Push protection. *Done 24 Dec, except Dependabot security updates, which are optional: Medusa's own updates bring most fixes.*
3. **Settings, Secrets and variables, Actions**: `STAGING_MEDUSA_URL` (staging's https address, no slash at the end) and `STAGING_PUBLISHABLE_KEY` (staging's "Matlao API" key). `ALERT_WEBHOOK_URL` is already there. *Done 24 Dec: the release of `5183def` was the first one checked from outside, and it passed ([run](https://github.com/WB-DevWorld/CETECH_Medusa/actions/runs/51576501615)).* A release already in the queue when a secret is saved does not see it.

**Dokploy, staging's `medusa` service.** Do 4 after the first run of "Release to staging" has made the branch.

4. **General, Branch**: `main` becomes `staging`. Autodeploy stays on. Until this is done, staging still follows every push to `main`, and a rollback changes nothing. *Done 23 Dec.*
5. **Environment**, then Deploy: `ALERT_WEBHOOK_URL`, and to watch production from outside, `WATCH_PUBLIC_URL` (production's https address) and `WATCH_PUBLISHABLE_KEY` (production's "Matlao API" key).

**GitHub, once, after the first release that builds an image** (stage 3 of [STORAGE.md](../operations/STORAGE.md)).

6. **The repository's page, Packages, `cetech_medusa`, Package settings, Change visibility**: Public. The image holds only what this public repository holds, and no keys. Until then the staging server can't download it, so each release says so in a warning and the server builds, as before.

**Not proven yet:** that a failed release goes back by itself on the real staging server. Prove it after the opening, because it takes staging down for a few minutes.

Set the two secrets in 3 after 4. In the other order, a release can be marked failed because Dokploy is not following the branch.

## Brakes

- **Stop releases to staging:** repository variable `STAGING_RELEASES` = `off` (Settings, Secrets and variables, Actions, Variables). Delete it to go on; the next green `main` is released.
- **Let the staging server build again:** repository variable `STAGING_IMAGES` = `off`.
- **Release again:** re-run the "Commerce (Medusa)" run of that commit, or the "Release to staging" run.

## Limits

- **A rollback puts back the code, not the database.** Keep each migration readable by the version before it: add first, remove in a later release.
- The live check never pays. Payment itself is covered in CI with the simulated provider, and by hand with a Paystack test card.
- If staging was already failing before a release, nothing is rolled back; the alert says so.
- `.github` is left off the `staging` branch, because GitHub does not let a workflow's own token push workflow files.

## Dependency updates

Dependabot opens grouped pull requests weekly, 5 days after a release (30 for major versions). They pass the same checks and wait for the owner, because `package.json` is an owner path.

## If work pauses

`main` is releasable, staging runs the last commit that passed, unfinished parts are off, and [NEXT-ACTIONS.md](NEXT-ACTIONS.md) says what is live, what is off and what comes next.
