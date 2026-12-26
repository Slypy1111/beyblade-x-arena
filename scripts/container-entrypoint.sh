#!/bin/sh
set -eu

DB_PATH="${SQLITE_DB_PATH:-/app/data/arena.sqlite}"
mkdir -p "$(dirname "$DB_PATH")"

if [ -n "${LITESTREAM_BUCKET:-}" ] && [ -n "${LITESTREAM_ENDPOINT:-}" ]; then
  echo "[bxarena] Restoring SQLite WAL replica from R2 bucket '${LITESTREAM_BUCKET}' if present..."
  litestream restore -if-db-not-exists -if-replica-exists -config /app/scripts/litestream.yml "$DB_PATH"
  echo "[bxarena] Starting API under Litestream continuous WAL replication..."
  exec litestream replicate -config /app/scripts/litestream.yml -exec "node apps/api/dist/server.js"
else
  echo "[bxarena] Starting API directly without Litestream replication (LITESTREAM_BUCKET unset)."
  exec node apps/api/dist/server.js
fi
