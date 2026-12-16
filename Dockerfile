# syntax=docker/dockerfile:1

# ==============================================================================
# Stage 1: Builder — compile workspace packages, API, and Web PWA bundle
# ==============================================================================
FROM node:24-slim AS builder

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/domain/package.json ./packages/domain/package.json
COPY packages/sync-protocol/package.json ./packages/sync-protocol/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci

COPY packages ./packages
COPY apps ./apps

RUN npm run build --workspace=@beyblade-x/domain \
  && npm run build --workspace=@beyblade-x-arena/sync-protocol \
  && npm run build --workspace=@beyblade-x-arena/api \
  && npm run build --workspace=@beyblade-x-arena/web

# ==============================================================================
# Stage 2: Runner — lean Node 24 single-origin API + static SPA + SQLite WAL
# ==============================================================================
FROM node:24-slim AS runner

WORKDIR /app

# Install Noto CJK, Noto Core (Thai/Latin), and DejaVu fonts so @resvg/resvg-js
# renders crisp 1200x630 PNG Open Graph cards across zh-HK, zh-CN, en, ja, and th.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
       ca-certificates \
       fonts-noto-cjk \
       fonts-noto-core \
       fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY packages/domain/package.json ./packages/domain/package.json
COPY packages/sync-protocol/package.json ./packages/sync-protocol/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci --omit=dev \
    --workspace=@beyblade-x/domain \
    --workspace=@beyblade-x-arena/sync-protocol \
    --workspace=@beyblade-x-arena/api \
  && npm cache clean --force

COPY --from=builder /app/packages/domain/dist ./packages/domain/dist
COPY --from=builder /app/packages/sync-protocol/dist ./packages/sync-protocol/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY scripts/backup-sqlite.mjs ./scripts/backup-sqlite.mjs

RUN mkdir -p /app/data && chown -R node:node /app/data

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    DATA_STORE_ENGINE=sqlite \
    SQLITE_DB_PATH=/app/data/arena.sqlite \
    SERVE_STATIC_WEB=true

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
