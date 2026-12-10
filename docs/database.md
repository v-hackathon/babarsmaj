# Babar Community — Database Architecture

The PostgreSQL database is managed via Prisma (`prisma/schema.prisma`) with UUID primary keys, foreign key constraints, composite indexes, unique constraints, timestamps, and soft deletion (`deleted_at`) on core entities.

## Domain Table Groups
1. **Identity & RBAC**: `users`, `user_sessions`, `email_verifications`, `password_resets`, `roles`, `permissions`, `role_permissions`, `user_roles`
2. **Members & Families**: `member_profiles`, `member_addresses`, `privacy_preferences`, `family_profiles`, `family_members`, `member_documents`, `member_verifications`
3. **Matrimonial**: `matrimonial_profiles`, `matrimonial_preferences`, `matrimonial_photos`, `matrimonial_interests`, `matrimonial_reports`, `matrimonial_access_logs`
4. **Education & Careers**: `students`, `academic_records`, `scholarships`, `scholarship_applications`, `mentorships`, `employer_profiles`, `job_listings`, `job_applications`
5. **Events & Conventions**: `conventions`, `events`, `event_sessions`, `event_registrations`, `attendance_records`, `certificates`
6. **Welfare & Blood Donors**: `assistance_requests`, `assistance_documents`, `assistance_reviews`, `assistance_disbursements`, `volunteers`, `volunteer_activities`, `blood_donor_profiles`, `blood_emergency_requests`, `blood_contact_requests`
7. **Finance**: `donation_campaigns`, `donations`, `payment_transactions`, `receipts`, `expenses`, `financial_approvals`
8. **Communication & CMS**: `announcements`, `notifications`, `notification_preferences`, `email_templates`, `contact_inquiries`, `pages`, `page_translations`, `banners`, `gallery_items`, `leadership_profiles`, `site_settings`
9. **Administration**: `departments`, `audit_logs`, `approval_histories`, `system_settings`

## Migrations & Seeding
- Generate client: `pnpm db:generate`
- Create/apply migration: `pnpm db:migrate`
- Production deploy migration: `pnpm db:migrate:deploy`
- Seed roles, departments, CMS pages, and synthetic demo records: `pnpm db:seed`
