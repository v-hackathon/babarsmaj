#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS_ON_START:-false}" = "true" ]; then
  echo "[api-entrypoint] Running Prisma database migrations..."
  prisma migrate deploy --schema=./prisma/schema.prisma
fi

exec "$@"
