#!/bin/sh
# Postgres dumps for CETECH Medusa (the medusa-backup service of compose.dokploy.yml and
# compose.production.yml). Writes /backups/cetech_medusa-<UTC time>.dump (pg_dump custom format)
# every day at BACKUP_HOUR (UTC, default 2), or every BACKUP_EVERY_HOURS hours (1 to 23, counted
# from midnight UTC) when that is set, and keeps BACKUP_KEEP_DAYS days (default 14). Off-site copies: point a Dokploy
# volume backup (S3 destination) at the medusa_backups volume. Restore: see
# docs/handover/DEPLOYMENT-AND-INFRASTRUCTURE.md, "Backups and restore".
set -eu
HOUR="${BACKUP_HOUR:-2}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
EVERY="${BACKUP_EVERY_HOURS:-24}"
dump() {
  name="/backups/cetech_medusa-$(date -u +%Y%m%dT%H%M%SZ).dump"
  if pg_dump -h "${BACKUP_PGHOST:-medusa-postgres}" -U medusa -d cetech_medusa -Fc -f "$name.part"; then
    mv "$name.part" "$name"
    echo "backup: wrote $name ($(du -h "$name" | cut -f1))"
    # Only after a good dump: while dumps fail, the last good ones stay, however old.
    find /backups -name 'cetech_medusa-*.dump' -mtime +"$KEEP" -print -delete
  else
    rm -f "$name.part"
    echo "backup: FAILED at $(date -u)" >&2
  fi
}
# With BACKUP_WAIT=true (compose.cluster.yml), wait until the database exists on this server.
while [ "${BACKUP_WAIT:-}" = "true" ] && ! psql -h "${BACKUP_PGHOST:-medusa-postgres}" -U medusa -d cetech_medusa -c 'select 1' >/dev/null 2>&1; do sleep 10; done
# One dump at start, so a new deployment has a backup at once; then on schedule.
dump
while true; do
  now=$(date -u +%s)
  if [ "$EVERY" -ge 1 ] 2>/dev/null && [ "$EVERY" -lt 24 ]; then
    step=$((EVERY * 3600))
    next=$(( (now / step + 1) * step ))
  else
    next=$(date -u -d "$(date -u +%Y-%m-%d) ${HOUR}:00" +%s)
    [ "$next" -le "$now" ] && next=$((next + 86400))
  fi
  sleep $((next - now))
  dump
done
