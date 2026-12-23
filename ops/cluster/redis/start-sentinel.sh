#!/bin/sh
# A sentinel keeps what it knows in its own file, so the file is written only the first time.
set -eu
if [ ! -s /data/sentinel.conf ]; then
  cat > /data/sentinel.conf <<CONF
port 26379
bind $NODE_IP 127.0.0.1
dir /data
requirepass $CLUSTER_PASSWORD
sentinel sentinel-pass $CLUSTER_PASSWORD
sentinel announce-ip $NODE_IP
sentinel monitor medusa $NODE1_IP 6379 2
sentinel auth-pass medusa $CLUSTER_PASSWORD
sentinel down-after-milliseconds medusa 5000
sentinel failover-timeout medusa 20000
sentinel parallel-syncs medusa 1
CONF
fi
exec redis-sentinel /data/sentinel.conf
