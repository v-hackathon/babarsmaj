# Babar Community — Deployment & Operations Guide

## Environment Setup
1. Copy `.env.example` to `.env` and populate all secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `CSRF_SECRET`, `SIGNED_URL_SECRET`, `DATABASE_URL`, SMTP, and S3 credentials).
2. Never commit `.env` or real secrets to Git.

## Build & Run
```bash
pnpm install
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
pnpm build
```
- Start API: `pnpm --filter @babar/api start` (default port `4000`)
- Start Web: `pnpm --filter @babar/web start` (default port `3000`)

## Production Recommendations
- **Frontend**: Deploy `apps/web` on Vercel or containerized Node.js behind HTTPS/TLS (`NEXT_PUBLIC_API_URL=/api/v1`, `INTERNAL_API_URL=https://<api-domain>/api/v1`).
- **Backend**: Deploy `apps/api` on Render or a Node.js 20+ container/VM (`pnpm --filter @babar/api start:prod`) with Chromium installed (`CHROMIUM_EXECUTABLE_PATH`) for Unicode PDF generation. If Render uses native Node instead of `apps/api/Dockerfile`, set Render Build Command to `pnpm install --frozen-lockfile && pnpm db:generate && pnpm --filter @babar/shared-types build && pnpm --filter @babar/validation build && pnpm --filter @babar/api build` (or `pnpm install --frozen-lockfile && pnpm build`).
- **PostgreSQL**: Managed PostgreSQL 16/18 with daily automated `pg_dump` snapshots and point-in-time recovery (PITR). Use `scripts/backup-db.ps1` or `pg_dump` in cron.
- **Object & Media Storage**:
  - **Cloudinary (`STORAGE_DRIVER=cloudinary`)**: Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` on the backend only (never expose `CLOUDINARY_API_SECRET` to the frontend). Public community media (member profile photos, CMS/event banners, gallery media, community share, employer logos) uses public CDN delivery (`upload`), while resumes, scholarship/welfare/member documents, and matrimonial photos use Cloudinary `private` delivery with short-lived HMAC-signed download URLs.
  - **S3-Compatible (`STORAGE_DRIVER=s3`)**: Set `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` with public bucket ACLs disabled.
- **Monitoring**: Poll `GET /api/v1/health` for uptime checks and database connectivity.

## Rollout Order & Migration Rollback Policy (Phase 1–3)

1. **Deployment Sequence (Mandatory Order):**
   1. Take a verified `pg_dump` custom-format backup using `scripts/backup-db.ps1` (Session Pooler port 5432, `PGSSLMODE=require`).
   2. Run `pnpm exec prisma migrate deploy --schema=prisma/schema.prisma` so additive schema changes (`20261214125000_onboarding_oauth_link_app_releases`) are live while the previous API continues serving safely (new columns use defaults/nullables).
   3. Deploy updated NestJS API (`apps/api`) to Render and confirm `GET /api/v1/health` (`schemaReady: true`) and `GET /api/v1/system/app-releases/latest`.
   4. Set Vercel Android Digital Asset Links variables (`ANDROID_MEMBER_PACKAGE_NAME`, `ANDROID_MEMBER_SHA256_FINGERPRINTS`, `ANDROID_ADMIN_PACKAGE_NAME`, `ANDROID_ADMIN_SHA256_FINGERPRINTS`) and deploy `apps/web` to Vercel.
   5. Verify `https://<WEB_HOST>/.well-known/assetlinks.json`, test physical Android TWA APKs, and publish releases strictly via `SUPER_ADMIN` at `/admin/settings/app-releases`.

2. **Rollback & Recovery Strategy:**
   - Never run destructive `DROP TABLE` / `DROP COLUMN` SQL automatically against production Supabase.
   - `ALTER TYPE "OtpPurpose" ADD VALUE 'OAUTH_LINK_CONFIRM'` and additive columns/tables in `20261214125000_onboarding_oauth_link_app_releases` are backward-compatible with application rollbacks.
   - If a full schema revert is ever required before production writes occur on the new tables, restore the pre-migration `.dump` archive via `pg_restore` into a clean target database after halting writes. See `docs/android-twa.md` for Android signing keystore backup and compromise recovery.
