#!/bin/bash
# Puts a database dump back on the three production servers, without ever writing into the database in
# use: the dump goes into a new database beside it, and at the end the two change names. Going back is
# the same change again. Steps and rules: docs/handover/PRODUCTION-CLUSTER.md, "Restore the database".
# Run it in a SERVER's terminal (not a container's). Only with the owner's word for `swap`.
#   list          on any server: who holds the main database, and the dumps on this server
#   load <file>   on the main database's server: copy a dump into the new database and compare the two
#   stop | start  on every server: Medusa and its worker, and they stay stopped when the server restarts
#   swap          on the main database's server, with Medusa stopped on all three: use the restored one
#   back          the same, the other way: use the database from before the restore again
#   status        both databases, side by side
# Error lines can hold a customer's details, so they go to a file on this server, never to the screen.
set -euo pipefail
PROJECT="${PROJECT:-}" LIVE=cetech_medusa NEW=cetech_medusa_restore OLD=cetech_medusa_before
ERRORS="${ERRORS:-/root/restore-errors.log}"
die() { echo "STOP: $*" >&2; exit 1; }
c() { # this server's container of a service, also when it is stopped
  local id; id=$(docker ps -aq ${PROJECT:+--filter "label=com.docker.compose.project=$PROJECT"} --filter "label=com.docker.compose.service=$1")
  [ "$(wc -w <<<"$id")" = 1 ] || die "found $(wc -w <<<"$id") '$1' containers here, not 1"; echo "$id"; }
sql() { docker exec "$(c postgres)" psql -h /tmp -U postgres -d "${2:-postgres}" -v ON_ERROR_STOP=1 -Atc "$1"; }
has() { [ "$(sql "select count(*) from pg_database where datname='$1'")" = 1 ]; }
on_main() { [ "$(sql 'select pg_is_in_recovery()')" = f ] || die "this server holds a copy. Use the one that 'list' names as Leader"; }
quiet() { # nobody may be using the database that changes its name
  local n; n=$(sql "select count(*) from pg_stat_activity where datname in ('$LIVE','$NEW','$OLD') and pid<>pg_backend_pid()")
  [ "$n" = 0 ] || die "$n connections are still open to the shop's database, from $(sql "select string_agg(distinct coalesce(host(client_addr),'this server'), ', ') from pg_stat_activity where datname in ('$LIVE','$NEW','$OLD') and pid<>pg_backend_pid()"). Stop Medusa on all three servers (stop), wait a minute, try again"; }
counts() { # how many of each, without showing anyone
  local t n; for t in order customer cart product api_key user payment capture refund mikro_orm_migrations; do
    n=$(sql "select case when to_regclass('public.\"$t\"') is null then 'no such table' else (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.\"$t\"',false,true,'')))[1]::text end" "$1"); printf '%s\n' "$n"; done; }
compare() { printf '%-24s %14s %14s\n' "" "$1" "$2"
  paste <(printf '%s\n' orders customers baskets products keys staff payments captures refunds "database changes") <(counts "$1") <(counts "$2") | awk -F'\t' '{printf "%-24s %14s %14s\n",$1,$2,$3}'
  local d; for d in "$1" "$2"; do echo "newest order in $d: $(sql 'select coalesce(max(created_at)::text,$$none$$) from "order"' "$d" 2>/dev/null || echo unknown)"; done; }

case "${1:-}" in
list)
  docker exec "$(c postgres)" patronictl -c /tmp/patroni.yml list
  docker exec "$(c backup)" sh -c 'ls -lh /backups/*.dump' ;;
load)
  [ -n "${2:-}" ] || die "which dump? See: $0 list"
  on_main; has $NEW && die "$NEW is there already. Look at it with 'status'. To drop it, see the guide"
  file=/backups/$(basename "$2"); b=$(c backup) p=$(c postgres)
  docker exec "$b" test -s "$file" || die "$file is not on this server"
  # The restored copy needs its own room on every server; a full disk stops the shop.
  size=$(sql "select pg_database_size('$LIVE')/1048576"); free=$(docker exec "$p" df -Pm /data | awk 'NR==2{print $4}')
  [ "$free" -gt $((size * 3 + 2048)) ] || die "only $free MB free; the shop's database is $size MB"
  echo "Reading the whole file first"; docker exec "$b" pg_restore -f /dev/null "$file" 2>"$ERRORS" || die "the dump is damaged ($ERRORS)"
  sql "create database $NEW owner medusa" >/dev/null
  start=$(date +%s)
  docker exec "$b" cat "$file" | docker exec -i "$p" pg_restore -h /tmp -U postgres -d $NEW --no-owner --role=medusa --exit-on-error --single-transaction 2>"$ERRORS" ||
    { sql "drop database $NEW" >/dev/null; die "the restore failed and nothing was kept; the shop is untouched. The reason is in $ERRORS on this server: it can show a customer's details, so don't paste it anywhere"; }
  sql "analyze" $NEW >/dev/null
  echo "Restored in $(( $(date +%s) - start )) s. The shop still uses its own database. Compare:"; compare $LIVE $NEW ;;
stop) for s in medusa-worker medusa; do id=$(c $s); docker update --restart=no "$id" >/dev/null; docker stop "$id" >/dev/null; echo "$s stopped on $(hostname)"; done ;;
start) for s in medusa medusa-worker; do id=$(c $s); docker update --restart=always "$id" >/dev/null; docker start "$id" >/dev/null; echo "$s started on $(hostname)"; done ;;
swap)
  on_main; has $NEW || die "no restored database: 'load' first"; has $OLD && die "$OLD is still there from an earlier restore"
  quiet; sql "begin; alter database $LIVE rename to $OLD; alter database $NEW rename to $LIVE; commit" >/dev/null
  echo "Done: the shop's database is now the restored one; the one before it is kept as $OLD. Start Medusa on all three." ;;
back)
  on_main; has $OLD || die "there is no $OLD to go back to"; has $NEW && die "$NEW is there: look at it first"
  quiet; sql "begin; alter database $LIVE rename to $NEW; alter database $OLD rename to $LIVE; commit" >/dev/null
  echo "Done: the shop's database is the one from before the restore again. Start Medusa on all three." ;;
status) for d in $LIVE $NEW $OLD; do has $d && echo "$d: $(sql "select pg_size_pretty(pg_database_size('$d'))")"; done
  if has $NEW; then compare $LIVE $NEW; elif has $OLD; then compare $LIVE $OLD; fi ;;
*) sed -n 2,16p "$0"; exit 1 ;;
esac
