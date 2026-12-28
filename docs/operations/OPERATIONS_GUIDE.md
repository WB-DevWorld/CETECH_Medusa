# Operations guide

The routine of running the shop, and what to do when something breaks. The step-by-step pages it points to stay the authority. Written 24 Dec 2026 for the three-server production.

**Every action on production needs the owner's typed approval, one approval for each action.** Looking is free.

## Environments

| | Staging | Production |
|---|---|---|
| Made of | One server, `ops/compose.dokploy.yml` | Three equal servers, `ops/compose.cluster.yml` ([design](../handover/PRODUCTION-CLUSTER.md)) |
| Gets a new version | By itself, after a merge to `main` with green checks | Only when a person deploys, one server at a time |
| Paystack | Test key | Test key until the launch |
| Dumps | Daily, kept 14 days | Every 6 hours, kept 30 days, copied off the servers |

Addresses, dashboard links and sign-ins are in the owner's private notes, never here.

## Routine

| When | Do | With |
|---|---|---|
| Every working day | Orders to pack, Mobile Money to check | [Orders](../handover/STAFF-GUIDE-ORDERS.md), [Mobile Money](../handover/STAFF-GUIDE-MOMO-AND-DELIVERY.md) |
| Every working day | Read the alert channel. A missing server is the same day's work | [MONITORING.md](../handover/MONITORING.md) |
| After each release | Outside checks | [Scripts](../development/DEVELOPMENT_GUIDE.md#scripts) |
| Weekly | Dependabot's pull requests; free disk; a dump from today exists off the servers | [DEPENDENCIES.md](../development/DEPENDENCIES.md#updating) |
| Monthly (RECOMMENDED) | Restore a dump into a throwaway database and compare counts; review Admin users and Bridge keys | Below |
| Every three months (RECOMMENDED) | Crash each server in a quiet hour; read the [risks](../project/RISKS_AND_MITIGATIONS.md) again | [Drills](../handover/PRODUCTION-CLUSTER.md#tested-on-the-real-servers) |

## Common jobs

| Job | Steps |
|---|---|
| Release to production | [PRODUCTION-CLUSTER.md, Everyday](../handover/PRODUCTION-CLUSTER.md#everyday) |
| Undo a bad release; pause sales | [Rollback plan](../handover/GO-NO-GO-AND-ROLLBACK.md#rollback-plan), R0 to R4 |
| Put a dump back | [Restore the database](../handover/PRODUCTION-CLUSTER.md#restore-the-database) |
| See how the shop did in the last day | `ops/cluster/day-report.sh` on each server ([meaning](../handover/MONITORING.md#the-first-week)) |
| Replace a lost server | [Replace a server](../handover/PRODUCTION-CLUSTER.md#replace-a-server) |
| Replace the Bridge's key | Admin, Settings, Commerce Bridge: make the new one, enter it in the Bridge, test it, then revoke the old ([steps](../handover/MEDUSA-FOR-THE-BRIDGE.md#making-replacing-and-revoking-the-key-the-owner)) |
| Replace the Paystack key | Paystack dashboard, new key; the owner types it on all three servers; deploy. The old one stops at once |
| Add a company, or change what a shop sells | [Set-up scripts](../development/DEVELOPMENT_GUIDE.md#set-up-scripts-inside-medusa) |
| Add or remove a member of staff | Admin, Settings, Users. Remove on the day they leave |

## Backup and recovery

A copy is not a backup: a deletion reaches all three servers at once ([LL-039](../knowledge/LESSONS_LEARNED.md#ll-039)).

| | Now | Evidence |
|---|---|---|
| What is dumped | The whole database. **Not** uploaded files (they belong in a bucket) and **not** settings and keys (the owner keeps those) | [backup.sh](../../ops/backup.sh) |
| Most that can be lost: one server gone | Nothing confirmed | Crash tests, 24 Dec: every confirmed basket kept, four times |
| Most that can be lost: data deleted, or all servers gone | Up to 6 hours | Dump rhythm |
| Time to recover: one server gone | About 30 seconds, without a person | Crash tests |
| Time to recover: from a dump | About half a minute away from customers, plus the checks before and after. All three disks lost: 80 seconds on servers that are ready. Pretend servers with a small database; on the real ones **UNKNOWN** | [Rehearsal, 28 Dec](../handover/PRODUCTION-CLUSTER.md#28-dec-longer-list-real-orders-three-faults) |

**Prove a dump:** restore it into a new, empty database under another name, compare the counts of orders, customers and products, then drop that database. Commands: [Backups and restore](../handover/DEPLOYMENT-AND-INFRASTRUCTURE.md#backups-and-restore) for one server; on the three servers `ops/cluster/restore.sh load` does it and shows the counts ([steps](../handover/PRODUCTION-CLUSTER.md#restore-the-database)).

**Restore for real:** on the three servers, [Restore the database](../handover/PRODUCTION-CLUSTER.md#restore-the-database). When to do it: R3 in the [rollback plan](../handover/GO-NO-GO-AND-ROLLBACK.md#r3-data-damaged-an-hour). Orders paid after the dump are found again in Paystack and in ERPNext's draft Sales Orders.

## Disaster recovery

| What is lost | What happens | A person does |
|---|---|---|
| One server | The others take over in about 30 seconds | Bring it back or replace it the same day |
| Two servers | The shop stops on purpose, so no order is half-saved | Bring one back |
| The whole region | The shop is down | Rebuild elsewhere, below |
| The database, by mistake | Every copy is wrong | R0, then R3 |
| Dokploy | The shop keeps running; nothing can be deployed | Sign in to the servers with the personal key |
| The load balancer or DNS | The shop can't be reached, and is healthy inside | OVHcloud's and the DNS provider's consoles |
| GitHub | The shop keeps running | Wait. Any clone holds the whole history |
| Paystack | Nobody can pay by it. Manual Mobile Money still works where it is on | Tell the shops |

**Rebuild elsewhere (RECOMMENDED order; the database part was rehearsed on 28 Dec, new servers and DNS were not):** new servers by the [set-up](../handover/PRODUCTION-CLUSTER.md#set-up); the owner types the settings; restore the newest off-site dump; run the readiness check; move DNS; compare Paystack with the orders; open sales. One server with `ops/compose.production.yml` is the smaller way back if speed matters more than protection.

## Incident response

**First, stop the harm. Then find out why.** Nobody is blamed for reporting.

| Level | Example | Act |
|---|---|---|
| 1 | Wrong amounts, paid orders missing, data exposed, shop down | At once. Tell the owner now. R0 pauses sales |
| 2 | One way to pay is down; a server missing; dumps stopped | Same day |
| 3 | One product or page wrong | Next working day |

1. **Write the time,** and what was seen, with the alert's words.
2. **Tell** the owner and the team of the affected shop: what is known, what is not, when you will write again.
3. **Limit** with the smallest step in the [rollback plan](../handover/GO-NO-GO-AND-ROLLBACK.md#rollback-plan).
4. **Keep the evidence:** copy the logs, note the commit, take a dump before repairing data.
5. **Repair and prove it** from outside, as a shopper would see it.
6. **Put the money right:** compare Paystack with orders for the whole period.
7. **Write it down within two days:** what happened, why, what was changed. A lesson goes to [LESSONS_LEARNED.md](../knowledge/LESSONS_LEARNED.md), a gap to the [backlog](../project/BACKLOG.md).

**A key was exposed:** replace it first, investigate second. Paystack secret key: new key at Paystack; it stops payments in every other shop on the same account until they have it too, so tell those teams. The Bridge's key: revoke it in Admin. `JWT_SECRET` or `COOKIE_SECRET`: new values on all servers, which signs everyone out. A shared message secret: new value on both sides. A shop's sign-in key: new pair, and the shop sends the public half.

**Personal data was exposed:** level 1. The owner decides, with an adviser, who has to be told and how soon; Act 843 has duties on this, and no legal review is recorded here.

**Who to call** and how is in the owner's private notes. If you cannot find it, that is the first gap to close.
