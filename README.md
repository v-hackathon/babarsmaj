# Babar Community Platform

**"એક સમાજ, એક પરિવાર, એક ડિજિટલ પ્લેટફોર્મ."**  
**"One Community. One Family. One Digital Platform."**  
**"एक समाज, एक परिवार, एक डिजिटल प्लेटफॉर्म।"**

A full-stack, multilingual (Gujarati, Hindi, English), role-based community management platform built with Next.js App Router, NestJS modular monolith, Prisma ORM, and PostgreSQL.

## Quick Start (Development)
1. Configure `.env` from `.env.example`.
2. Install dependencies and initialize database:
   ```bash
   pnpm install
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed
   ```
3. Run API (`:4000`) and Web (`:3000`):
   ```bash
   pnpm dev
   ```
4. Synthetic development test accounts created by `pnpm db:seed` (password: `BabarDemo@2026` or `SEED_DEMO_PASSWORD`):
   - `superadmin@babarcommunity.test` (SUPER_ADMIN)
   - `welfare.admin@babarcommunity.test` (WELFARE_ADMIN)
   - `member.demo@babarcommunity.test` (VERIFIED MEMBER)

## Documentation
- [Architecture](docs/architecture.md)
- [Database](docs/database.md)
- [API Reference](docs/api.md)
- [Security](docs/security.md)
- [Deployment](docs/deployment.md)
- [User Guide](docs/user-guide.md)
