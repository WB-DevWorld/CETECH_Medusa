# CETECH Medusa (Matlao shop backend, M-117) as one image.
# Build: docker build -t cetech-medusa:<sha> .
FROM node:24-bookworm-slim AS build
WORKDIR /srv
RUN corepack enable
# .npmrc is ignored by .dockerignore (it may hold tokens elsewhere); this project's only
# holds hoisting rules, written here so the admin build finds its packages.
RUN printf '%s\n' 'public-hoist-pattern[]=*@medusajs/*' 'public-hoist-pattern[]=@tanstack/react-query' \
      'public-hoist-pattern[]=react-i18next' 'public-hoist-pattern[]=react-router-dom' > .npmrc
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile

# The packages in a layer of their own, so that a change to our code doesn't store them all again.
# Don't give the files a fixed time to keep this layer the same after an emptied build cache: on a
# server that builds and stores with overlay2, each such build leaves a copy nothing removes (LL-095).
FROM build AS packages
RUN pnpm prune --prod --config.ignore-scripts=true

FROM build AS program
COPY medusa-config.ts tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN pnpm build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production MEDUSA_DISABLE_TELEMETRY=true
WORKDIR /srv
COPY --from=packages --chown=node:node /srv/node_modules /srv/node_modules
COPY --from=program --chown=node:node /srv/.medusa/server /srv/.medusa/server
# Staging checks: scripts/smoke-checkout.mjs and scripts/add-sample-products.mjs.
COPY --from=program --chown=node:node /srv/scripts /srv/scripts
# The commit this was released from, present only on the `staging` branch (ops/release-staging.sh);
# GET /release answers it. The wildcard keeps the build working where the file does not exist.
COPY --chown=node:node package.json RELEASE* /srv/.medusa/server/
USER node
# Node finds /srv/node_modules by walking up from the built server.
WORKDIR /srv/.medusa/server
EXPOSE 9000
CMD ["/srv/node_modules/.bin/medusa","start"]
