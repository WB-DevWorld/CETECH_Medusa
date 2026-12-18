#!/bin/sh
# Daily Postgres dump for CETECH Medusa (runs in the medusa-backup service of compose.dokploy.yml).
# Writes /backups/cetech_medusa-<UTC time>.dump (pg_dump custom format) every day at BACKUP_HOUR
# (UTC, default 2) and keeps BACKUP_KEEP_DAYS days (default 14). Off-site copies: point a Dokploy
# volume backup (S3 destination) at the medusa_backups volume. Restore: see
# docs/handover/DEPLOYMENT-AND-INFRASTRUCTURE.md, "Backups and restore".
set -eu
HOUR="${BACKUP_HOUR:-2}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
dump() {
  name="/backups/cetech_medusa-$(date -u +%Y%m%dT%H%M%SZ).dump"
  if pg_dump -h medusa-postgres -U medusa -d cetech_medusa -Fc -f "$name.part"; then
    mv "$name.part" "$name"
    echo "backup: wrote $name ($(du -h "$name" | cut -f1))"
  else
    rm -f "$name.part"
    echo "backup: FAILED at $(date -u)" >&2
  fi
  find /backups -name 'cetech_medusa-*.dump' -mtime +"$KEEP" -print -delete
}
# One dump at start, so a new deployment has a backup at once; then daily.
dump
while true; do
  now=$(date -u +%s)
  next=$(date -u -d "$(date -u +%Y-%m-%d) ${HOUR}:00" +%s)
  [ "$next" -le "$now" ] && next=$((next + 86400))
  sleep $((next - now))
  dump
done
