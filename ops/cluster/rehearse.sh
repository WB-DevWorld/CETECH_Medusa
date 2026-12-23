#!/bin/bash
# Rehearses the three-server set-up on one machine with Docker: three pretend servers, each with its
# own address, run the real ops/compose.cluster.yml behind a stand-in for the OVHcloud load balancer.
# A pretend shopper (rehearse-probe.mjs) reads and saves baskets all the time through it.
#   up | seed | drill lose-main | drill lose-copy | drill cut-main | drill wipe | status | down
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
plug() { docker network connect --ip "$SUB.1$1" $NET "cxr-server$1"; }
power_off() { unplug "$1"; docker ps -q --filter "label=com.docker.compose.project=cxr$1" | xargs -r docker kill >/dev/null; docker kill "cxr-server$1" >/dev/null; }
power_on() { docker start "cxr-server$1" >/dev/null; plug "$1" 2>/dev/null || true; docker ps -aq --filter "label=com.docker.compose.project=cxr$1" | xargs -r docker start >/dev/null; }
probe() { docker exec cxr-probe node /ops/rehearse-probe.mjs "$@"; }
all_kept() { # every basket the shop confirmed is in every copy of the database
  probe ids > "$STATE/ids"; total=$(wc -l < "$STATE/ids")
  for n in 1 2 3; do
    have=$(sed "s/.*/('&')/" "$STATE/ids" | paste -sd, | { read -r v; echo "with want(id) as (values $v) select count(*) from want join cart using (id)"; } | docker exec -i "cxr$n-postgres-1" psql -h /tmp -U postgres -d cetech_medusa -At)
    echo "  node$n holds $have of $total confirmed baskets"; [ "$have" = "$total" ] || return 1
  done; }

case "${1:-}" in
up)
  docker network inspect $NET >/dev/null 2>&1 || docker network create --subnet $SUB.0/24 $NET >/dev/null
  for n in 1 2 3; do docker run -d --name "cxr-server$n" --network $NET --ip "$SUB.1$n" busybox sleep infinity >/dev/null; done
  { echo 'defaults'; echo ' mode tcp'; echo ' timeout connect 3s'; echo ' timeout client 60s'; echo ' timeout server 60s'
    for p in 80:8080 443:8443; do echo "listen p${p%:*}"; echo " bind :${p%:*}"; echo " balance roundrobin"
      for n in 1 2 3; do echo " server s$n $SUB.1$n:${p#*:} send-proxy-v2 check inter 5s fall 3 rise 2 on-marked-down shutdown-sessions"; done; done; } > "$STATE/lb.cfg"
  docker run -d --name cxr-lb --network $NET --ip $SUB.10 -v "$STATE/lb.cfg:/usr/local/etc/haproxy/haproxy.cfg:ro" -u root haproxy:3.2-bookworm >/dev/null
  docker run -d --name cxr-probe --network $NET -v "$PWD/cluster:/ops:ro" node:24-bookworm-slim sleep infinity >/dev/null
  for n in 1 2 3; do compose $n up -d --no-build --quiet-pull & done; wait; whole; status ;;
seed)
  docker exec cxr1-medusa-1 /srv/node_modules/.bin/medusa exec ./src/scripts/seed.js > "$STATE/seed.log" 2>&1 || { tail -20 "$STATE/seed.log"; exit 1; }
  key=$(docker exec "cxr$(main)-postgres-1" psql -h /tmp -U postgres -d cetech_medusa -Atc "select token from api_key where type='publishable' and revoked_at is null order by title desc limit 1")
  docker exec -d cxr-probe sh -c "node /ops/rehearse-probe.mjs run $SUB.10 shop.example.com $key > /tmp/probe.log 2>&1"; sleep 5; probe outages ;;
drill)
  m=$(main); case "$2" in lose-copy) t=$(( m % 3 + 1 )) ;; *) t=$m ;; esac
  probe mark; echo "== $2: node$t (main database: node$m)"
  case "$2" in
    lose-*) power_off "$t"; sleep 60; status; power_on "$t" ;;
    cut-main) unplug "$t"; sleep 60
      echo "  cut-off server says: $(docker exec "cxr$t-postgres-1" psql -h /tmp -U postgres -Atc 'select case when pg_is_in_recovery() then $$copy, refuses saves$$ else $$STILL MAIN$$ end' 2>&1 | tail -1)"
      status; plug "$t" ;;
    wipe) power_off "$t"; sleep 30; compose "$t" down -v >/dev/null 2>&1; docker start "cxr-server$t" >/dev/null; plug "$t" 2>/dev/null || true
      o=$(( t % 3 + 1 ))
      E="docker exec cxr$o-etcd-1 etcdctl --endpoints=http://$SUB.1$o:2379"
      old=$($E member list | grep "node$t," | cut -d, -f1); $E member remove "$old"; $E member add "node$t" "--peer-urls=http://$SUB.1$t:2380" >/dev/null
      ETCD_STATE=existing compose "$t" up -d --no-build >/dev/null 2>&1 ;;
  esac
  whole; sleep 25; status; probe outages; all_kept ;;
status) status; probe outages ;;
down) for n in 1 2 3; do compose $n down -v 2>/dev/null || true; done; docker rm -f cxr-server1 cxr-server2 cxr-server3 cxr-lb cxr-probe 2>/dev/null; docker network rm $NET; rm -rf "$STATE" ;;
*) sed -n 2,8p "$0"; exit 1 ;;
esac
