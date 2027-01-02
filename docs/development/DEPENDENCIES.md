# Technology and dependencies

What the system is built from, why, and how it is kept current. **Exact versions are in [package.json](../../package.json) and the lockfile, not here,** so that this page cannot go out of date with every update.

## The stack

| Part | Chosen | Why |
|---|---|---|
| Commerce engine | Medusa v2, open-source edition | M-113. Baskets, holds, orders and payment sessions ready-made; extended without forking |
| Language, runtime | TypeScript on Node.js 24 | Medusa's own |
| Database | PostgreSQL 17 | Required by Medusa; copied between servers by Patroni |
| Events, workflows, cache, locks | Redis 7 | Needed once more than one process runs |
| The shared count of wrong staff passwords | `ioredis`, at the exact version Medusa's own Redis modules install | Medusa offers no counter that several servers can raise in one step (CM-049). It adds no package to the server |
| Paystack | `medusa-payment-paystack`, a community plugin, wrapped by [our module](../../src/modules/matlao-paystack/) | It works, but did not compare amount and currency |
| Admin pages | React with Medusa's UI kit | Looks and behaves like the rest of Medusa Admin |
| Tests | Node's own test runner | No extra tool |
| Packages | pnpm | |
| Image | `node:24-bookworm-slim`, run as the `node` user | [Dockerfile](../../Dockerfile) |
| Production servers | Patroni, etcd, HAProxy, Redis Sentinel, Caddy | CM-034 |
| Deploys | Dokploy with Docker Compose; GitHub Actions for checks | CM-002, CM-030 |

**The free edition's limits we work around:** no limited admin keys and no roles (every Admin user can do everything), no record of what staff change (Medusa's own audit module needs a paid licence, read in 2.24.3), no check that a product belongs to the shop's channel, no check for payments without an order.

## Rules for dependencies

1. All `@medusajs/*` packages move together, at one exact version.
2. `medusa-payment-paystack` is updated alone. Read its whole change first: it handles money.
3. `ioredis` follows the version Medusa asks for, so that only one is installed.
4. Install with `--frozen-lockfile`. Build scripts run only for the packages listed in [pnpm-workspace.yaml](../../pnpm-workspace.yaml).
5. GitHub Actions are pinned to a full commit.
6. A new package needs a reason that a few lines of our own would not meet.
7. `package.json` and the lockfile are owner paths.

## Updating

Dependabot opens grouped pull requests on Mondays, for versions at least 5 days old, or 30 days for a major one ([dependabot.yml](../../.github/dependabot.yml)). One at a time: checks green, owner's approval, staging, outside checks, then production.

For Medusa itself, also:
- read its release notes for changed tables, payment and cart workflows;
- run the update on a copy of production's data, and time it;
- check the places that rely on Medusa's inside behaviour: `SESSION_FACTS_SQL`, both hooks, the `authMethodsPerActor` setting, and the staff buttons for payments;
- keep a fresh dump. Its migrations cannot be undone.

The types for Node follow the Node version on the servers, so [PR 30](https://github.com/WB-DevWorld/CETECH_Medusa/pull/30) (Node 26) waits.

**A patch to Medusa.** [patches/](../../patches/) limits how long a list in a web address may be, as Medusa itself does from 2.25.4. Remove the file and its entry in [pnpm-workspace.yaml](../../pnpm-workspace.yaml) with the update to 2.25.4 or newer. pnpm stops the installation if the patch no longer fits. While a package is patched, Dependabot can't update it, and its pull request then moves only Medusa's other packages ([LL-111](../knowledge/LESSONS_LEARNED.md#ll-111)): update all of them together by hand, and try the patches on the new version.

**A patch to Medusa's basket steps** (`@medusajs/core-flows`): an item keeps VAT, NHIL and GETFund when its basket changes ([LL-090](../knowledge/LESSONS_LEARNED.md#ll-090)). Medusa 2.25.6 still has the fault, so make the patch again with each update until `test/basket-tax-lines.test.ts` passes without it.

## Known weaknesses

`pnpm audit --prod`, 24 Dec 2026 at `573801e`: **25 advisories, 21 high and 4 moderate, in four packages.** None is a direct dependency; all come with Medusa. Paths are **VERIFIED**; the exposure column is our reading (**INFERRED**).

| Package | Advisories | Comes through | Exposure here |
|---|---|---|---|
| `tar` | 21 high, 1 moderate | `@medusajs/bundler`, unpacking tools used at build time | Low: it unpacks archives, and the running shop unpacks none |
| `semver`, `ajv` | 1 moderate each | `@medusajs/cli`, the command-line reader of the migration tool | Low: no visitor's text reaches it |
| `cron-parser` | 1 moderate | `node-schedule` in Medusa | Low: only our own fixed schedules |

**RECOMMENDED:** wait for Medusa's next release rather than force newer versions of packages it has tested, and look again at each Medusa update. Dependabot alerts are on since 24 Dec, so new ones are seen without anyone running a command; the list is under the repository's Security tab, for administrators.

## Licences

This repository has **no licence file**. It is public to read, but nobody has been given permission to reuse the code. Whether to add one is the owner's decision.

Of 876 production packages, nearly all are MIT, Apache-2.0, ISC or BSD (`pnpm licenses list --prod`, 24 Dec 2026). Three are MPL-2.0, which asks for changes to those files to be shared; we change none. Four of Medusa's own Admin packages (`@medusajs/admin-*`) state no licence the tool could read.
