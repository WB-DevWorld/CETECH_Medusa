# Security

## Report a weakness

**Do not write details in a public issue, pull request or discussion.** Send them privately: **[Report a vulnerability](https://github.com/WB-DevWorld/CETECH_Medusa/security/advisories/new)** (GitHub's Security tab; only the maintainers see it). Say what you found, how to repeat it and what it could lead to.

Only the newest `main` is supported. There are no older releases.

**If a key or password was exposed:** treat it as used by someone else, even after deleting it. Replace it where it was made, then follow [incident response](docs/operations/OPERATIONS_GUIDE.md#incident-response).

## Rules for everyone

1. This repository is public. No keys, passwords, server addresses, dashboard links, personal data or private business details, in files, commits, issues or screenshots.
2. The owner types every key. Agents and developers name the setting and never see the value.
3. Staging holds test keys only. A live Paystack key anywhere else stops the server from starting.
4. Never weaken a check to get a change through.

## What protects the shop

All **VERIFIED** in code at `573801e`. "Tested" means an automatic test holds it.

| Threat | Protection | Where | Tested |
|---|---|---|---|
| Paying less than the total | Paystack's amount and currency must equal the session's | [checks.ts](src/modules/matlao-paystack/checks.ts) | Yes |
| A forged "paid" message | Paystack's signature, and Medusa asks Paystack itself | Paystack plugin and our module | Partly: with a pretend Paystack |
| Payment messages that are not Paystack's | Each message's signature is checked (CM-062) | [paystack-message.ts](src/lib/paystack-message.ts) | Yes |
| Too many requests from one place | Limits for each internet address at the front door of production's servers (CM-062). Staging has none | [Caddyfile](ops/cluster/caddy/Caddyfile), [the numbers](docs/handover/PRODUCTION-CLUSTER.md#limits-for-robots) | By hand, on a local copy |
| A shop choosing another shop's return page | The shop is read from the basket's channel | [middlewares.ts](src/api/middlewares.ts) | Yes |
| Buying what this shop may not sell | Checked when a basket is made and when a line is added or raised | [sales-channel-guard.ts](src/workflows/hooks/sales-channel-guard.ts) | Yes |
| The Bridge's key misused | Its own user without a password, and a list of allowed addresses. Refused when it can't be checked | [bridge-access.ts](src/lib/bridge-access.ts) | Yes |
| Someone making an account with another person's email | Customers have no passwords; only a shop's signed one-minute note counts | [shop-sign-in.ts](src/lib/shop-sign-in.ts) | Yes |
| Staff sign-in with more than a password | A code from the person's phone (off until the owner enters the key), long passwords, sign-ins only for invited people, at most ten wrong codes in 15 minutes | [staff-access.ts](src/lib/staff-access.ts), [STAFF-SECOND-STEP.md](docs/handover/STAFF-SECOND-STEP.md) | Yes |
| Taking over another customer's order (CVE-2026-154363) | Fixed in our Medusa version, and the address is closed as well | [middlewares.ts](src/api/middlewares.ts) | Yes |
| Seeing a stranger's Mobile Money order | The order's email must match | [src/api/store/momo/](src/api/store/momo/) | Yes |
| A harmful file as a screenshot | Type read from the file's first bytes, 3 MB limit, served as a private file to staff only | [momo.ts](src/lib/momo.ts) | Yes |
| Forged or repeated messages between systems | HMAC-SHA256 over time and body, 5-minute limit | [bridge-webhook.ts](src/lib/bridge-webhook.ts) | Yes |
| Guessing staff passwords | Limits on wrong passwords, [below](#limits-on-staff-sign-in), shared by the servers | [sign-in-limit.ts](src/lib/sign-in-limit.ts) | Yes |
| Very long lists | At most 500 items in one `/store` list | [store-list-limit.ts](src/lib/store-list-limit.ts) | Yes |
| Who changed what in Admin | A record of each change, for 180 days, read-only | [staff-changes.ts](src/lib/staff-changes.ts) | Yes |
| Unsafe settings | The server refuses to start | [launch-checks.ts](src/lib/launch-checks.ts) | Yes |
| Hijacked packages | Fixed versions, days of waiting, pinned Actions, build scripts by list | [DEPENDENCIES.md](docs/development/DEPENDENCIES.md) | |
| A risky change merged quietly | `main` is protected since 24 Dec 2026: no direct push, and nothing merges without green checks. The owner approves the exact commit for risky files | [owner-paths](.github/owner-paths) | Yes |
| A key pushed to this public repository | GitHub's secret scanning and push protection, on since 24 Dec 2026; the documentation check in the tests | GitHub settings, [check-docs.mjs](scripts/check-docs.mjs) | Partly: the check |
| Breaking out of the container | Runs as an ordinary user, without new privileges | [Dockerfile](Dockerfile), [compose.cluster.yml](ops/compose.cluster.yml) | |

## Limits on staff sign-in

Built 25 Dec 2026 (CM-049), counted over 15 minutes. After that the count starts again. The answer is 429, with how long to wait.

| Counted for | Wrong passwords | Requests for a new password |
|---|---|---|
| One account from one address | 10 | 5 |
| One account from anywhere | 50 | 20 |
| One address, any account | 100 | 30 |

- **A right password is never counted,** and clears the first count.
- **Staff keep their usual place.** Where an account signed in during the last 30 days, only the first row holds for it, so what happens at other addresses does not keep that person out.
- **The address is the one our own proxy saw** (Caddy on the servers), never one the caller writes. Do not open Medusa's port to the internet beside the proxy, and do not put a second proxy in front without looking at this again. An IPv6 address counts by its first 64 bits.
- **The three servers count together in Redis,** which holds only shortened hashes of emails and addresses. When Redis does not answer, signing in still works and each server counts for itself.
- **Not touched:** customers' sign-in through a shop, API keys (the Bridge's too) and `/store`.

Somebody waiting who should not be: they wait 15 minutes, or sign in where they usually do. After the release that brings these limits, each staff member signs in once from their usual place, so that it is known.

## Known gaps

Being open about these is part of the design. Who acts is in [RISKS_AND_MITIGATIONS.md](docs/project/RISKS_AND_MITIGATIONS.md).

| Gap, 24 Dec 2026 | What closes it |
|---|---|
| Every Admin user can do everything. The free Medusa has no roles | Few users; restrict `/app` and `/admin` by address (RECOMMENDED) |
| Staff sign in with a password alone until the second step is switched on | The owner enters `AUTH_MFA_ENCRYPTION_KEY`, staff set up their phones, then `STAFF_SECOND_STEP=required` ([steps](docs/handover/STAFF-SECOND-STEP.md)) |
| Limits for shoppers | In each shop, which knows its shoppers (RECOMMENDED) |
| Many robots from many addresses at once. Each stays under the limit for one address | A service in front of the servers, such as Cloudflare (not researched) |
| Traffic between the three servers is not encrypted on the private network | Accepted in the design (CM-034) |
| No outside security test has been done | A test before growth (RECOMMENDED) |

## Personal data

**This describes the system. It is not legal advice, and no legal review is recorded.**

| Question | Answer |
|---|---|
| What is held | Name, email, phone, address, orders; for manual Mobile Money a transaction ID and a screenshot; for sign-in the AccessLobby ID |
| What is not held | Card numbers. They are typed on Paystack's own page |
| Who sees it | Staff with an Admin sign-in; the Bridge for orders; Paystack gets the email |
| How long | Orders: no end date set. Dumps: 30 days. Screenshots: 90 days after the order is closed (owner, CM-039). A daily job deletes them, on production since 28 Dec, and a copy stays in dumps up to 30 days longer |
| Staff | Who changed which item in Admin, and when: 180 days (CM-049), and up to 30 days longer in dumps |
| Logs and alerts | Written without customer details on purpose |
| Asking for a copy, a correction or deletion | **No procedure exists** |
| Test data | Made up only. Never copy production data to staging or a laptop |

Ghana's Data Protection Act, 2012 (Act 843) applies to whoever decides how this data is used, and its Commission expects them to register. Whether each selling company is registered is **UNKNOWN** here. For the owner and an adviser: registration, a privacy notice in each shop, and periods for keeping data.
