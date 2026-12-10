-- Add missing department enum values for Education, Gallery, and News
ALTER TYPE "CityDepartmentCode" ADD VALUE IF NOT EXISTS 'EDUCATION';
ALTER TYPE "CityDepartmentCode" ADD VALUE IF NOT EXISTS 'GALLERY';
ALTER TYPE "CityDepartmentCode" ADD VALUE IF NOT EXISTS 'NEWS';

-- Extend ContactInquiry for admin inbox tracking & city attribution
ALTER TABLE "contact_inquiries"
  ADD COLUMN IF NOT EXISTS "city_name" TEXT,
  ADD COLUMN IF NOT EXISTS "admin_note" TEXT,
  ADD COLUMN IF NOT EXISTS "responded_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "responded_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Extend Mentorship for member session requests
ALTER TABLE "mentorships"
  ADD COLUMN IF NOT EXISTS "mentee_name" TEXT,
  ADD COLUMN IF NOT EXISTS "request_message" TEXT;
