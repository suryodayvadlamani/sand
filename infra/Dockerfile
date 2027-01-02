# One file for all three services. Build from the repository root:
#   docker build -f infra/Dockerfile --target api -t sanvad-api .
#   docker build -f infra/Dockerfile --target worker -t sanvad-worker .
#   docker build -f infra/Dockerfile --target web --build-arg NEXT_PUBLIC_API_URL=https://api.example.com \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://example.com -t sanvad-web .
# Without --target, --build-arg SANVAD_SERVICE=api|worker|web picks the image (default web).
# Which image a plain build produces: api, worker or web. Render sets it per service
# (render.yaml), because Render builds a Dockerfile's final stage and has no target option.
ARG SANVAD_SERVICE=web

FROM node:26.15.1-trixie-slim AS base
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1
# Node 25 and later ship without corepack, so install the pnpm version that
# package.json's packageManager names. This stage never reaches a runtime image.
COPY package.json ./
RUN npm install --global --no-fund --no-audit \
    "$(node -p "require('./package.json').packageManager.split('+')[0]")"
COPY . .
RUN pnpm install --frozen-lockfile

FROM base AS build-services
RUN pnpm turbo run build --filter=@sanvad/api --filter=@sanvad/worker \
 && pnpm --filter @sanvad/api deploy --prod --legacy /out/api \
 && pnpm --filter @sanvad/worker deploy --prod --legacy /out/worker

FROM base AS build-web
ARG NEXT_PUBLIC_API_URL NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_GOOGLE_SIGN_IN NEXT_PUBLIC_SUPPORT_EMAIL NEXT_PUBLIC_SENTRY_DSN
RUN pnpm turbo run build --filter=@sanvad/web

FROM node:26.15.1-trixie-slim AS runtime
ENV NODE_ENV=production
# The services only need `node` at runtime. The base image also ships npm,
# corepack and yarn, and npm's bundled `tar` carries high-severity CVEs that
# fail the image scan. Removing the package managers keeps them out of every
# production image and shrinks it.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
 && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
USER node

FROM runtime AS api
ENV OTEL_SERVICE_NAME=sanvad-api
COPY --from=build-services /out/api ./
EXPOSE 4000
HEALTHCHECK CMD ["node", "-e", "fetch('http://127.0.0.1:4000/health/live').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Migrations run as a separate release step: node node_modules/@sanvad/db/dist/cli/migrate.js
CMD ["node", "--import", "@sanvad/server/telemetry", "dist/main.js"]

FROM runtime AS worker
ENV OTEL_SERVICE_NAME=sanvad-worker
COPY --from=build-services /out/worker ./
CMD ["node", "--import", "@sanvad/server/telemetry", "dist/main.js"]

FROM runtime AS web
ENV HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build-web /repo/apps/web/.next/standalone ./
COPY --from=build-web /repo/apps/web/.next/static ./apps/web/.next/static
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

# The final stage, picked by SANVAD_SERVICE. `--target api|worker|web` still works too.
FROM ${SANVAD_SERVICE} AS release
