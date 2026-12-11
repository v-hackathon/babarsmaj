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
- **Backend**: Deploy `apps/api` on Render or a Node.js 20+ container/VM (`pnpm --filter @babar/api start:prod`) with Chromium installed (`CHROMIUM_EXECUTABLE_PATH`) for Unicode PDF generation.
- **PostgreSQL**: Managed PostgreSQL 16/18 with daily automated `pg_dump` snapshots and point-in-time recovery (PITR). Use `scripts/backup-db.ps1` or `pg_dump` in cron.
- **Object & Media Storage**:
  - **Cloudinary (`STORAGE_DRIVER=cloudinary`)**: Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` on the backend only (never expose `CLOUDINARY_API_SECRET` to the frontend). Public community media (member profile photos, CMS/event banners, gallery media, community share, employer logos) uses public CDN delivery (`upload`), while resumes, scholarship/welfare/member documents, and matrimonial photos use Cloudinary `private` delivery with short-lived HMAC-signed download URLs.
  - **S3-Compatible (`STORAGE_DRIVER=s3`)**: Set `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` with public bucket ACLs disabled.
- **Monitoring**: Poll `GET /api/v1/health` for uptime checks and database connectivity.
