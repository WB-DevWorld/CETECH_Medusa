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
- **Update Medusa:** deploy one server, wait until its `medusa` is healthy, then the next. Deploy the one holding the main database last. A deploy only restarts services whose image or settings changed, so after a change to a file under `ops/cluster/`, restart the service that reads it (`watch`, `caddy`, `haproxy`). Check the version with `git rev-parse HEAD` in the service's code folder: `/release` names the commit on staging only.
- **Keep something stopped** (step 8 of the set-up, or a server that must stay out): on that server, `docker stop <container>`, then `docker update --restart=no <container>`. It then stays stopped when Docker or the server restarts. A Deploy starts it again, so don't deploy meanwhile. Afterwards: `docker update --restart=always <container>` and `docker start <container>`. While a whole server is out, a second loss stops the shop.
- **Move the main database on purpose:** `patronictl -c /tmp/patroni.yml switchover`
- **Alerts** (`watch` service, to `ALERT_WEBHOOK_URL`): a server or part missing, TAKEN OVER, a copy stopped or behind, no second copy confirming saves, disk, dumps, and FIXED. Treat a missing server as work for the same day: until it is back, a second loss stops the shop.

## Replace a server

When a server or its disk is gone for good (node3 in this example):

1. Create the new server like the others, in the same server group, on the same private network. If its private address differs, change `NODE3_IP` on all three.
2. In the `etcd` container of a healthy server: `etcdctl --endpoints=http://$NODE_IP:2379 member list`, then `member remove <node3's id>`, then `member add node3 --peer-urls=http://<node3's address>:2380`.
3. Deploy node3 with `ETCD_STATE=existing`. The database and Redis copy themselves from the main ones. Wait for `streaming` in `patronictl list`.
4. Remove `ETCD_STATE` again.

## Growing

`d2` is OVHcloud's entry range with shared power. Move to a bigger type one server at a time (resizing stops that server, and the other two carry on); a type can only be changed to one with an equal or larger disk.
