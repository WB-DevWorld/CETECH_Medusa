# Troubleshooting

Problems that really happened here, or that the code is written to report. Look for the words you see. Alerts are explained in [MONITORING.md](../handover/MONITORING.md#what-an-alert-looks-like-and-what-to-do).

## Starting

| You see | Cause | Do |
|---|---|---|
| `Medusa will not start with these settings:` and a list | [launch-checks.ts](../../src/lib/launch-checks.ts) found unsafe settings | Fix every line it lists. Never remove the check |
| `... must be set to a real secret in production` | `JWT_SECRET` or `COOKIE_SECRET` is missing or an example | Set each to its own `openssl rand -hex 32` |
| Migrations wait and time out on a private network | Medusa asks for an encrypted connection to any database but localhost | Add `?sslmode=disable` when the database is on the project's own private network |
| Node prints `MODULE_TYPELESS_PACKAGE_JSON` in tests | The test files are modules and the package does not say so | Harmless |
| A setting typed in Dokploy has no effect | The compose file does not pass it on | [CONFIGURATION.md](CONFIGURATION.md), then the compose file ([LL-031](../knowledge/LESSONS_LEARNED.md#ll-031)) |

## Products and baskets

| You see | Cause | Do |
|---|---|---|
| `Publishable API key required in the request header` | No shop key | Send `x-publishable-api-key` |
| The shop is empty | Products are drafts, not in the channel, or have no price in cedis | Publish; check the channel and price. Products come from the Bridge, so do not type them in |
| `Not sold in this shop: ...` | The product left this shop's channel | Correct behaviour. The PIM decides |
| The delivery choices of two companies appear | Two locations are linked to the channel | `channel-company.ts` with `ACTION=only`; [LL-013](../knowledge/LESSONS_LEARNED.md#ll-013) |
| Matlao does not offer a delivery choice | Its code does not match, for example after a rename | Compare the type's code with [the list](../architecture/DATABASE_DESIGN.md#information-kept-in-metadata). Run the seed, which corrects old codes |

## Payments

| You see | Cause | Do |
|---|---|---|
| Paystack is not offered | No key when the server started, or the seed has not run since | Set the key, deploy, run the seed: it adds the provider |
| `Paystack is not set up for this shop yet` | That shop has no return page setting | Set it for that shop ([payments](../handover/PAYMENTS-AND-PAYSTACK.md#each-shops-return-page-and-label-cm-035)) |
| 400 `Session: ... was not authorized with the provider.` on completing | **Not paid** | Offer the payment again. It is not a refusal by the bank |
| 400 `Payment sessions are required to complete cart` on a basket whose payment was started | The payment session is in `error`: Paystack's payment has another amount or currency. Before CM-061 also after any declined try ([issue 98](https://github.com/WB-DevWorld/CETECH_Medusa/issues/98)) | If money was taken: [staff guide, section 4](../handover/STAFF-GUIDE-ORDERS.md#4-paid-but-no-order). Otherwise start a new payment |
| 500 `An unknown error occurred` when starting a payment | Paystack refused the email address, for example one ending in `.test` | Use a real address. Known, in the [backlog](../project/BACKLOG.md#our-own) |
| Alert: a payment without an order | Completion failed after payment | [Staff guide, section 4](../handover/STAFF-GUIDE-ORDERS.md#4-paid-but-no-order) |
| Mobile Money order cancelled by itself | No proof within the time | Correct. If money was sent, refund from the account's records |

## Orders and stock

| You see | Cause | Do |
|---|---|---|
| `Not enough stock available` when sending part of an order | Medusa lowers stock before it shrinks the hold | Send the whole line, or follow [issue 59](https://github.com/WB-DevWorld/CETECH_Medusa/issues/59) |
| Cancelling a paid order also refunded it | Medusa does both | Expected. Tell staff before they press Cancel |
| An order never reached ERPNext | Hourly read not due, or the location lacks its ERPNext accounts | Wait an hour; then the Bridge's own screens |
| 429 `Too many attempts` when staff sign in | The limits on wrong passwords (CM-049) | Wait the minutes it names, or sign in where you usually do. [The numbers](../../SECURITY.md#limits-on-staff-sign-in) |
| 400 `limit can be at most 500` in a shop | It asked for too long a list | Read page after page with `offset` |
| 403 for the Bridge's key | Outside its list | [MEDUSA-FOR-THE-BRIDGE.md](../handover/MEDUSA-FOR-THE-BRIDGE.md#what-the-key-may-do); add an address only on purpose, with a test |

## Releases and servers

| You see | Cause | Do |
|---|---|---|
| `/release` says `unknown` | Not built from the `staging` branch. Normal on production | On production, read the commit in the service's code folder |
| "Release to staging" is green, but staging is broken | The two staging secrets are not set, so nothing was checked | Run `check-live.mjs` by hand; set the secrets |
| `owner-gate` fails | An owner path changed, or the approval is for an older commit | [CONTINUOUS-DELIVERY.md](../handover/CONTINUOUS-DELIVERY.md#the-owners-approval) |
| `docker logs --since` stops early after a crash | A damaged line | `docker logs --tail 50` |
| A changed file under `ops/` has no effect after a deploy | Dokploy does not restart services that only read a file | Restart `caddy` or `watch` |
| A Dokploy restore ends without a message and without data | The new volume's name does not start with the service's own name | Name it `<service name>_<something>` |
| Every container on a server is stopped, though the server runs | Docker itself crashed; `unless-stopped` containers do not come back | `docker ps -a`, then start them, or Deploy. The three production servers use `always` once [this change](../handover/PRODUCTION-CLUSTER.md#docker-alone-crashes) is deployed |
| All three servers are up, a database is named Leader, and still nobody can buy | The main database started while the server's private address was missing, so it listens on `127.0.0.1` only (`could not bind` in the `postgres` log) | Restart that server's `postgres` container. Check that `sysctl net.ipv4.ip_nonlocal_bind` says 1 ([why](../handover/PRODUCTION-CLUSTER.md#28-dec-longer-list-real-orders-three-faults)) |
| Disk nearly full | Old images | Dokploy's clean-up of **images**. Never delete a volume |

## Still stuck

Say what you did, what you saw, the time in UTC, the commit and where. Look in [LESSONS_LEARNED.md](../knowledge/LESSONS_LEARNED.md) and the [decision register](../handover/DECISION-REGISTER.md) for the words. When you find the answer, add a row here.
