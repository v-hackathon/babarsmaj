-- Additive onboarding, secure OAuth pending links, and Android release channels
-- Safe rollback procedure is documented in the Phase 1 Architecture Report (never run automatically).

ALTER TYPE "OtpPurpose" ADD VALUE IF NOT EXISTS 'OAUTH_LINK_CONFIRM';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AppTarget') THEN
    CREATE TYPE "AppTarget" AS ENUM ('MEMBER_ANDROID', 'ADMIN_ANDROID');
  END IF;
END $$;

ALTER TABLE "member_profiles"
  ADD COLUMN IF NOT EXISTS "profile_completed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "profile_completed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "onboarding_step" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "website_admins"
  ADD COLUMN IF NOT EXISTS "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "onboarding_completed_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "oauth_pending_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'google',
  "provider_subject" TEXT NOT NULL,
  "provider_email" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "app_target" TEXT,
  "return_to" TEXT,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 5,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_pending_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_pending_links_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_pending_links_token_hash_key"
  ON "oauth_pending_links"("token_hash");
CREATE INDEX IF NOT EXISTS "oauth_pending_links_user_id_consumed_at_idx"
  ON "oauth_pending_links"("user_id", "consumed_at");
CREATE INDEX IF NOT EXISTS "oauth_pending_links_expires_at_idx"
  ON "oauth_pending_links"("expires_at");

CREATE TABLE IF NOT EXISTS "app_releases" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "app_target" "AppTarget" NOT NULL,
  "package_id" TEXT NOT NULL,
  "version_name" TEXT NOT NULL,
  "version_code" INTEGER NOT NULL,
  "min_supported_version_code" INTEGER NOT NULL DEFAULT 1,
  "is_mandatory" BOOLEAN NOT NULL DEFAULT false,
  "release_notes_en" TEXT NOT NULL,
  "release_notes_gu" TEXT,
  "release_notes_hi" TEXT,
  "apk_url" TEXT NOT NULL,
  "sha256_checksum" TEXT NOT NULL,
  "signing_cert_sha256" TEXT NOT NULL,
  "file_size_bytes" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "published_by_id" UUID,
  "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "app_releases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "app_releases_app_target_version_code_key"
  ON "app_releases"("app_target", "version_code");
CREATE INDEX IF NOT EXISTS "app_releases_app_target_is_active_version_code_idx"
  ON "app_releases"("app_target", "is_active", "version_code");

-- Preserve existing complete members ONLY when name, DOB, city/address, and explicit consent timestamps exist.
UPDATE "member_profiles" mp
SET
  "profile_completed" = true,
  "profile_completed_at" = COALESCE(mp."verified_at", mp."updated_at", CURRENT_TIMESTAMP),
  "onboarding_step" = 5
WHERE mp."deleted_at" IS NULL
  AND LENGTH(TRIM(mp."full_name")) >= 2
  AND mp."date_of_birth" IS NOT NULL
  AND (
    COALESCE(TRIM(mp."city"), '') <> ''
    OR EXISTS (
      SELECT 1
      FROM "member_addresses" ma
      WHERE ma."member_id" = mp."id"
        AND COALESCE(TRIM(ma."city"), '') <> ''
    )
  )
  AND EXISTS (
    SELECT 1
    FROM "users" u
    WHERE u."id" = mp."user_id"
      AND u."privacy_consent_at" IS NOT NULL
      AND u."terms_accepted_at" IS NOT NULL
  );

-- Preserve existing active admins so existing administrative access is uninterrupted.
UPDATE "website_admins"
SET
  "onboarding_completed" = true,
  "onboarding_completed_at" = COALESCE("appointed_at", "updated_at", CURRENT_TIMESTAMP)
WHERE "is_active" = true
  AND "onboarding_completed" = false;
