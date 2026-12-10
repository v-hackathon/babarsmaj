param(
  [string]$DatabaseUrl = $env:TEST_DATABASE_URL
)

$ErrorActionPreference = "Stop"

if (-not $DatabaseUrl) {
  $DatabaseUrl = "postgresql://babar_test:babar_test_password@127.0.0.1:5433/babar_staging_test?schema=public"
}

if ($DatabaseUrl -match "prod|production|supabase\.com|neon\.tech|rds\.amazonaws\.com") {
  Write-Error "Refusing to run staging E2E tests against a production-looking DATABASE_URL."
  exit 1
}

if ($DatabaseUrl -notmatch "(test|staging)") {
  Write-Error "TEST_DATABASE_URL must target a dedicated database containing 'test' or 'staging' in its name."
  exit 1
}

$env:NODE_ENV = "test"
$env:DATABASE_URL = $DatabaseUrl
$env:JWT_ACCESS_SECRET = "test-only-jwt-access-secret-do-not-use-in-production-32chars"
$env:JWT_REFRESH_SECRET = "test-only-jwt-refresh-secret-do-not-use-in-production-32chars"
$env:COOKIE_SECRET = "test-only-cookie-secret-32chars-minimum"
$env:CSRF_SECRET = "test-only-csrf-secret-32chars-minimum"
$env:SIGNED_URL_SECRET = "test-only-signed-url-secret-32chars-minimum"
$env:CORS_ORIGINS = "http://localhost:3000"
$env:SEED_DEMO_PASSWORD = "BabarDemo@2026"
$env:ALLOW_DEMO_SEED = "true"
$env:SMTP_HOST = ""
$env:STORAGE_DRIVER = "local"
$env:LOCAL_STORAGE_PATH = "./storage/test-e2e"

Write-Host "[staging-e2e] Deploying Prisma migrations to disposable database..."
pnpm exec prisma migrate deploy --schema=prisma/schema.prisma
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[staging-e2e] Seeding synthetic staging fixtures..."
pnpm db:seed
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[staging-e2e] Running NestJS staging integration & security E2E suites..."
pnpm --filter @babar/api test:e2e
$code = $LASTEXITCODE

if (Test-Path "apps/api/storage/test-e2e") {
  Remove-Item -Recurse -Force "apps/api/storage/test-e2e"
}
if (Test-Path "storage/test-e2e") {
  Remove-Item -Recurse -Force "storage/test-e2e"
}

exit $code
