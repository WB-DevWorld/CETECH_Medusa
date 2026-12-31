# Production on three servers (CM-034)

Owner, 23 Dec 2026: the shop launches on three new servers in one OVHcloud region, taking over from each other by themselves. The launch waits until they pass every test. This page is the design, the set-up and the drills. Server addresses, keys and dashboard links are not written here (public repository).

**State:** running on the three real servers since 23 Dec, behind the real load balancer, deployed by Dokploy, holding the old production's data. Each server was crashed in turn on 24 Dec and the shop came back by itself every time (results below). Alerts reach the owner since 24 Dec (test alert confirmed). Not open for shopping yet.

## The shape

```
shoppers, Matlao, Paystack, the Bridge
        |  https
OVHcloud load balancer (public address; 443 -> 8443, 80 -> 8080)
        |  private network
  node1            node2            node3        each one runs everything:
  Caddy            Caddy            Caddy        https, one shared certificate
  Medusa + worker  Medusa + worker  Medusa + worker
  HAProxy          HAProxy          HAProxy      finds the main database and main Redis
  PostgreSQL       PostgreSQL       PostgreSQL   one main copy, two live copies (Patroni)
  Redis            Redis            Redis        one main copy, two live copies (Sentinel)
  etcd             etcd             etcd         the vote: two of three must agree
```

The servers are equal, not one job each, because then losing any one is the same small event. Files: `ops/compose.cluster.yml` and `ops/cluster/`.

- **A server is lost:** the other two vote, one takes over, and Medusa reconnects. Nobody has to act.
- **Syncing before:** a save counts only once a second server has it (Patroni `synchronous_mode: quorum`). Only a server that has every confirmed save may take over.
- **Syncing after:** a server that returns with its disk rejoins as a copy and catches up by itself. If its data went a different way, it is wound back or copied afresh.
- **A server cut off from the others** stops accepting saves, so there are never two main databases.

### What it does not cover

- **Two servers lost at once:** the shop stops, on purpose, until two are back.
- **The whole region lost, or data deleted by mistake:** a deletion is copied to every server at once. Only the off-site dumps help (up to 6 hours old).
- **A server gone for good:** its replacement needs a person ("Replace a server").
- **With only one server left holding data**, saves are still accepted but not doubled; the watcher reports "Safe copy".
- **Redis** copies a moment behind. A background job queued in the last second before a loss can be missed; orders and payments are in PostgreSQL, and the reconcile job re-checks Paystack.
- Traffic between the servers on the private network is not encrypted.

## Tested on the real servers

24 Dec 2026, on the owner's yes. Each server was crashed at once (no clean stop) while a pretend shopper read the shop and saved a basket twice a second through the public address, from one of the other servers.

| What happened | Longest pause, reading | Longest pause, saving | Confirmed baskets kept |
|---|---|---|---|
| Server with the main database crashed and stayed away about 2 minutes; another took over | 26 s | 30 s | 393 of 393 |
| The new main server crashed and restarted at once; it carried on as the main one | 17 s | 19 s | 539 of 539 |
| Third server (a database copy, also the main Redis) crashed and stayed away about 2 minutes | none | 12 s | 462 of 462 |
| After the update to Medusa 2.24.3 (ca288fa): server with the main database crashed and stayed away about 2 minutes; another took over | 25 s | 30 s | 441 of 441 |

- Every server rejoined without help. Afterwards all ten services ran on each, and all three databases held the same baskets (1,628 test baskets after the last test; they are still there).
- A volume backup was fetched back from the off-site bucket and restored into a throwaway database: all 153 tables. Repeated on 24 Dec with an encrypted copy: all 153 tables (4,210 rows) had the same contents as the live database.
- **Found:** the watcher waited 5 minutes after a restart before its first look, and only the main server's watcher speaks, so the third loss was not reported. It now waits 1 minute, and the last test's loss, takeover and return were all in its log.
- **Found:** after a crash `docker logs --since` can stop at the damaged line. Use `docker logs --tail 50`.

**Not covered:** a real loss reported through the alert channel (only a test message was sent, from the first server); the private network cut, or a wiped disk, on the real servers (both only rehearsed, below); a real Paystack payment during a takeover; uploads to a real bucket; heavy traffic; a shopper outside the provider's network.

## Rehearsed on one machine

23 Dec 2026, `ops/cluster/rehearse.sh`: three pretend servers on one machine, the real compose file and Medusa image, and a stand-in load balancer. A pretend shopper read the shop and saved a basket twice a second. The lost server stayed away for 60 seconds (30 for the wiped disk).

| What happened | Longest pause, reading | Longest pause, saving | Confirmed baskets kept |
|---|---|---|---|
| Server with the main database lost its power | 17 s | 17 s | 178 of 178 |
| Another server (a database copy, also the main Redis) lost its power | 1 s | 6 s | 349 of 349 |
| Server with the main database and main Redis cut off from the others | 26 s | 27 s | 499 of 499 |
| Server with the main database lost its power and its whole disk | 26 s | 30 s | 610 of 610 |

- For about 25 seconds after each loss some other tries failed too, until the load balancer stopped using the lost server.
- Baskets were counted on all three servers after each drill. Every server rejoined as a copy without help; the wiped one needed the steps in "Replace a server".
- The cut-off server had stopped its database, so it took no saves.
- The watcher reported the loss, the takeover and the return. It wrote them to its log only; no alert channel was used.

etcd came from Google's registry in the rehearsal and comes from Quay (same version) on the servers.

### Docker alone crashes

24 Dec 2026, after Docker crashed on the staging server and its containers stayed stopped. Three pretend servers, each with its own Docker 28.5.0 and containerd 2.4.3 as on the real ones. Docker was killed while the server itself stayed up, and it started again after 2 seconds.

| Restart setting | Failed tries of the shopper | The server that crashed |
|---|---|---|
| `unless-stopped` (before) | for 10 to 11 s, never longer than 1 s in a row | **All ten services stayed stopped**, also after a normal restart of Docker. They came back only when started by hand |
| `always` (now in the file) | for 5 to 8 s, never longer than 1 s in a row | All ten were running again when first checked, 30 s later, and the database rejoined by itself |

- Both times the crashed server held the main database, and another took over by itself. Alerts went out 12 to 18 seconds after the crash, to a stand-in for the alert channel. With `unless-stopped` a second alert said the server did not answer.
- The first deploy with the changed setting makes all ten services on that server anew, the database included, and keeps the data. On the pretend servers that took 33 s each; the longest pause was 10 s, in saving, on the server with the main database.
- With `always`, a container stopped by hand (also with Stop in Dokploy) starts again when Docker or the server restarts. See "Keep something stopped" under [Everyday](#everyday).
- **Never run `docker buildx history` on these servers.** It crashed Docker on staging.

### All three off at once

25 Dec 2026, on the three pretend servers. They come back without help: in about 22 seconds when all start together, and 25 to 45 seconds after the **second** one when they start apart. One server alone never serves the shop, on purpose: two must agree which database is the main one. While all three are off, nothing on them can send an alert.

### 28 Dec: longer list, real orders, three faults

The version of that day (`80c54d5`) on three pretend servers, `ops/cluster/rehearse.sh`. Alerts went to a stand-in for the owner's phone and arrived.

| What happened | Longest pause, reading | Longest pause, saving | Confirmed baskets kept |
|---|---|---|---|
| Private network cut to the server with the main database | 16 s | 16 s | 396 of 396 |
| Private network cut to a server with a copy | 1 s | 6 s | 563 of 563 |
| Private network cut between **all three** for a minute (after the repair below) | back about 6 s after the network | the same | 153 of 153 |
| Server with the main database lost with its whole disk, then replaced | 26 s | 26 s | 664 of 664 |
| Server with a copy lost with its whole disk, then replaced | 1 s | 1 s | 837 of 837 |
| A dump put back beside the live database, the names changed, and changed back | 25 s each time | 26 s each time | all, except the 54 made in the restored database, given up on purpose |
| **All three disks lost;** new start from one dump file | selling 80 s after the new start | the same | everything in the dump (368 orders) |
| Main database's server lost its power while 50 people browsed and bought | 18 s | 19 s | all 368 confirmed orders of the day found again |
| Private network cut to the main database's server for **ten minutes** | 25 s | 26 s | 4,108 of 4,108; whole again 5 s after the network returned |

**Traffic with orders.** Each person opens a page about every 5 seconds, and one page in ten is a whole purchase with manual Mobile Money. Everything ran on one machine with four cores, so the real servers should do better; that is not measured.

| People at once | Pages, 95% within | Orders placed | Whole purchase, half within | Failed |
|---|---|---|---|---|
| 25 | 0.2 s | 27 in a minute | 1.1 s | 0 |
| 50 | 0.4 s | 55 in a minute | 1.4 s | 0 |
| 100 | 1.5 s | 99 in a minute | 16 s | 0 |
| 50, for ten minutes | 0.5 s | 595 | 3.1 s | 0 |

Purchases get slower as unpaid Mobile Money orders pile up, because the limit of one for each person (CM-045) reads them all: about 600 were waiting at the end of the ten minutes. A normal day has a handful.

Sixty people tried 253 times to buy a product with 40 pieces: exactly 40 orders, and the rest were told that it is sold out.

**Three faults found, all repaired and tried again:**

1. **After a cut between all three, the shop stayed down** until a person restarted the main database's container. PostgreSQL had started while the server's private address was missing, so it listened on `127.0.0.1` only. The watcher even said FIXED, because it asked Patroni and not the database. Now the server lets a program use its private address before it is there (`net.ipv4.ip_nonlocal_bind`, `setup-server.sh`), and the watcher checks that each Medusa can really read the shop's data.
2. **A lost server's half-finished saves stayed locked,** by PostgreSQL's defaults for about 2 hours, so a basket or a product's stock could not be saved by anyone. Now they end after about a minute (measured: 62 s).
3. **An error alert could show what a customer had typed.** Medusa's database errors carry the values being saved, and the alert sent their first 300 characters. Alerts now name only the action, the table and the reason.

After a cut or a restart, an alert may say that a server's `vote` does not answer, and FIXED within half a minute. It rejoins the vote then; nothing is wrong.

### Two Medusa web servers in each container (CM-074), 31 Dec

Three pretend servers on one four-core machine, the image built from the pull request, pretend shoppers buying meanwhile.

| What was tried | Result |
|---|---|
| One of the two is killed | Started again at once; no purchase failed; one alert |
| One of the two hangs | Ended after 60 s and replaced; the other answered meanwhile. Two requests got no answer; one alert |
| A normal stop while 25 people buy | Ended in 0.5 s, exit 0. Through all three events 44 orders of 44, none failed or double |
| The new version, and going back to one, server after server | 0 of 209 reads and 0 of 209 saves failed |
| Timed jobs and events | Only the three workers take them: 24 takers in Redis with workers, 0 with only the six web servers. Orders made meanwhile were handled once, afterwards |
| Main database's server lost, 50 people | Pause 26 s reading and 35 s saving with two; 27 and 32 s with one. All confirmed baskets kept both times. A first try without the 50 people: 28 and 29 s |
| Memory of the `medusa` container (limit 1.5 GB) | at most 830 MB with two, 490 MB with one |
| Database connections (limit 200) | at most 76 seen, all three servers together. Each Medusa opens at most 10, so 90 for all nine, and about 120 for the minute in which a lost server's old ones are still counted |

**Two gaps found and repaired:** the container's health check stayed good while one of two was gone or hanging, so nobody would have been told, and a hanging one would have stayed. All three pretend servers shared four cores, so this rehearsal says nothing about speed on the real ones.

## Volumes

None now: each server keeps its own full copy on its own 50 GB disk, and the copies are the protection. Add one block storage volume **per server** (never one shared) when:

- a disk stays above about 60% full (the watcher warns at 80%), or
- the data should outlive a deleted server, or be moved to a bigger one quickly.

Do it one server at a time, copies first. A volume lives in the same region, so it never replaces the off-site dumps. Pictures belong in a bucket (`S3_*` settings), not on a volume.

## Set-up

1. **Firewall group** (Horizon, Security Groups), before the servers: TCP 22 only from the production Dokploy server, everything from 10.77.0.0/24, nothing else in. The server's own firewall alone is not enough, because ports published by Docker (Dokploy's Traefik on 80 and 443) go round it.
2. **Servers** (owner): three `d2-8`, Ubuntu 24.04, `medusa-private` 10.77.0.0/24 with gateway address 10.77.0.1 and an address pool that starts at 10.77.0.2 (OVHcloud won't put a public address on a load balancer in a subnet without one), one anti-affinity server group (it can't be added later), and `ops/cluster/setup-server.sh` as the customization script. It closes everything public except SSH by key. The key pair is a person's own, so someone can still sign in if Dokploy is down; the script adds Dokploy's key, limited to Dokploy's address. Stay on hourly billing until the drills pass, because monthly billing can't be undone.
3. **Load balancer** (owner), size S, same private network, public address. OVHcloud adds the gateway it needs by itself; the set-up script stops the servers from using it as their way out. Two TCP listeners: 443 to port 8443 and 80 to port 8080 on the three private addresses. Pools use **PROXY v2** and a TCP health check (every 5 s, 3 failures). Without PROXY v2 every shopper appears to come from the load balancer.
4. **Names** (owner): a temporary name for testing, then the real one, as A records to the load balancer. Caddy gets the certificate once the name points there. The name must not contain "staging".
5. **Dokploy:** add the three as remote servers, then one Compose service on each: this repository, Compose path `./ops/compose.cluster.yml`, Autodeploy off, **Isolated Deployments off** (the services use the server's own network), no domain. Dokploy only deploys; the shop keeps running and taking over if it is down.
6. **Environment:** the same on all three except `NODE_NAME` (`node1`, `node2`, `node3`) and `NODE_IP`. Everything in the production list, plus `NODE1_IP`, `NODE2_IP`, `NODE3_IP`, `PRIVATE_NET=10.77.0.0/24`, `CLUSTER_PASSWORD` (`openssl rand -hex 32`), `SHOP_DOMAIN`, and the `S3_*` settings before anyone uploads a picture in Admin. The owner types every key.
7. **Fetch every image on every server first**, which shows a refusing registry early. Then **deploy all three within a few minutes**: the first start needs two of them to vote.
8. **Data:** stop the old Medusa and dump its database. On **all three** new servers stop `medusa` and `medusa-worker`, so nothing holds locks or writes during the restore. From one server's `backup` container: `pg_restore -h 127.0.0.1 -p 5000 -U medusa -d cetech_medusa --clean --if-exists --no-owner --single-transaction <file>`. Port 5000 is always the main database. This is for the first set-up only. Once the shop has orders, restore beside the live database instead ([steps](DEPLOYMENT-AND-INFRASTRUCTURE.md#backups-and-restore), with this address and port). Compare the row counts with the old database, then start both services on all three.
9. **Off-site:** a Dokploy volume backup of each server's `backups` volume.
10. **Drills on the real servers**, before the go/no-go: power off each one in turn from the OVHcloud console, for at least two minutes. Record the pause, the alert, the rejoin and the row counts.

Until the switch, the new servers hold the Paystack **test** key and no `BRIDGE_WEBHOOK_URL`.

## Everyday

- **See who is in charge** (`postgres` container of any server): `patronictl -c /tmp/patroni.yml list`
- **More shoppers at once:** `MEDUSA_PROCESSES` (CM-074) says how many Medusa web servers run in the `medusa` container. 2 fits its memory limit; for 3, raise `mem_limit` by 700 MB first. One that crashes, or hangs for a minute, is replaced by itself. The log says "A Medusa process ended", and the owner gets an alert, at most one an hour from each server.
- **Update Medusa:** deploy one server, wait until its `medusa` is healthy, then the next. Deploy the one holding the main database last. A deploy only restarts services whose image or settings changed, so after a change to a file under `ops/cluster/`, restart the service that reads it (`watch`, `caddy`, `haproxy`). Check the version with `git rev-parse HEAD` in the service's code folder: `/release` names the commit on staging only.
- **Keep something stopped** (step 8 of the set-up, or a server that must stay out): on that server, `docker stop <container>`, then `docker update --restart=no <container>`. It then stays stopped when Docker or the server restarts. A Deploy starts it again, so don't deploy meanwhile. Afterwards: `docker update --restart=always <container>` and `docker start <container>`. While a whole server is out, a second loss stops the shop.
- **Move the main database on purpose:** `patronictl -c /tmp/patroni.yml switchover`
- **Alerts** (`watch` service, to `ALERT_WEBHOOK_URL`): a server or part missing, TAKEN OVER, a copy stopped or behind, no second copy confirming saves, disk, dumps, and FIXED. Treat a missing server as work for the same day: until it is back, a second loss stops the shop.

## Limits for robots

Caddy counts what each internet address asks in a minute (CM-062). Above the limit the answer is 429 with `Retry-After`, and Medusa is not asked at all. The numbers are in [the Caddyfile](../../ops/cluster/caddy/Caddyfile).

| What | A minute, for one address | Not counted |
|---|---|---|
| Staff sign-in and password reset (`/auth/user/...`) | 20 | |
| Payment messages (`/hooks/...`) | 60 | Paystack's three addresses |
| Everything together | 3,000 | Paystack's, and `NO_LIMIT_ADDRESSES` |

- **Each server counts for itself.** The load balancer spreads connections over three, so an address may reach up to three times as much.
- **The shops' servers ask for all their customers from one address.** 3,000 a minute on each server is about what 80 shoppers cause, and three servers together about 250 (3 requests for each page, one page every 5 seconds). So the shops work without being listed. List their addresses, and the Bridge's, in `NO_LIMIT_ADDRESSES` all the same.
- **Is somebody stopped?** In the `caddy` service's log, look for `rate limit exceeded`: it names the limit and the address. If it is one of ours, add the address and deploy the servers one after the other.
- **What they don't stop:** many robots from many addresses, and floods of the shops' own websites, which have limits of their own.

## Replace a server

When a server or its disk is gone for good (node3 in this example):

1. Create the new server like the others, in the same server group, on the same private network. If its private address differs, change `NODE3_IP` on all three.
2. In the `etcd` container of a healthy server: `etcdctl --endpoints=http://$NODE_IP:2379 member list`, then `member remove <node3's id>`, then `member add node3 --peer-urls=http://<node3's address>:2380`.
3. Deploy node3 with `ETCD_STATE=existing`. The database and Redis copy themselves from the main ones. Wait for `streaming` in `patronictl list`.
4. Remove `ETCD_STATE` again.

It needs nothing from the lost disk. The replaced server's own dumps start again from now; the older ones are on the other two and off the servers.

## Restore the database

For data deleted or damaged by mistake, which every copy then has too. `ops/cluster/restore.sh` does it from a **server's** terminal, in `/etc/dokploy/compose/<service>/code`. It never writes into the database in use. **`swap` needs the owner's word,** because everything saved after the dump disappears from the shop.

1. Pause sales (R0 in the [rollback plan](GO-NO-GO-AND-ROLLBACK.md#rollback-plan)) and have the Bridge's connection stopped. Restart the `backup` container on the main database's server, which makes a dump of the damaged state too.
2. `ops/cluster/restore.sh list` shows the server that holds the main database (Leader) and the dumps. Do the next steps there.
3. `ops/cluster/restore.sh load <file>`: reads the file to the end, copies it into a new database and shows both side by side. The shop keeps running. A dump from the off-site bucket goes into the `backup` container's `/backups` first (`docker cp`).
4. Compare. Is the thing that was lost there? Is the newest order the one you expect? If not, stop here: nothing has changed. To try another dump, `drop database cetech_medusa_restore` first.
5. `ops/cluster/restore.sh stop` on **all three** servers, wait a minute, then `swap` on the main one, then `start` on all three. The shop is away for about half a minute plus your walking between terminals.
6. Before opening sales, work through what the dump does not know: orders paid since (Paystack, ERPNext), refunds, cancelled orders, confirmed Mobile Money, revoked keys and staff accounts.

**Going back** is `stop` on all three, `back`, `start`. Orders made in the restored database are then no longer in the shop, so decide before sales open. The database from before stays as `cetech_medusa_before` until the owner says it may go; a second restore is refused while it is there.

If `load` fails, nothing is kept and the reason is in a file on that server. It can hold a customer's details: don't paste it anywhere.

**Everything is lost:** set up three servers ([Set-up](#set-up), steps 1 to 7) with the same settings, then follow these steps with the newest off-site dump. The certificate is made again by itself once the name points to the new load balancer. Settings and keys are not in a dump; the owner keeps them.

## Still to try on the real servers

Each needs the owner's yes. All are safe only while no customer can buy, so before the opening. Start with a fresh dump that was read back, all three servers healthy, and the outside check running; do one at a time, and stop at the first surprise.

| Test | How | Passed when |
|---|---|---|
| Private network cut, main database's server | In its terminal: `ops/cluster/cut-network.sh 120`. It mends itself after 120 seconds, also when the terminal closes (tried on the pretend servers) | Another server takes over in about 30 s, alerts for the loss and the return arrive on the phone, all baskets are kept |
| Private network cut, all three | The same on each, within a few seconds | The shop is back by itself within a minute of the end |
| Wiped disk | On a server with a copy: `docker compose down`, remove its `etcd`, `postgres`, `redis` and `sentinel` volumes (**never `backups`**), then [Replace a server](#replace-a-server) from step 2 | `streaming` again, baskets the same on all three |
| Restore | The steps above with the newest dump, then going back at once | Counts equal; time from `stop` to selling again written down |
| Traffic, reading only | When the first products are on sale: 10, 25, then 50 pretend people. Not in the minutes 25 to 60 of 00, 06, 12 and 18 h UTC | 95% of pages within 3 s and under 1% failures; stop at once if not |

**Servers set up before 28 Dec 2026** need the first repair once, in each server's terminal, without a restart: `echo net.ipv4.ip_nonlocal_bind=1 > /etc/sysctl.d/91-cetech.conf && sysctl -p /etc/sysctl.d/91-cetech.conf`. The other two come with the next deploy, which makes each `postgres` container anew.

## Growing

`d2` is OVHcloud's entry range with shared power. Move to a bigger type one server at a time (resizing stops that server, and the other two carry on); a type can only be changed to one with an equal or larger disk.
