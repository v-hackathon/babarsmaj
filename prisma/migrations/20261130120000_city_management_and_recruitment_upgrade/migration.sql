-- Extend JobListingStatus enum
ALTER TYPE "JobListingStatus" ADD VALUE IF NOT EXISTS 'APPROVED';
ALTER TYPE "JobListingStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';

-- Create CityDepartmentCode and MatrimonialReportType enums
DO $$ BEGIN
  CREATE TYPE "CityDepartmentCode" AS ENUM (
    'ALL', 'MATRIMONIAL', 'JOBS', 'EVENTS', 'CONVENTIONS',
    'SCHOLARSHIPS', 'WELFARE', 'MEMBERS', 'SUPPORT', 'REPORTS'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MatrimonialReportType" AS ENUM ('PROFILE', 'PHOTO', 'CHAT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Create cities table
CREATE TABLE IF NOT EXISTS "cities" (
  "id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'Gujarat',
  "district" TEXT,
  "is_fallback_central" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "cities_code_key" ON "cities"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "cities_name_key" ON "cities"("name");
CREATE INDEX IF NOT EXISTS "cities_is_active_is_fallback_central_idx" ON "cities"("is_active", "is_fallback_central");

-- Create city_admin_assignments table
CREATE TABLE IF NOT EXISTS "city_admin_assignments" (
  "id" UUID NOT NULL,
  "city_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "department_code" "CityDepartmentCode" NOT NULL DEFAULT 'ALL',
  "role_title" TEXT NOT NULL,
  "permissions_json" JSONB,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "assigned_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "city_admin_assignments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "city_admin_assignments_city_id_user_id_department_code_key"
  ON "city_admin_assignments"("city_id", "user_id", "department_code");
CREATE INDEX IF NOT EXISTS "city_admin_assignments_user_id_is_active_idx"
  ON "city_admin_assignments"("user_id", "is_active");
CREATE INDEX IF NOT EXISTS "city_admin_assignments_city_id_department_code_is_active_idx"
  ON "city_admin_assignments"("city_id", "department_code", "is_active");

-- Create city_request_assignments table
CREATE TABLE IF NOT EXISTS "city_request_assignments" (
  "id" UUID NOT NULL,
  "request_code" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "member_id" UUID,
  "original_city_name" TEXT,
  "city_id" UUID,
  "assigned_city_id" UUID,
  "department_code" "CityDepartmentCode" NOT NULL,
  "assigned_admin_id" UUID,
  "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "rejection_reason" TEXT,
  "history_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "city_request_assignments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "city_request_assignments_request_code_key" ON "city_request_assignments"("request_code");
CREATE UNIQUE INDEX IF NOT EXISTS "city_request_assignments_entity_type_entity_id_key" ON "city_request_assignments"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "city_request_assignments_assigned_city_id_department_code_status_idx"
  ON "city_request_assignments"("assigned_city_id", "department_code", "status");
CREATE INDEX IF NOT EXISTS "city_request_assignments_assigned_admin_id_idx" ON "city_request_assignments"("assigned_admin_id");
CREATE INDEX IF NOT EXISTS "city_request_assignments_member_id_idx" ON "city_request_assignments"("member_id");

-- Add city routing columns to existing tables
ALTER TABLE "member_profiles"
  ADD COLUMN IF NOT EXISTS "city" TEXT,
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "member_profiles_assigned_city_id_idx" ON "member_profiles"("assigned_city_id");

ALTER TABLE "matrimonial_profiles"
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "matrimonial_reports"
  ADD COLUMN IF NOT EXISTS "photo_id" UUID,
  ADD COLUMN IF NOT EXISTS "report_type" "MatrimonialReportType" NOT NULL DEFAULT 'PROFILE',
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "matrimonial_reports_report_type_assigned_city_id_idx" ON "matrimonial_reports"("report_type", "assigned_city_id");

ALTER TABLE "scholarship_applications"
  ADD COLUMN IF NOT EXISTS "city_name" TEXT,
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "employer_profiles"
  ADD COLUMN IF NOT EXISTS "employer_full_name" TEXT,
  ADD COLUMN IF NOT EXISTS "business_address" TEXT,
  ADD COLUMN IF NOT EXISTS "contact_info" TEXT,
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "employer_profiles_assigned_city_id_verification_status_idx"
  ON "employer_profiles"("assigned_city_id", "verification_status");

ALTER TABLE "candidate_profiles"
  ADD COLUMN IF NOT EXISTS "full_name" TEXT,
  ADD COLUMN IF NOT EXISTS "photo_key" TEXT,
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "mobile_number" TEXT,
  ADD COLUMN IF NOT EXISTS "previous_company" TEXT,
  ADD COLUMN IF NOT EXISTS "current_position" TEXT,
  ADD COLUMN IF NOT EXISTS "career_summary" TEXT,
  ADD COLUMN IF NOT EXISTS "languages" TEXT,
  ADD COLUMN IF NOT EXISTS "portfolio_url" TEXT,
  ADD COLUMN IF NOT EXISTS "linkedin_url" TEXT;

ALTER TABLE "job_listings"
  ADD COLUMN IF NOT EXISTS "company_name" TEXT,
  ADD COLUMN IF NOT EXISTS "work_location" TEXT,
  ADD COLUMN IF NOT EXISTS "contact_info" TEXT,
  ADD COLUMN IF NOT EXISTS "required_documents" TEXT,
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "job_listings_assigned_city_id_idx" ON "job_listings"("assigned_city_id");

CREATE TABLE IF NOT EXISTS "job_reports" (
  "id" UUID NOT NULL,
  "job_id" UUID NOT NULL,
  "reporter_user_id" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "details" TEXT,
  "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
  "resolution_note" TEXT,
  "city_id" UUID,
  "assigned_city_id" UUID,
  "assigned_admin_id" UUID,
  "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "job_reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "job_reports_job_id_status_idx" ON "job_reports"("job_id", "status");
CREATE INDEX IF NOT EXISTS "job_reports_assigned_city_id_idx" ON "job_reports"("assigned_city_id");

ALTER TABLE "job_applications"
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "conventions"
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "assistance_requests"
  ADD COLUMN IF NOT EXISTS "city_name" TEXT,
  ADD COLUMN IF NOT EXISTS "city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_city_id" UUID,
  ADD COLUMN IF NOT EXISTS "assigned_admin_id" UUID,
  ADD COLUMN IF NOT EXISTS "is_fallback_assigned" BOOLEAN NOT NULL DEFAULT false;

-- Foreign keys
DO $$ BEGIN
  ALTER TABLE "city_admin_assignments"
    ADD CONSTRAINT "city_admin_assignments_city_id_fkey"
    FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "city_admin_assignments"
    ADD CONSTRAINT "city_admin_assignments_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "city_admin_assignments"
    ADD CONSTRAINT "city_admin_assignments_assigned_by_id_fkey"
    FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "city_request_assignments"
    ADD CONSTRAINT "city_request_assignments_member_id_fkey"
    FOREIGN KEY ("member_id") REFERENCES "member_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "city_request_assignments"
    ADD CONSTRAINT "city_request_assignments_city_id_fkey"
    FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "city_request_assignments"
    ADD CONSTRAINT "city_request_assignments_assigned_city_id_fkey"
    FOREIGN KEY ("assigned_city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "city_request_assignments"
    ADD CONSTRAINT "city_request_assignments_assigned_admin_id_fkey"
    FOREIGN KEY ("assigned_admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "job_reports"
    ADD CONSTRAINT "job_reports_job_id_fkey"
    FOREIGN KEY ("job_id") REFERENCES "job_listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "job_reports"
    ADD CONSTRAINT "job_reports_reporter_user_id_fkey"
    FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
