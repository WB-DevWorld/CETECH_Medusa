#!/bin/bash
# Rehearses the three-server set-up on one machine with Docker: three pretend servers, each with its
# own address, run the real ops/compose.cluster.yml behind a stand-in for the OVHcloud load balancer.
# A pretend shopper (rehearse-probe.mjs) reads and saves baskets all the time through it.
#   up | seed | status | down
#   drill lose-main | lose-copy        a server loses its power (AWAY=60 seconds)
#   drill cut-main | cut-copy | cut-all    the private network is cut to one server, or between all three
#       (CUT=address: the server also loses its private address, as when it starts without the network)
#   drill wipe | wipe-copy             a server loses its power and its whole disk, and is replaced
#   drill restore                      a dump goes back into a new database, as restore.sh does it
#   drill all-lost                     all three disks are lost: a new start from one dump file
#   load <people> <seconds> [scarce]   many shoppers at once (rehearse-load.mjs)
# Test data only: `down` deletes the rehearsal's own containers and volumes (all named cxr*).
# Images: `docker compose build` first, or have cetech-{medusa,postgres,caddy}:$RELEASE_TAG ready.
set -euo pipefail
cd "$(dirname "$0")/.."
export RELEASE_TAG="${RELEASE_TAG:-latest}"
NET=cxr SUB=172.31.77
STATE="${REHEARSAL_DIR:-/tmp/cxr}"; mkdir -p "$STATE"
[ -f "$STATE/env" ] || { rnd() { openssl rand -hex 32; }; cat > "$STATE/env" <<X
NODE1_IP=$SUB.11
NODE2_IP=$SUB.12
NODE3_IP=$SUB.13
PRIVATE_NET=$SUB.0/24
CLUSTER_PASSWORD=$(rnd)
POSTGRES_PASSWORD=$(rnd)
JWT_SECRET=$(rnd)
COOKIE_SECRET=$(rnd)
SHOP_DOMAIN=shop.example.com
CADDY_EXTRA=local_certs
MEDUSA_BACKEND_URL=https://shop.example.com
STORE_CORS=https://example.com
ADMIN_CORS=https://shop.example.com
AUTH_CORS=https://shop.example.com
PAYSTACK_SECRET_KEY=sk_test_rehearsal
PAYSTACK_ALLOW_TEST_KEY=true
PAYSTACK_CALLBACK_URL=https://example.com/return
MOMO_ACCOUNT_NAME=Rehearsal
MOMO_ACCOUNT_NUMBER=0200000000
DISK_MIN_FREE_PERCENT=1
ALERT_WEBHOOK_URL=http://$SUB.20:8000/
X
}
compose() { n=$1; shift; NODE_NAME=node$n NODE_IP=$SUB.1$n NODE_NETWORK=container:cxr-server$n docker compose -p cxr$n --env-file "$STATE/env" -f compose.cluster.yml "$@"; }
password() { grep ^CLUSTER_PASSWORD "$STATE/env" | cut -d= -f2; }
members() { for n in 1 2 3; do docker exec "cxr$n-postgres-1" patronictl -c /tmp/patroni.yml list -f json 2>/dev/null && return; done; echo '[]'; }
main() { members | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log((JSON.parse(s).find(m=>m.Role==="Leader")||{Member:"node0"}).Member.slice(4)))'; }
status() { members | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const m of JSON.parse(s))console.log("  database",m.Member,m.Role,m.State,"timeline",m.TL)})'
  for n in 1 2 3; do echo "  redis node$n $(docker exec "cxr$n-redis-1" redis-cli --no-auth-warning -a "$(password)" INFO replication 2>/dev/null | tr -d '\r' | grep -E '^(role|master_link_status|connected_slaves)' | tr '\n' ' ' || echo down)"; done; }
# Wait until all three are back: one main, two copies following, at least one of them confirming each save.
whole() { local t=$SECONDS; until members | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const m=JSON.parse(s||"[]");process.exit(m.length===3&&m.filter(x=>x.State==="streaming").length===2&&m.some(x=>/^(Sync|Quorum) Standby$/.test(x.Role))?0:1)})'; do
    [ $((SECONDS-t)) -gt 300 ] && { echo "NOT whole after 300 s"; status; return 1; }; sleep 1; done; echo "whole again after $((SECONDS-t)) s"; }
unplug() { docker network disconnect -f $NET "cxr-server$1"; }
cable() { # the pretend server's network cable, pulled out or put back; the server keeps its address
  local i; i=$(docker exec "cxr-server$1" sh -c 'cat /sys/class/net/eth*/iflink')
  docker run --rm --network host --cap-add NET_ADMIN busybox sh -c "ip link set \$(basename \$(dirname \$(grep -lx $i /sys/class/net/*/ifindex))) $2"; }
cut_off() { if [ "${CUT:-}" = address ]; then unplug "$1"; else cable "$1" down; fi; }
mend() { if [ "${CUT:-}" = address ]; then plug "$1"; else cable "$1" up; fi; }
plug() { docker network connect --ip "$SUB.1$1" $NET "cxr-server$1"; }
power_off() { unplug "$1"; docker ps -q --filter "label=com.docker.compose.project=cxr$1" | xargs -r docker kill >/dev/null; docker kill "cxr-server$1" >/dev/null; }
power_on() { docker start "cxr-server$1" >/dev/null; plug "$1" 2>/dev/null || true; docker ps -aq --filter "label=com.docker.compose.project=cxr$1" | xargs -r docker start >/dev/null; }
probe() { docker exec cxr-probe node /ops/rehearse-probe.mjs "$@"; }
all_kept() { # every basket the shop confirmed is in every copy of the database
  touch "$STATE/aside"; probe ids | grep -vxFf "$STATE/aside" > "$STATE/ids" || true; total=$(wc -l < "$STATE/ids")
  for n in 1 2 3; do
    have=$(sed "s/.*/('&')/" "$STATE/ids" | paste -sd, | { read -r v; echo "with want(id) as (values $v) select count(*) from want join cart using (id)"; } | docker exec -i "cxr$n-postgres-1" psql -h /tmp -U postgres -d cetech_medusa -At)
    echo "  node$n holds $have of $total confirmed baskets"; [ "$have" = "$total" ] || return 1
  done; }

says() { docker exec "cxr$1-postgres-1" psql -h /tmp -U postgres -Atc 'select case when pg_is_in_recovery() then $$a copy, refuses saves$$ else $$STILL MAIN$$ end' 2>&1 | tail -1; }
tool() { n=$1; shift; PROJECT=cxr$n ERRORS="$STATE/restore-errors.log" cluster/restore.sh "$@"; }
ids_in() { docker exec "cxr$1-postgres-1" psql -h /tmp -U postgres -d "$2" -Atc 'select id from cart' | sort; }
orders() { docker exec "cxr$1-postgres-1" psql -h /tmp -U postgres -d cetech_medusa -Atc 'select count(*) from cart'; }
# A fresh dump, more baskets after it, then the dump goes back and forth. Only the baskets made after
# the dump may be missing from the restored database, and none from the one that comes back.
restore() { local f a b; docker restart "cxr$1-backup-1" >/dev/null; sleep 20; f=$(docker exec "cxr$1-backup-1" sh -c 'ls -t /backups/*.dump | head -1')
  sleep 20; tool "$1" load "$f"
  for n in 1 2 3; do tool $n stop & done; wait; sleep 10; b=$(orders "$1"); tool "$1" swap; for n in 1 2 3; do tool $n start & done; wait
  serving; a=$(orders "$1"); echo "  baskets: $b before, $a after the restore and the first new saves"; sleep 20
  for n in 1 2 3; do tool $n stop & done; wait; sleep 10
  # Going back gives up what was saved in the restored database meanwhile. That is expected, so set it aside.
  comm -13 <(ids_in "$1" cetech_medusa_before) <(ids_in "$1" cetech_medusa) >> "$STATE/aside"; echo "  given up by going back: $(comm -13 <(ids_in "$1" cetech_medusa_before) <(ids_in "$1" cetech_medusa) | wc -l) baskets"
  tool "$1" back; for n in 1 2 3; do tool $n start & done; wait; serving
  echo "  baskets: $(orders "$1") after going back"; docker exec "cxr$1-postgres-1" psql -h /tmp -U postgres -Atc 'drop database cetech_medusa_restore'; }

serving() { local t=$SECONDS; until probe answers; do [ $((SECONDS-t)) -gt 300 ] && { echo "THE SHOP DOES NOT ANSWER after 300 s"; return 1; }; sleep 1; done; echo "the shop answers"; }
# Only a dump file is left. New servers start empty, then the dump goes in the same way as any restore.
all_lost() { local f b m; docker restart "cxr$1-backup-1" >/dev/null; sleep 15; f=$(docker exec "cxr$1-backup-1" sh -c 'ls -t /backups/*.dump | head -1')
  docker cp "cxr$1-backup-1:$f" "$STATE/last.dump" >/dev/null; sleep 5; for n in 1 2 3; do compose $n down -v >/dev/null 2>&1 & done; wait; t0=$SECONDS
  for n in 1 2 3; do compose $n up -d --no-build >/dev/null 2>&1 & done; wait; whole; m=$(main); echo "  empty shop running after $((SECONDS-t0)) s"
  docker cp "$STATE/last.dump" "cxr$m-backup-1:/backups/offsite.dump" >/dev/null; tool "$m" load offsite.dump; b=$(ids_in "$m" cetech_medusa_restore | wc -l)
  for n in 1 2 3; do tool $n stop & done; wait; sleep 10; tool "$m" swap; for n in 1 2 3; do tool $n start & done; wait; serving
  echo "  the shop sells again $((SECONDS-t0)) s after the new start began, with the $b baskets of the dump"; comm -23 <(probe ids | sort) <(ids_in "$m" cetech_medusa) > "$STATE/after"; cat "$STATE/after" >> "$STATE/aside"; echo "  saved after the dump, so lost with the disks: $(wc -l < "$STATE/after") baskets"; }

AWAY="${AWAY:-60}"
case "${1:-}" in
up)
  docker network inspect $NET >/dev/null 2>&1 || docker network create --subnet $SUB.0/24 $NET >/dev/null
  for n in 1 2 3; do docker run -d --name "cxr-server$n" --network $NET --ip "$SUB.1$n" --sysctl net.ipv4.ip_nonlocal_bind="${NONLOCAL:-1}" busybox sleep infinity >/dev/null; done
  { echo 'defaults'; echo ' mode tcp'; echo ' timeout connect 3s'; echo ' timeout client 60s'; echo ' timeout server 60s'
    for p in 80:8080 443:8443; do echo "listen p${p%:*}"; echo " bind :${p%:*}"; echo " balance roundrobin"
      for n in 1 2 3; do echo " server s$n $SUB.1$n:${p#*:} send-proxy-v2 check inter 5s fall 3 rise 2 on-marked-down shutdown-sessions"; done; done; } > "$STATE/lb.cfg"
  docker run -d --name cxr-lb --network $NET --ip $SUB.10 -v "$STATE/lb.cfg:/usr/local/etc/haproxy/haproxy.cfg:ro" -u root haproxy:3.2-bookworm >/dev/null
  docker run -d --name cxr-probe --network $NET -v "$PWD/cluster:/ops:ro" node:24-bookworm-slim sleep infinity >/dev/null
  # ip_nonlocal_bind above: as setup-server.sh sets it. Stand-in for the owner's phone: keeps every alert, with its time.
  docker run -d --name cxr-phone --network $NET --ip $SUB.20 node:24-bookworm-slim node -e '
    require("http").createServer((q,r)=>{let b="";q.on("data",d=>b+=d).on("end",()=>{console.log(new Date().toISOString().slice(11,19),b.replaceAll("\\n"," | "));r.end("ok")})}).listen(8000)' >/dev/null
  for n in 1 2 3; do compose $n up -d --no-build --quiet-pull & done; wait; whole; status ;;
seed)
  docker cp cluster/rehearse-products.js cxr1-medusa-1:/srv/.medusa/server/rehearse-products.js >/dev/null
  for s in ./src/scripts/seed.js ./rehearse-products.js; do docker exec cxr1-medusa-1 /srv/node_modules/.bin/medusa exec $s >> "$STATE/seed.log" 2>&1 || { tail -20 "$STATE/seed.log"; exit 1; }; done
  key=$(docker exec "cxr$(main)-postgres-1" psql -h /tmp -U postgres -d cetech_medusa -Atc "select token from api_key where type='publishable' and revoked_at is null order by title desc limit 1"); echo "$key" > "$STATE/key"
  docker exec -d cxr-probe sh -c "node /ops/rehearse-probe.mjs run $SUB.10 shop.example.com $key > /tmp/probe.log 2>&1"; sleep 5; probe outages ;;
drill)
  m=$(main); case "$2" in *-copy) t=$(( m % 3 + 1 )) ;; *) t=$m ;; esac
  since=$(date -u +%FT%TZ); probe mark; echo "== $2: node$t (main database: node$m)"
  case "$2" in
    lose-*) power_off "$t"; sleep "$AWAY"; status; power_on "$t" ;;
    cut-all) for n in 1 2 3; do cut_off $n; done; sleep "$AWAY"
      for n in 1 2 3; do echo "  node$n says: $(says $n)"; done; for n in 1 2 3; do mend $n; done ;;
    cut-*) cut_off "$t"; sleep "$AWAY"; echo "  cut-off server says: $(says "$t")"; status; mend "$t" ;;
    wipe*) power_off "$t"; sleep 30; compose "$t" down -v >/dev/null 2>&1; docker start "cxr-server$t" >/dev/null; plug "$t" 2>/dev/null || true
      o=$(( t % 3 + 1 ))
      E="docker exec cxr$o-etcd-1 etcdctl --endpoints=http://$SUB.1$o:2379"
      old=$($E member list | grep "node$t," | cut -d, -f1); $E member remove "$old"; $E member add "node$t" "--peer-urls=http://$SUB.1$t:2380" >/dev/null
      ETCD_STATE=existing compose "$t" up -d --no-build >/dev/null 2>&1 ;;
    restore) restore "$t" ;;
    all-lost) all_lost "$t" ;;
    *) echo "no such drill"; exit 1 ;;
  esac
  whole; serving; sleep 25; status; probe outages; echo "  alerts:"; docker logs --since "$since" cxr-phone 2>&1 | sed 's/^/    /' | cut -c1-400
  all_kept ;;
load) docker cp cluster/rehearse-load.mjs cxr-probe:/tmp/load.mjs >/dev/null; docker exec cxr-probe node /tmp/load.mjs $SUB.10 shop.example.com "$(cat "$STATE/key")" "$2" "$3" "${4:-}" ;;
status) status; probe outages ;;
down) for n in 1 2 3; do compose $n down -v 2>/dev/null || true; done; docker rm -f cxr-server1 cxr-server2 cxr-server3 cxr-lb cxr-probe cxr-phone 2>/dev/null; docker network rm $NET; rm -rf "$STATE" ;;
*) sed -n 2,15p "$0"; exit 1 ;;
esac
