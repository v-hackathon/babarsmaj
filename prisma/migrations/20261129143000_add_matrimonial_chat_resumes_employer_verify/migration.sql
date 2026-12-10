ALTER TYPE "JobApplicationStatus" ADD VALUE IF NOT EXISTS 'INTERVIEW_COMPLETED';

ALTER TABLE "matrimonial_profiles"
ADD COLUMN IF NOT EXISTS "rules_accepted" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "employer_profiles"
ADD COLUMN IF NOT EXISTS "logo_key" TEXT,
ADD COLUMN IF NOT EXISTS "verification_doc_key" TEXT,
ADD COLUMN IF NOT EXISTS "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS "verification_note" TEXT;

UPDATE "employer_profiles"
SET "verification_status" = 'VERIFIED'
WHERE "is_verified" = true AND "verification_status" = 'PENDING';

CREATE TABLE IF NOT EXISTS "matrimonial_matches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "profile_a_id" UUID NOT NULL,
  "profile_b_id" UUID NOT NULL,
  "matched_by_interest_id" UUID,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "matrimonial_matches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "matrimonial_matches_profile_a_id_profile_b_id_key" ON "matrimonial_matches"("profile_a_id", "profile_b_id");
CREATE INDEX IF NOT EXISTS "matrimonial_matches_profile_a_id_idx" ON "matrimonial_matches"("profile_a_id");
CREATE INDEX IF NOT EXISTS "matrimonial_matches_profile_b_id_idx" ON "matrimonial_matches"("profile_b_id");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'matrimonial_matches_profile_a_id_fkey') THEN
    ALTER TABLE "matrimonial_matches" ADD CONSTRAINT "matrimonial_matches_profile_a_id_fkey"
      FOREIGN KEY ("profile_a_id") REFERENCES "matrimonial_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'matrimonial_matches_profile_b_id_fkey') THEN
    ALTER TABLE "matrimonial_matches" ADD CONSTRAINT "matrimonial_matches_profile_b_id_fkey"
      FOREIGN KEY ("profile_b_id") REFERENCES "matrimonial_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "matrimonial_conversations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "match_id" UUID NOT NULL,
  "is_blocked" BOOLEAN NOT NULL DEFAULT false,
  "blocked_by_member_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "matrimonial_conversations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "matrimonial_conversations_match_id_key" ON "matrimonial_conversations"("match_id");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'matrimonial_conversations_match_id_fkey') THEN
    ALTER TABLE "matrimonial_conversations" ADD CONSTRAINT "matrimonial_conversations_match_id_fkey"
      FOREIGN KEY ("match_id") REFERENCES "matrimonial_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "matrimonial_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "conversation_id" UUID NOT NULL,
  "sender_member_id" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "matrimonial_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "matrimonial_messages_conversation_id_created_at_idx" ON "matrimonial_messages"("conversation_id", "created_at");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'matrimonial_messages_conversation_id_fkey') THEN
    ALTER TABLE "matrimonial_messages" ADD CONSTRAINT "matrimonial_messages_conversation_id_fkey"
      FOREIGN KEY ("conversation_id") REFERENCES "matrimonial_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "candidate_resumes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "member_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "storage_key" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "candidate_resumes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "candidate_resumes_member_id_is_default_idx" ON "candidate_resumes"("member_id", "is_default");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'candidate_resumes_member_id_fkey') THEN
    ALTER TABLE "candidate_resumes" ADD CONSTRAINT "candidate_resumes_member_id_fkey"
      FOREIGN KEY ("member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
