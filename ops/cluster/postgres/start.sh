#!/bin/sh
# Writes Patroni's settings from the environment and runs it. The `bootstrap` part is used once, when
# the very first server creates the database; later changes go through `patronictl edit-config`.
set -eu
umask 077
PRIVATE_NET="${PRIVATE_NET:?}"
: "${CLUSTER_PASSWORD:?}"
login() { printf '{username: %s, password: "%s"}' "$1" "$CLUSTER_PASSWORD"; }
cat > /tmp/patroni.yml <<YML
scope: cetech-medusa
name: ${NODE_NAME:?}
restapi:
  listen: ${NODE_IP:?}:8008
  connect_address: ${NODE_IP}:8008
  authentication: $(login patroni)
etcd3:
  hosts: [${NODE1_IP:?}:2379, ${NODE2_IP:?}:2379, ${NODE3_IP:?}:2379]
bootstrap:
  dcs:
    # A lost main server is noticed after at most ttl seconds (20 is Patroni's minimum).
    ttl: 20
    loop_wait: 5
    retry_timeout: 5
    # An order is confirmed only once either of the other two servers has it too, and only a server
    # that has every confirmed order may take over. With quorum, losing one copy does not hold up saves.
    synchronous_mode: quorum
    synchronous_node_count: 1
    maximum_lag_on_failover: 1048576
    # Keeps the shop writing if etcd alone is down but all three servers still see each other.
    failsafe_mode: true
    postgresql:
      use_pg_rewind: true
      use_slots: true
      parameters:
        max_connections: 200
        shared_buffers: 1GB
        effective_cache_size: 3GB
        wal_log_hints: "on"
        wal_keep_size: 1GB
        # A server that stays away cannot fill the others' disks with kept changes.
        max_slot_wal_keep_size: 5GB
        hot_standby_feedback: "on"
        max_standby_streaming_delay: 600s
  initdb: [{encoding: UTF8}, {locale: C.UTF-8}, data-checksums]
postgresql:
  listen: ${NODE_IP},127.0.0.1:5432
  connect_address: ${NODE_IP}:5432
  data_dir: /data/pg17
  bin_dir: /usr/lib/postgresql/17/bin
  pgpass: /tmp/pgpass
  # A new copy starts at once instead of waiting minutes for the main server's next checkpoint.
  basebackup: [{checkpoint: fast}]
  # A returned server whose copy can't be wound back is copied afresh from the main one.
  remove_data_directory_on_rewind_failure: true
  remove_data_directory_on_diverged_timelines: true
  authentication:
    superuser: $(login postgres)
    replication: $(login replicator)
    rewind: $(login rewind)
  parameters:
    unix_socket_directories: /tmp
    password_encryption: scram-sha-256
    # A server that lost its power can't say goodbye: without this its connections, and the baskets or
    # stock they had locked, stay held for 2 hours. Now they are dropped after about a minute.
    tcp_keepalives_idle: 30
    tcp_keepalives_interval: 10
    tcp_keepalives_count: 3
    tcp_user_timeout: 60000
  pg_hba:
    - local all all trust
    - host replication replicator ${PRIVATE_NET} scram-sha-256
    - host all all ${PRIVATE_NET} scram-sha-256
    - host replication replicator 127.0.0.1/32 scram-sha-256
    - host all all 127.0.0.1/32 scram-sha-256
YML
# Creates the shop's user and database, once, after the first server has created PostgreSQL.
cat > /tmp/post-init.sh <<SQL
#!/bin/sh
psql "\$1" -v ON_ERROR_STOP=1 -c "CREATE ROLE medusa LOGIN PASSWORD '${POSTGRES_PASSWORD:?}'" -c "CREATE DATABASE cetech_medusa OWNER medusa"
SQL
chmod 700 /tmp/post-init.sh
sed -i 's#^  initdb:#  post_init: /tmp/post-init.sh\n  initdb:#' /tmp/patroni.yml
exec patroni /tmp/patroni.yml
