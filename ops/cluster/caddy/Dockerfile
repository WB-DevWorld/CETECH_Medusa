# Caddy with its certificates kept in Redis, so the three servers share one certificate and any of
# them can answer Let's Encrypt.
FROM caddy:2.11-builder AS build
RUN xcaddy build --with github.com/pberkel/caddy-storage-redis@v1.9.0
FROM caddy:2.11
COPY --from=build /usr/bin/caddy /usr/bin/caddy
