# Development guide

From nothing to a tested change. **VERIFIED** on 24 Dec 2026: every command in "Set up" and "Checks" was run on a clean Linux machine at `573801e` with Node 24.24, PostgreSQL 16 and Redis 7. Servers and CI use PostgreSQL 17, so CI is the final word on the database.

## What you need

| Tool | Version | Where it is fixed |
|---|---|---|
| Node.js | 24 (22.22 or later also starts) | [.node-version](../../.node-version), `engines` in [package.json](../../package.json) |
| pnpm | The exact one named in `packageManager`; `corepack enable` fetches it | [package.json](../../package.json) |
| PostgreSQL | 17 | [compose files](../../ops/compose.dokploy.yml) |
| Redis | 7. Optional on your machine: without `REDIS_URL` Medusa uses memory | |
| Docker | Only to build the image or rehearse the three servers | |

A throwaway database and Redis:

```sh
docker run -d --name medusa-pg -p 5432:5432 -e POSTGRES_USER=medusa -e POSTGRES_PASSWORD=medusa -e POSTGRES_DB=matlao_commerce postgres:17-bookworm
docker run -d --name medusa-redis -p 6379:6379 redis:7-bookworm
```

These two lines were **not** run in the check above (it used an installed PostgreSQL and Redis).

## Set up

```sh
corepack enable
cp .env.template .env            # the template's database line matches the containers above
pnpm install --frozen-lockfile
pnpm migrate
pnpm seed                        # prints the two publishable keys
pnpm exec medusa user -e you@example.test -p <a password>
pnpm dev                         # admin at http://localhost:9000/app
```

`pnpm seed` can be run again at any time; it makes nothing twice. A shop has no products until you add some:

```sh
MEDUSA_ADMIN_EMAIL=you@example.test MEDUSA_ADMIN_PASSWORD=<it> node scripts/add-sample-products.mjs
```

To place orders without money, start with `MEDUSA_ALLOW_MANUAL_PAYMENT=true` **and** seed with it. All settings are in [CONFIGURATION.md](CONFIGURATION.md).

## Where things are

| Folder | Holds |
|---|---|
| [medusa-config.ts](../../medusa-config.ts) | Which modules run, by setting |
| [src/lib/](../../src/lib/) | The rules, in plain files that need no Medusa where possible |
| [src/modules/](../../src/modules/) | Payment, tax and sign-in providers, and our two tables |
| [src/api/](../../src/api/) | Our addresses and the guards ([API_REFERENCE.md](../architecture/API_REFERENCE.md)) |
| [src/workflows/hooks/](../../src/workflows/hooks/) | Checks added inside Medusa's own workflows |
| [src/subscribers/](../../src/subscribers/), [src/jobs/](../../src/jobs/) | What happens after an event, and on a clock |
| [src/admin/](../../src/admin/) | Our Admin pages, and the boxes on the order and product pages. A box always goes to the end of its page: [guidance-first.ts](../../src/migration-scripts/guidance-first.ts) saves the shared layout that puts ours first |
| [src/scripts/](../../src/scripts/) | Set-up scripts that run inside Medusa |
| [scripts/](../../scripts/) | Checks that run from outside, against a running server |
| [test/](../../test/) | Unit tests |
| [ops/](../../ops/) | Servers: compose files, backups, watchers |

## Checks

| Command | What it proves | Time seen |
|---|---|---|
| `pnpm typecheck` | Types, server and Admin | 5 s |
| `pnpm test` | The rules, and that the documents match the code | 2 s |
| `pnpm build` | The server and Admin build | 10 s |
| The smoke tests below | Whole journeys on a running server | about 3 min |

CI runs all of them on every pull request ([commerce.yml](../../.github/workflows/commerce.yml)), on a new database each time. That file is the exact recipe, including the order: some smoke tests leave set-up behind that the next one needs.

### How testing is arranged

1. **Unit tests** for rules in `src/lib/`. No database, no Medusa. Most mistakes should be caught here.
   - [test/storage-docker.test.ts](../../test/storage-docker.test.ts) runs only with `STORAGE_DOCKER_TEST=1`: it builds and removes its own small images in this machine's Docker (about half a minute).
2. **Smoke tests** on a real server and database, with a pretend Paystack ([fake-paystack.cjs](../../scripts/fake-paystack.cjs)). Each walks one journey as its real user would.
3. **Outside checks** on staging or production, safe to run at any time.
4. **By hand:** a Paystack test card on staging, and staff steps. Nothing automatic proves these.

A result with a pretend Paystack is not "works with Paystack". Say which one it was. There is no measured code coverage; the tests are judged by which rules they hold.

### Scripts

| Script | For | Safe on production |
|---|---|---|
| [smoke-checkout.mjs](../../scripts/smoke-checkout.mjs) | Basket, delivery, order, stock, prices | No, see below |
| [smoke-momo.mjs](../../scripts/smoke-momo.mjs) | Manual Mobile Money, start to end | No, see below |
| [smoke-rider.mjs](../../scripts/smoke-rider.mjs) | Delivery paid to the rider, from the list of choices to the sent order (CM-040) | No, see below |
| [smoke-paystack.mjs](../../scripts/smoke-paystack.mjs) | Declined, then paid on the same Paystack page | No, see below |
| [smoke-payment-messages.mjs](../../scripts/smoke-payment-messages.mjs) | Which payment messages are taken | No, see below |
| [smoke-bridge.mjs](../../scripts/smoke-bridge.mjs) | What the Bridge does, and what it may not | No, see below |
| [smoke-tax.mjs](../../scripts/smoke-tax.mjs) | Tax lines from the Bridge | No, see below |
| [smoke-delivery-settings.mjs](../../scripts/smoke-delivery-settings.mjs) | Delivery days and hours from ERPNext, in the shop and on an order (CM-064) | No, see below |
| [smoke-plans.mjs](../../scripts/smoke-plans.mjs) | Matlao's plans, and each shop's Paystack page | No, see below |
| [smoke-basket-rules.mjs](../../scripts/smoke-basket-rules.mjs) | Smallest amounts and steps, the last look before a payment, condition and warranty on the order | No, see below |
| [smoke-delivery-area.mjs](../../scripts/smoke-delivery-area.mjs) | Same-day and next-day delivery only for Greater Accra | No, it makes a test product and orders |
| [smoke-promotions.mjs](../../scripts/smoke-promotions.mjs) | Paying while an offer ends or runs out | No, see below |
| [smoke-sellers.mjs](../../scripts/smoke-sellers.mjs) | Several sellers and dollars, from the basket to the order | No, see below |
| [smoke-lifecycle.mjs](../../scripts/smoke-lifecycle.mjs) | One product's whole life: draft, published, sold out, received, sold in two shops, packed, changed, taken out of one shop | No, see below |
| [smoke-staff-steps.mjs](../../scripts/smoke-staff-steps.mjs) | What staff are told to do next, for products and orders | No, local only |
| [smoke-sign-in.mjs](../../scripts/smoke-sign-in.mjs) | Customer sign-in | No, see below |
| [smoke-order-claim.mjs](../../scripts/smoke-order-claim.mjs) | A guest's order put into the account they make later (CM-058) | No. `SHOP_SIGN_IN_KEYS` must name the CETECH shop's channel |
| [smoke-staff.mjs](../../scripts/smoke-staff.mjs) | Limits on staff sign-in, the longest list, the record of staff changes | No: it refuses any server that is not on the same machine |
| [smoke-new-shop.mjs](../../scripts/smoke-new-shop.mjs) | A new brand's shop, from the script and the setting to a paid order (CM-051) | No: it refuses any server that is not on the same machine |
| [smoke-platform-store.mjs](../../scripts/smoke-platform-store.mjs) | A store of the storefront platform: signed, unsigned, changed, copied and older rules, dividing, refunding, cancelling, and a marketplace whose platform is away (CM-071) | No: it refuses any server that is not on the same machine |
| [smoke-trade-prices.mjs](../../scripts/smoke-trade-prices.mjs) | A customer group's prices as shown and as charged; an old basket's prices looked up again before paying | No, see below |
| [smoke-shop-server.mjs](../../scripts/smoke-shop-server.mjs) | What a shop's own server gets: the messages about its orders (CM-053) and its totals of a day (CM-054) | No: it refuses any server that is not on the same machine |
| [smoke-journey.mjs](../../scripts/smoke-journey.mjs) | The whole buying journey in both shops, from the Bridge's product to return and refund, and two things at the same moment (CM-068) | No: it refuses any server that is not on this machine |
| [smoke-stop.mjs](../../scripts/smoke-stop.mjs) | A server told to stop finishes ten orders first; one killed in the middle of three leaves what staff are told of (CM-055) | No: it refuses |
| [smoke-staff-access.mjs](../../scripts/smoke-staff-access.mjs) | Staff: second step, invitations, leaving | No: refuses every address that is not this machine |
| [add-sample-products.mjs](../../scripts/add-sample-products.mjs) | Two sample products | No, see below |
| [check-live.mjs](../../scripts/check-live.mjs) | The shop answers, with the version expected | Yes |
| [check-delivery.mjs](../../scripts/check-delivery.mjs) | Delivery choices and prices | Yes |
| [check-storefront.mjs](../../scripts/check-storefront.mjs) | What the storefront guide promises, with one shop's key | Yes |
| [check-momo.mjs](../../scripts/check-momo.mjs) | The shopper's side of Mobile Money. Places an order | Staging only |
| [measure-speed.mjs](../../scripts/measure-speed.mjs) | Speed against the budgets | Staging only |
| [check-docs.mjs](../../scripts/check-docs.mjs) | The documents: links, coverage, forbidden content | Touches no server |
| [owner-gate.mjs](../../scripts/owner-gate.mjs) | Run by GitHub on pull requests | |

**The refusal has a gap.** `smoke-bridge.mjs` and `smoke-plans.mjs` refuse any address that is not local or staging, and `smoke-staff.mjs` any that is not local. The other "No" scripts stop only when `MEDUSA_ENV=production` is set where they **run**, or when the address contains `matlao.com`. Started on a laptop with production's address and an Admin password, they would run and place test orders. Never point them at production.

## Set-up scripts (inside Medusa)

Locally: `pnpm exec medusa exec ./src/scripts/<name>.ts`. On a server, in the `medusa` container: `cd /srv/.medusa/server && /srv/node_modules/.bin/medusa exec ./src/scripts/<name>.js`. All are safe to repeat. On production each run needs the owner's approval, except the two that only read.

| Script | What it does |
|---|---|
| [seed.ts](../../src/scripts/seed.ts) | Region, tax, companies, channels, delivery, keys |
| [add-company.ts](../../src/scripts/add-company.ts) | Another ERPNext company |
| [new-shop.ts](../../src/scripts/new-shop.ts) | A new brand's shop: sales channel, seller, key (CM-051). Shows only, until `ACTION=make` |
| [channel-company.ts](../../src/scripts/channel-company.ts) | Which company a shop sells |
| [set-location-erpnext.ts](../../src/scripts/set-location-erpnext.ts) | A location's real ERPNext names |
| [flat-delivery.ts](../../src/scripts/flat-delivery.ts) | The old GHS 30 delivery, off or on |
| [delivery-words.ts](../../src/scripts/delivery-words.ts) | New descriptions on delivery choices that already exist |
| [delivery-facts.ts](../../src/scripts/delivery-facts.ts) | Each delivery choice's area and times as values, for a shop's page |
| [rider-delivery.ts](../../src/scripts/rider-delivery.ts) | Delivery paid to the rider in CETECH's own shop (CM-040): show, on or off |
| [matlao-plans.ts](../../src/scripts/matlao-plans.ts) | Matlao's plans as products |
| [bridge-access.ts](../../src/scripts/bridge-access.ts) | The Bridge's user and key |
| [staff-second-step.ts](../../src/scripts/staff-second-step.ts) | Who has the second sign-in step. With `RESET`, switches it off for one person |
| [launch-readiness.ts](../../src/scripts/launch-readiness.ts) | READY or NOT READY. Reads only |
| [paystack-reconcile.ts](../../src/scripts/paystack-reconcile.ts) | Payments without an order, once. Reads only |
| [lone-orders.ts](../../src/scripts/lone-orders.ts) | Orders that were cut short, once (CM-055). Reads only |

## Coding standards

These are what the code already does (**VERIFIED** by reading it). There is no linter or formatter; matching the file you are in is the rule.

- **Rules in `src/lib/`, without Medusa imports,** and a unit test beside them in `test/`. The route, job or subscriber only fetches, calls the rule and saves.
- **Extend, never fork.** Use modules, hooks, subscribers and middleware. Do not patch Medusa.
- **Every file starts by saying why it exists,** with its decision number (CM-xxx).
- **TypeScript with `strictNullChecks`.** Two spaces, double quotes, no semicolons.
- **Switched off by default.** A new feature waits behind a setting, and a half-set feature refuses to start ([launch-checks.ts](../../src/lib/launch-checks.ts)).
- **Safe to repeat.** Set-up scripts and incoming requests may arrive twice.
- **Refuse in plain words** a shopper can read, with the right `type`. Never put a secret, or another customer's details, in a message or a log.
- **When unsure who is asking, refuse.** When a side task fails (an alert, a message), never change the main answer.
- **Money:** Medusa's amounts are in cedis, Paystack's and Matlao's in pesewas. Name the variable so the unit shows (`amount_minor`).
- **Names of delivery codes, tax codes and channels are data** other systems match. Do not rename them.

## Adding something

| You add | Also change |
|---|---|
| A setting | [CONFIGURATION.md](CONFIGURATION.md), **every** compose file it belongs in, `launch-checks.ts` if a wrong value is dangerous ([LL-031](../knowledge/LESSONS_LEARNED.md#ll-031)) |
| An address | [API_REFERENCE.md](../architecture/API_REFERENCE.md), and the shop's or Bridge's contract |
| Something the Bridge may call | `BRIDGE_RULES`, its test, [MEDUSA-FOR-THE-BRIDGE.md](../handover/MEDUSA-FOR-THE-BRIDGE.md) |
| A module, job, subscriber or hook | [ARCHITECTURE.md](../handover/ARCHITECTURE.md) |
| A shop | No code: [the steps](../handover/MULTI-COMPANY-AND-SALES-CHANNELS.md#a-new-shop-cm-051) |
| A table or column | [DATABASE_DESIGN.md](../architecture/DATABASE_DESIGN.md) |
| A document | [PROJECT_KNOWLEDGE_INDEX.md](../../PROJECT_KNOWLEDGE_INDEX.md) |

`pnpm test` fails when most of these are forgotten.
