# Babar Community — System Architecture

## Overview
Babar Community is built as a **maintainable TypeScript monorepo** using `pnpm` workspaces:
- `apps/web`: Next.js App Router frontend (React 19, Tailwind CSS v4, TanStack Query, React Hook Form, Zod).
- `apps/api`: NestJS modular monolith REST API (`/api/v1`) with Prisma ORM, Swagger (`/api/docs`), Argon2id password hashing, JWT + rotated HTTP-only refresh token sessions, and Playwright/Chromium server-side Unicode PDF rendering.
- `packages/shared-types`: Shared TypeScript enums, RBAC permission constants, and workflow transition tables.
- `packages/validation`: Shared Zod schemas for registration, authentication, member profiles, matrimonial, welfare, blood donors, donations, and contact inquiries.
- `packages/config`: Brand color tokens (`#101D35`, `#D6A84B`, `#F7F5EF`, `#28745B`, `#202938`, `#64748B`) and localization constants (`en`, `gu`, `hi`).
- `prisma/`: Normalized PostgreSQL schema, migrations, and synthetic seed script.

## Route Groups (Frontend)
- `(public)`: 21 public pages + authentication (`/login`, `/register`, `/forgot-password`) + SEO (`sitemap.xml`, `robots.txt`).
- `(member)`: Authenticated member self-service portal (`/dashboard`, `/profile`, `/family`, `/matrimonial`, `/conventions`, `/scholarships-portal`, `/careers-portal`, `/welfare-portal`, `/blood-donors-portal`, `/donations-portal`, `/notifications`, `/settings`).
- `(admin)`: Role- and permission-guarded administration portal (`/admin`, `/admin/members`, `/admin/matrimonial`, `/admin/education`, `/admin/welfare`, `/admin/events`, `/admin/finance`, `/admin/cms`, `/admin/reports`, `/admin/governance`).

## Domain Modules (Backend)
`AuthModule`, `MembersModule`, `FamiliesModule`, `MatrimonialModule`, `EducationModule`, `EventsModule`, `WelfareModule`, `FinanceModule`, `CmsModule`, `NotificationsModule`, `AdminModule`, `StorageModule`, `MailModule`, `PdfModule`, `AuditModule`.
