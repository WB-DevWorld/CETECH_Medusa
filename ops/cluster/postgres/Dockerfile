# PostgreSQL 17 run by Patroni, which chooses the main copy, takes over when it is lost and brings a
# returned server back as a copy. Python comes ready-made from its own official image (the same
# Debian release), so nothing is installed with apt here.
FROM python:3.13-slim-bookworm AS patroni
RUN pip install --no-cache-dir "patroni[etcd3]==4.1.6" "psycopg2-binary==2.9.11"

FROM postgres:17-bookworm
COPY --from=patroni /usr/local /usr/local
COPY start.sh /usr/local/bin/start-patroni
RUN ldconfig && chmod +x /usr/local/bin/start-patroni && mkdir -p /data && chown postgres:postgres /data && patroni --version
USER postgres
VOLUME /data
STOPSIGNAL SIGINT
ENTRYPOINT ["start-patroni"]
