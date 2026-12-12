# syntax=docker/dockerfile:1

ARG NODE_VERSION=26-alpine
ARG PNPM_VERSION=12.25.1

# ---- base: Node + pnpm ------------------------------------------------------
FROM node:${NODE_VERSION} AS base
ARG PNPM_VERSION
ENV NEXT_TELEMETRY_DISABLED=1
# Corepack is no longer bundled with Node 25+, so install pnpm directly.
RUN npm install -g pnpm@${PNPM_VERSION} && npm cache clean --force
WORKDIR /app

# ---- deps: install from the lockfile only -----------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store

# ---- builder: compile the standalone server ---------------------------------
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# ---- runner: minimal production image ---------------------------------------
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=5656 \
    HOSTNAME=0.0.0.0

RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

# The assembled build (server, public/, .next/static/), with the base path
# marker in it. It stays read-only: every start copies it to /app/run and
# puts BASE_PATH in place there, so changing BASE_PATH needs no rebuild.
COPY --from=builder /app/.next/standalone ./build
COPY --from=builder /app/scripts/base-path.mjs /app/scripts/base-path-runtime.mjs ./scripts/
RUN mkdir run && chown nextjs:nodejs run

USER nextjs
EXPOSE 5656

# Follows BASE_PATH: start-up writes the value to /app/run/.base-path.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}$(cat /app/run/.base-path)/api/health" >/dev/null || exit 1

# BASE_PATH is read from the environment at start-up, never at build time:
# `docker compose up` passes .env through env_file, or use
# `docker run --env-file .env`. Unset or empty serves at the root.
CMD ["node", "scripts/base-path-runtime.mjs", "start", "--source", "build", "--out", "run"]
