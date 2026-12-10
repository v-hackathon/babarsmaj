-- CreateEnum
CREATE TYPE "CommunityPostCategory" AS ENUM ('COMMUNITY_UPDATES', 'STUDENT_ACHIEVEMENTS', 'JOB_OPPORTUNITIES', 'EDUCATIONAL_INFORMATION', 'EVENTS_ACTIVITIES', 'PHOTOS_VIDEOS', 'GENERAL_INFO');

-- CreateEnum
CREATE TYPE "CommunityPostVisibility" AS ENUM ('PUBLIC', 'VERIFIED_MEMBERS');

-- CreateEnum
CREATE TYPE "CommunityPostStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REMOVED');

-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('IMAGE', 'VIDEO_UPLOAD', 'YOUTUBE_VIDEO', 'YOUTUBE_LIVE');

-- CreateEnum
CREATE TYPE "LiveEventStatus" AS ENUM ('UPCOMING', 'LIVE', 'COMPLETED');

-- CreateTable
CREATE TABLE "community_posts" (
    "id" UUID NOT NULL,
    "author_member_id" UUID NOT NULL,
    "category" "CommunityPostCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "visibility" "CommunityPostVisibility" NOT NULL DEFAULT 'PUBLIC',
    "status" "CommunityPostStatus" NOT NULL DEFAULT 'APPROVED',
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "media_urls_json" JSONB,
    "moderation_note" TEXT,
    "moderated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_post_likes" (
    "post_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_post_likes_pkey" PRIMARY KEY ("post_id","member_id")
);

-- CreateTable
CREATE TABLE "community_post_comments" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "community_post_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_post_reports" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "reporter_member_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_note" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_post_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_categories" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_gu" TEXT NOT NULL,
    "name_hi" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gallery_albums" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "category_id" UUID NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_gu" TEXT,
    "title_hi" TEXT,
    "description_en" TEXT,
    "description_gu" TEXT,
    "description_hi" TEXT,
    "event_date" DATE,
    "cover_key" TEXT,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gallery_albums_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gallery_media" (
    "id" UUID NOT NULL,
    "album_id" UUID,
    "category_id" UUID NOT NULL,
    "media_kind" "MediaKind" NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_gu" TEXT,
    "title_hi" TEXT,
    "description_en" TEXT,
    "description_gu" TEXT,
    "description_hi" TEXT,
    "storage_key" TEXT,
    "thumbnail_key" TEXT,
    "external_url" TEXT,
    "youtube_id" TEXT,
    "event_date" DATE,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "uploaded_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "gallery_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_events" (
    "id" UUID NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_gu" TEXT,
    "title_hi" TEXT,
    "description_en" TEXT,
    "description_gu" TEXT,
    "description_hi" TEXT,
    "youtube_url" TEXT NOT NULL,
    "youtube_id" TEXT NOT NULL,
    "thumbnail_key" TEXT,
    "status" "LiveEventStatus" NOT NULL DEFAULT 'UPCOMING',
    "scheduled_start_at" TIMESTAMP(3) NOT NULL,
    "scheduled_end_at" TIMESTAMP(3),
    "category_slug" TEXT NOT NULL DEFAULT 'live-events',
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "live_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "community_posts_status_visibility_category_idx" ON "community_posts"("status", "visibility", "category");

-- CreateIndex
CREATE INDEX "community_posts_is_featured_created_at_idx" ON "community_posts"("is_featured", "created_at");

-- CreateIndex
CREATE INDEX "community_post_comments_post_id_created_at_idx" ON "community_post_comments"("post_id", "created_at");

-- CreateIndex
CREATE INDEX "community_post_reports_post_id_status_idx" ON "community_post_reports"("post_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "media_categories_slug_key" ON "media_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "gallery_albums_slug_key" ON "gallery_albums"("slug");

-- CreateIndex
CREATE INDEX "gallery_albums_category_id_is_published_idx" ON "gallery_albums"("category_id", "is_published");

-- CreateIndex
CREATE INDEX "gallery_media_category_id_media_kind_is_published_idx" ON "gallery_media"("category_id", "media_kind", "is_published");

-- CreateIndex
CREATE INDEX "gallery_media_is_featured_is_published_idx" ON "gallery_media"("is_featured", "is_published");

-- CreateIndex
CREATE INDEX "live_events_status_is_published_scheduled_start_at_idx" ON "live_events"("status", "is_published", "scheduled_start_at");

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_author_member_id_fkey" FOREIGN KEY ("author_member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_likes" ADD CONSTRAINT "community_post_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_likes" ADD CONSTRAINT "community_post_likes_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_comments" ADD CONSTRAINT "community_post_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_comments" ADD CONSTRAINT "community_post_comments_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_reports" ADD CONSTRAINT "community_post_reports_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_reports" ADD CONSTRAINT "community_post_reports_reporter_member_id_fkey" FOREIGN KEY ("reporter_member_id") REFERENCES "member_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "media_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_media" ADD CONSTRAINT "gallery_media_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "gallery_albums"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_media" ADD CONSTRAINT "gallery_media_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "media_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
