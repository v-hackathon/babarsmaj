ALTER TABLE "matrimonial_profiles"
ADD COLUMN IF NOT EXISTS "photo_share_consent" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "saved_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "member_id" UUID NOT NULL,
  "job_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "saved_jobs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "saved_jobs_member_id_job_id_key" ON "saved_jobs"("member_id", "job_id");
CREATE INDEX IF NOT EXISTS "saved_jobs_member_id_created_at_idx" ON "saved_jobs"("member_id", "created_at");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_jobs_member_id_fkey'
  ) THEN
    ALTER TABLE "saved_jobs"
      ADD CONSTRAINT "saved_jobs_member_id_fkey"
      FOREIGN KEY ("member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_jobs_job_id_fkey'
  ) THEN
    ALTER TABLE "saved_jobs"
      ADD CONSTRAINT "saved_jobs_job_id_fkey"
      FOREIGN KEY ("job_id") REFERENCES "job_listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
