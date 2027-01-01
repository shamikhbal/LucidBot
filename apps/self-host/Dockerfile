FROM oven/bun:1.4.2-slim AS dependencies
WORKDIR /app
COPY package.json bun.lock ./
COPY patches ./patches
COPY apps/auth-api/package.json ./apps/auth-api/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/charts/package.json ./packages/charts/package.json
COPY packages/brand/package.json ./packages/brand/package.json
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/i18n/package.json ./packages/i18n/package.json
COPY packages/logging/package.json ./packages/logging/package.json
COPY packages/telemetry/package.json ./packages/telemetry/package.json
COPY packages/user-errors/package.json ./packages/user-errors/package.json
COPY packages/team-client/package.json ./packages/team-client/package.json
COPY packages/whatsapp/package.json ./packages/whatsapp/package.json
COPY apps/self-host/package.json ./apps/self-host/package.json
RUN bun install --production --ignore-scripts --frozen-lockfile --linker hoisted --filter @openbot/self-host

FROM node:24-slim
RUN apt-get update && apt-get install --yes --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production CI=1 WRANGLER_SEND_METRICS=false
COPY LICENSE NOTICE package.json ./
COPY --from=dependencies /app/node_modules ./node_modules
COPY scripts/local-worker-storage.ts scripts/local-d1-snapshot.ts ./scripts/
COPY apps/auth-api/package.json ./apps/auth-api/package.json
COPY apps/auth-api/src/server/runtime-env.ts ./apps/auth-api/src/server/runtime-env.ts
COPY apps/auth-api/migrations ./apps/auth-api/migrations
COPY apps/auth-api/dist ./apps/auth-api/dist
COPY apps/self-host/package.json ./apps/self-host/package.json
COPY apps/self-host/src ./apps/self-host/src
RUN mkdir -p /data /backups /updates && chown node:node /data /backups && chmod 700 /data /backups
USER node
ENV SELF_HOST_DATA=/data SELF_HOST_HOST=0.0.0.0 SELF_HOST_BACKUPS=/backups SELF_HOST_UPDATES=/updates
EXPOSE 3100
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3100/health/ready').then((response) => process.exit(response.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["node", "--max-old-space-size=400", "apps/self-host/src/serve.ts"]
