-- Extend website_admins for centralized member management & page-level permissions
ALTER TABLE "website_admins" ADD COLUMN IF NOT EXISTS "biography" TEXT;
ALTER TABLE "website_admins" ADD COLUMN IF NOT EXISTS "page_permissions_json" JSONB;
ALTER TABLE "website_admins" ADD COLUMN IF NOT EXISTS "reporting_to_user_id" UUID;

DO $$ BEGIN
  ALTER TABLE "website_admins"
    ADD CONSTRAINT "website_admins_reporting_to_user_id_fkey"
    FOREIGN KEY ("reporting_to_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
