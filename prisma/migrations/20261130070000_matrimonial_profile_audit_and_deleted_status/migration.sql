-- Add DELETED value to MatrimonialStatus enum
ALTER TYPE "MatrimonialStatus" ADD VALUE IF NOT EXISTS 'DELETED';

-- Extend matrimonial_profiles with tracking columns
ALTER TABLE "matrimonial_profiles"
  ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "suspended_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deleted_by_id" UUID;

-- Create audit table for matrimonial profile administration lifecycle
CREATE TABLE IF NOT EXISTS "matrimonial_profile_audit_logs" (
  "id" UUID NOT NULL,
  "profile_id" UUID NOT NULL,
  "actor_id" UUID,
  "action" TEXT NOT NULL,
  "previous_status" "MatrimonialStatus",
  "new_status" "MatrimonialStatus" NOT NULL,
  "reason" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "matrimonial_profile_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "matrimonial_profile_audit_logs_profile_id_created_at_idx"
  ON "matrimonial_profile_audit_logs"("profile_id", "created_at");

DO $$ BEGIN
  ALTER TABLE "matrimonial_profiles"
    ADD CONSTRAINT "matrimonial_profiles_approved_by_id_fkey"
    FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "matrimonial_profiles"
    ADD CONSTRAINT "matrimonial_profiles_deleted_by_id_fkey"
    FOREIGN KEY ("deleted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "matrimonial_profile_audit_logs"
    ADD CONSTRAINT "matrimonial_profile_audit_logs_profile_id_fkey"
    FOREIGN KEY ("profile_id") REFERENCES "matrimonial_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "matrimonial_profile_audit_logs"
    ADD CONSTRAINT "matrimonial_profile_audit_logs_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
