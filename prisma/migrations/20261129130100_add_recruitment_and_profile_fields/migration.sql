-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "JobApplicationStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "JobApplicationStatus" ADD VALUE 'INTERVIEW_SCHEDULED';
ALTER TYPE "JobApplicationStatus" ADD VALUE 'SELECTED';
ALTER TYPE "JobApplicationStatus" ADD VALUE 'HIRED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "JobListingStatus" ADD VALUE 'DRAFT';
ALTER TYPE "JobListingStatus" ADD VALUE 'PAUSED';

-- AlterTable
ALTER TABLE "employer_profiles" ADD COLUMN     "contact_email" TEXT,
ADD COLUMN     "contact_phone" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "job_applications" ADD COLUMN     "contact_email" TEXT,
ADD COLUMN     "contact_phone" TEXT,
ADD COLUMN     "education_summary" TEXT,
ADD COLUMN     "experience_summary" TEXT,
ADD COLUMN     "extra_doc_key" TEXT,
ADD COLUMN     "internal_notes" TEXT,
ADD COLUMN     "resume_file_name" TEXT,
ADD COLUMN     "skills_summary" TEXT;

-- AlterTable
ALTER TABLE "job_listings" ADD COLUMN     "application_instructions" TEXT,
ADD COLUMN     "category_id" UUID,
ADD COLUMN     "posted_by_user_id" UUID,
ADD COLUMN     "requirements" TEXT,
ADD COLUMN     "responsibilities" TEXT,
ADD COLUMN     "skills_required" TEXT,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "vacancies" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "member_profiles" ADD COLUMN     "community_participation" TEXT,
ADD COLUMN     "interests" TEXT,
ADD COLUMN     "skills" TEXT;

-- CreateTable
CREATE TABLE "job_categories" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_gu" TEXT,
    "name_hi" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_profiles" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "headline" TEXT,
    "education" TEXT,
    "experience_years" TEXT,
    "skills" TEXT,
    "preferred_city" TEXT,
    "default_resume_key" TEXT,
    "default_resume_name" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_interviews" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'ONLINE',
    "location_or_url" TEXT,
    "interviewer" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_interviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_application_history" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "actor_id" UUID,
    "from_status" "JobApplicationStatus" NOT NULL,
    "to_status" "JobApplicationStatus" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_application_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recruitment_activities" (
    "id" UUID NOT NULL,
    "job_id" UUID,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "details" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recruitment_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_categories_slug_key" ON "job_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_profiles_member_id_key" ON "candidate_profiles"("member_id");

-- CreateIndex
CREATE INDEX "job_interviews_application_id_idx" ON "job_interviews"("application_id");

-- CreateIndex
CREATE INDEX "job_application_history_application_id_created_at_idx" ON "job_application_history"("application_id", "created_at");

-- CreateIndex
CREATE INDEX "recruitment_activities_job_id_created_at_idx" ON "recruitment_activities"("job_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "job_listings_slug_key" ON "job_listings"("slug");

-- AddForeignKey
ALTER TABLE "candidate_profiles" ADD CONSTRAINT "candidate_profiles_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_listings" ADD CONSTRAINT "job_listings_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "job_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_interviews" ADD CONSTRAINT "job_interviews_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "job_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_application_history" ADD CONSTRAINT "job_application_history_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "job_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recruitment_activities" ADD CONSTRAINT "recruitment_activities_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job_listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

