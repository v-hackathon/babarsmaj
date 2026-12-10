-- CreateEnum
CREATE TYPE "MatrimonialPhotoStatus" AS ENUM ('PENDING', 'PROCESSING', 'APPROVED', 'REJECTED', 'DELETED');

-- AlterTable
ALTER TABLE "matrimonial_photos"
  ADD COLUMN "mime_type" TEXT NOT NULL DEFAULT 'image/jpeg',
  ADD COLUMN "size_bytes" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "original_file_name" TEXT,
  ADD COLUMN "status" "MatrimonialPhotoStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "rejection_reason" TEXT,
  ADD COLUMN "moderated_by_id" UUID,
  ADD COLUMN "deleted_at" TIMESTAMP(3),
  ADD COLUMN "deleted_by_id" UUID,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill existing approved photos
UPDATE "matrimonial_photos"
SET "status" = 'APPROVED'
WHERE "is_approved" = true;

-- CreateTable
CREATE TABLE "matrimonial_photo_moderation_logs" (
  "id" UUID NOT NULL,
  "photo_id" UUID NOT NULL,
  "actor_id" UUID,
  "from_status" "MatrimonialPhotoStatus",
  "to_status" "MatrimonialPhotoStatus" NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "matrimonial_photo_moderation_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "matrimonial_photos_status_created_at_idx" ON "matrimonial_photos"("status", "created_at");
CREATE INDEX "matrimonial_photos_deleted_at_idx" ON "matrimonial_photos"("deleted_at");
CREATE INDEX "matrimonial_photo_moderation_logs_photo_id_created_at_idx" ON "matrimonial_photo_moderation_logs"("photo_id", "created_at");

-- AddForeignKey
ALTER TABLE "matrimonial_photos"
  ADD CONSTRAINT "matrimonial_photos_moderated_by_id_fkey"
  FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "matrimonial_photos"
  ADD CONSTRAINT "matrimonial_photos_deleted_by_id_fkey"
  FOREIGN KEY ("deleted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "matrimonial_photo_moderation_logs"
  ADD CONSTRAINT "matrimonial_photo_moderation_logs_photo_id_fkey"
  FOREIGN KEY ("photo_id") REFERENCES "matrimonial_photos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "matrimonial_photo_moderation_logs"
  ADD CONSTRAINT "matrimonial_photo_moderation_logs_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
