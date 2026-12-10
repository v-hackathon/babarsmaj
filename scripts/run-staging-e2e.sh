#!/bin/sh
set -e

DB_URL="${TEST_DATABASE_URL:-postgresql://babar_test:babar_test_password@127.0.0.1:5433/babar_staging_test?schema=public}"

case "$DB_URL" in
  *prod*|*production*|*supabase.com*|*neon.tech*|*rds.amazonaws.com*)
    echo "Refusing to run staging E2E tests against a production-looking DATABASE_URL." >&2
    exit 1
    ;;
esac

case "$DB_URL" in
  *test*|*staging*) ;;
  *)
    echo "TEST_DATABASE_URL must target a dedicated database containing 'test' or 'staging' in its name." >&2
    exit 1
    ;;
esac

export NODE_ENV=test
export DATABASE_URL="$DB_URL"
export JWT_ACCESS_SECRET="test-only-jwt-access-secret-do-not-use-in-production-32chars"
export JWT_REFRESH_SECRET="test-only-jwt-refresh-secret-do-not-use-in-production-32chars"
export COOKIE_SECRET="test-only-cookie-secret-32chars-minimum"
export CSRF_SECRET="test-only-csrf-secret-32chars-minimum"
export SIGNED_URL_SECRET="test-only-signed-url-secret-32chars-minimum"
export CORS_ORIGINS="http://localhost:3000"
export SEED_DEMO_PASSWORD="BabarDemo@2026"
export ALLOW_DEMO_SEED=true
export SMTP_HOST=""
export STORAGE_DRIVER=local
export LOCAL_STORAGE_PATH="./storage/test-e2e"

pnpm exec prisma migrate deploy --schema=prisma/schema.prisma
pnpm db:seed
pnpm --filter @babar/api test:e2e
rm -rf ./storage/test-e2e ./apps/api/storage/test-e2e
