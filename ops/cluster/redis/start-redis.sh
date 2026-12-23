#!/bin/sh
# Starts Redis as whatever at least two sentinels agree it is now: the main copy, or a copy of it. A
# server that comes back therefore never starts as a second main copy with old data. With no
# agreement it waits, because then a majority of the servers is missing.
set -eu
main_from() {
  timeout 3 redis-cli -h "$1" -p 26379 --no-auth-warning -a "$CLUSTER_PASSWORD" SENTINEL get-master-addr-by-name medusa 2>/dev/null | sed -n 1p
}
while :; do
  main=$(for ip in "$NODE1_IP" "$NODE2_IP" "$NODE3_IP"; do main_from "$ip"; done | grep -E '^[0-9.]+$' | sort | uniq -c | awk '$1 >= 2 {print $2}')
  [ -n "$main" ] && break
  echo "redis: waiting for two sentinels to agree on the main copy"
  sleep 2
done
echo "redis: the main copy is $main"
set -- redis-server --bind "$NODE_IP" 127.0.0.1 --port 6379 --dir /data --appendonly yes \
  --maxmemory 400mb --maxmemory-policy noeviction --requirepass "$CLUSTER_PASSWORD" --masterauth "$CLUSTER_PASSWORD" \
  --replica-announce-ip "$NODE_IP" --repl-timeout 15 --repl-ping-replica-period 3 \
  --min-replicas-to-write 1 --min-replicas-max-lag 10
[ "$main" = "$NODE_IP" ] || set -- "$@" --replicaof "$main" 6379
exec "$@"
