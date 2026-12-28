#!/bin/bash
# A test for a REAL server, only with the owner's yes: cuts its private network for some seconds, as if
# the cable were pulled, and mends it by itself, also when the terminal closes. The public side, and so
# Dokploy's terminal, stays. Steps: docs/handover/PRODUCTION-CLUSTER.md, "Still to try on the real servers".
#   cut-network.sh <seconds, 30 to 600>    |    cut-network.sh mend
set -euo pipefail
NET="${PRIVATE_NET:-10.77.0.0/24}"
mend() { while iptables -D INPUT ! -i lo -s "$NET" -m comment --comment cut-network -j DROP 2>/dev/null; do :; done
  while iptables -D OUTPUT ! -o lo -d "$NET" -m comment --comment cut-network -j DROP 2>/dev/null; do :; done; }
case "${1:-}" in
mend) mend; echo "mended" ;;
""|*[!0-9]*) sed -n 2,5p "$0"; exit 1 ;;
*) [ "$1" -ge 30 ] && [ "$1" -le 600 ] || { echo "30 to 600 seconds"; exit 1; }
  hostname -I | tr " " "\n" | grep -q "^${NET%.*}\." || { echo "this server has no address in $NET"; exit 1; }
  # The mending is started first, so a cut never stays.
  setsid nohup bash -c "sleep $1; '$(readlink -f "$0")' mend" >/dev/null 2>&1 &
  iptables -I INPUT ! -i lo -s "$NET" -m comment --comment cut-network -j DROP
  iptables -I OUTPUT ! -o lo -d "$NET" -m comment --comment cut-network -j DROP
  echo "cut at $(date -u +%T) UTC for $1 seconds" ;;
esac
