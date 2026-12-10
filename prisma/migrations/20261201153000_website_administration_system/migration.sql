-- Create WebsiteAdminTier enum
DO $$ BEGIN
  CREATE TYPE "WebsiteAdminTier" AS ENUM (
    'MAIN_WEBSITE_ADMIN',
    'CITY_ADMIN',
    'ASSISTANT_CITY_ADMIN',
    'CITY_TEAM_MANAGER'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Extend announcements with city scoping fields
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "city_id" UUID;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "city_name" TEXT;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "author_id" UUID;

-- Extend leadership_profiles with category
ALTER TABLE "leadership_profiles" ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'OFFICE_BEARER';

-- Create website_admins table
CREATE TABLE IF NOT EXISTS "website_admins" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "city_id" UUID,
  "tier" "WebsiteAdminTier" NOT NULL DEFAULT 'CITY_ADMIN',
  "role_code" TEXT NOT NULL DEFAULT 'CITY_ADMIN',
  "department_code" "CityDepartmentCode" NOT NULL DEFAULT 'ALL',
  "full_name" TEXT NOT NULL,
  "designation_en" TEXT NOT NULL,
  "designation_gu" TEXT NOT NULL,
  "designation_hi" TEXT NOT NULL,
  "responsibility_en" TEXT,
  "responsibility_gu" TEXT,
  "responsibility_hi" TEXT,
  "photo_key" TEXT,
  "photo_url" TEXT,
  "permissions_json" JSONB,
  "appointed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deactivated_at" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "appointed_by_id" UUID,
  "replaced_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "website_admins_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "website_admins_tier_is_active_idx" ON "website_admins"("tier", "is_active");
CREATE INDEX IF NOT EXISTS "website_admins_city_id_is_active_idx" ON "website_admins"("city_id", "is_active");
CREATE INDEX IF NOT EXISTS "website_admins_user_id_is_active_idx" ON "website_admins"("user_id", "is_active");

DO $$ BEGIN
  ALTER TABLE "website_admins" ADD CONSTRAINT "website_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "website_admins" ADD CONSTRAINT "website_admins_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "website_admins" ADD CONSTRAINT "website_admins_appointed_by_id_fkey" FOREIGN KEY ("appointed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Create website_admin_histories table
CREATE TABLE IF NOT EXISTS "website_admin_histories" (
  "id" UUID NOT NULL,
  "website_admin_id" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "previous_city_id" UUID,
  "new_city_id" UUID,
  "previous_role_code" TEXT,
  "new_role_code" TEXT,
  "previous_permissions_json" JSONB,
  "new_permissions_json" JSONB,
  "reason" TEXT,
  "actor_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "website_admin_histories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "website_admin_histories_website_admin_id_created_at_idx" ON "website_admin_histories"("website_admin_id", "created_at");

DO $$ BEGIN
  ALTER TABLE "website_admin_histories" ADD CONSTRAINT "website_admin_histories_website_admin_id_fkey" FOREIGN KEY ("website_admin_id") REFERENCES "website_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "website_admin_histories" ADD CONSTRAINT "website_admin_histories_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
