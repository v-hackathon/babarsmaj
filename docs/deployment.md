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
- **Frontend**: Deploy `apps/web` on Vercel or containerized Node.js behind HTTPS/TLS.
- **Backend**: Deploy `apps/api` on Node.js 20+ container/VM with Chromium installed (`CHROMIUM_EXECUTABLE_PATH`) for Unicode PDF generation.
- **PostgreSQL**: Managed PostgreSQL 16/18 with daily automated `pg_dump` snapshots and point-in-time recovery (PITR). Use `scripts/backup-db.ps1` or `pg_dump` in cron.
- **Object Storage**: Set `STORAGE_DRIVER=s3` with private bucket (`S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, credentials) — public bucket ACLs must remain disabled.
- **Monitoring**: Poll `GET /api/v1/health` for uptime checks and database connectivity.
