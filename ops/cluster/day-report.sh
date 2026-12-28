#!/bin/bash
# One look at the shop and this server for the last 24 hours (HOURS=…). Reads only, and shows numbers,
# never a customer's name, email, phone or address. Run it in a SERVER's terminal, on each of the three;
# the shop's numbers are the same on all. What to do with them: docs/handover/MONITORING.md, "The first week".
set -uo pipefail
PROJECT="${PROJECT:-}" HOURS="${HOURS:-24}"
case "$HOURS" in *[!0-9]*|"") echo "HOURS must be a number"; exit 1 ;; esac
c() { docker ps -aq ${PROJECT:+--filter "label=com.docker.compose.project=$PROJECT"} --filter "label=com.docker.compose.service=$1" | head -1; }
sql() { docker exec -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000' "$(c postgres)" psql -h /tmp -U postgres -d cetech_medusa -At -F ' ' -c "$1" 2>/dev/null || echo "could not be read"; }
row() { printf '  %-46s %s\n' "$1" "$2"; }
recent="> now() - interval '$HOURS hours'"
echo "== $(hostname), $(date -u '+%F %H:%M') UTC, last $HOURS hours"
echo "Servers"
docker exec "$(c postgres)" patronictl -c /tmp/patroni.yml list -f tsv 2>/dev/null | awk -F'\t' 'NR>1{printf "  database %s: %s, %s\n",$2,$4,$5}'
for s in etcd postgres redis sentinel haproxy medusa medusa-worker caddy backup watch; do
  read -r state health restarts <<<"$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}} {{.RestartCount}}' "$(c $s)" 2>/dev/null || echo missing - 0)"
  { [ "$state" = running ] && [ "$health" != unhealthy ] && [ "$restarts" = 0 ]; } || row "$s" "LOOK: $state $health, restarted $restarts times"
done
row "disk used" "$(docker exec "$(c postgres)" df -P /data | awk 'NR==2{print $5}')"
row "newest dump here, hours old" "$(docker exec "$(c backup)" sh -c 'f=$(ls -t /backups/*.dump 2>/dev/null | head -1); [ -n "$f" ] && echo $(( ($(date +%s) - $(stat -c %Y "$f")) / 3600 )) || echo NONE')"
row "alerts written by this server" "$(docker logs --since "${HOURS}h" "$(c watch)" 2>&1 | grep -cE '^(FAILING|TAKEN OVER)')"
row "alerts that did not get through" "$(docker logs --since "${HOURS}h" "$(c watch)" 2>&1 | grep -cE 'alert channel (answered|\()|could not reach the alert')"
row "server errors logged by Medusa here" "$(for s in medusa medusa-worker; do docker logs --since "${HOURS}h" "$(c $s)" 2>&1; done | grep -c '"level":"error"')"
echo "Orders"
row "placed / cancelled" "$(sql "select count(*)||' / '||count(*) filter (where status='canceled') from \"order\" where created_at $recent")"
while read -r p a b; do [ -n "$p" ] && row "$p: started / money received" "$a / $b"; done <<<"$(sql "select replace(provider_id,'pp_',''), count(*), count(*) filter (where captured_at is not null) from payment where created_at $recent group by 1 order by 1")"
row "baskets started / that became an order" "$(sql "select count(*)||' / '||count(completed_at) from cart where created_at $recent")"
echo "Must be 0, or someone acts today"
# A minute's grace after Paystack or staff, and an hour for staff to look at a Mobile Money payment.
row "money received, but no order" "$(sql "select count(*) from payment p where p.captured_at < now() - interval '20 minutes' and p.captured_at $recent and p.deleted_at is null and not exists (select 1 from order_payment_collection o where o.payment_collection_id=p.payment_collection_id and o.deleted_at is null)")"
row "Mobile Money sent, waiting over an hour" "$(sql "select count(*) from momo_payment where status='submitted' and submitted_at < now() - interval '1 hour' and deleted_at is null")"
row "Mobile Money past its time, not cancelled" "$(sql "select count(*) from momo_payment where status='awaiting_payment' and expires_at < now() - interval '10 minutes' and deleted_at is null")"
row "products with more held than in stock" "$(sql "select count(*) from inventory_level where reserved_quantity > stocked_quantity and deleted_at is null")"
row "stock held without a matching reservation" "$(sql "select count(*) from inventory_level l where deleted_at is null and reserved_quantity <> (select coalesce(sum(quantity),0) from reservation_item r where r.inventory_item_id=l.inventory_item_id and r.location_id=l.location_id and r.deleted_at is null)")"
row "saves waiting over a minute for a lock" "$(sql "select count(*) from pg_stat_activity where wait_event_type='Lock' and now()-query_start > interval '1 minute'")"
