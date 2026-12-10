-- Extend ContentStatus & MediaKind enums and add Complete CMS columns + CmsRevision
ALTER TYPE "ContentStatus" ADD VALUE IF NOT EXISTS 'APPROVED';
ALTER TYPE "MediaKind" ADD VALUE IF NOT EXISTS 'DOCUMENT';
ALTER TYPE "MediaKind" ADD VALUE IF NOT EXISTS 'PDF';
ALTER TYPE "MediaKind" ADD VALUE IF NOT EXISTS 'BANNER';
ALTER TYPE "MediaKind" ADD VALUE IF NOT EXISTS 'LOGO';

ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "approved_by_id" UUID;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "published_by_id" UUID;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "image_url" TEXT;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "document_url" TEXT;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "document_name" TEXT;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "announcements_city_id_category_status_idx" ON "announcements"("city_id", "category", "status");

ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "page_type" TEXT NOT NULL DEFAULT 'CORE';
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "city_id" UUID;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "city_name" TEXT;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "author_id" UUID;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "approved_by_id" UUID;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_by_id" UUID;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "is_no_index" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "og_image_url" TEXT;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "seo_keywords" TEXT;
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMP(3);
ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "published_at" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "pages_status_page_type_sort_order_idx" ON "pages"("status", "page_type", "sort_order");
CREATE INDEX IF NOT EXISTS "pages_city_id_status_idx" ON "pages"("city_id", "status");

ALTER TABLE "page_translations" ADD COLUMN IF NOT EXISTS "body_html" TEXT;

ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "section_type" TEXT NOT NULL DEFAULT 'HERO';
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "city_id" UUID;
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMP(3);

ALTER TABLE "gallery_media" ADD COLUMN IF NOT EXISTS "asset_scope" TEXT NOT NULL DEFAULT 'GALLERY';
ALTER TABLE "gallery_media" ADD COLUMN IF NOT EXISTS "city_id" UUID;

CREATE TABLE IF NOT EXISTS "cms_revisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "snapshot_json" JSONB NOT NULL,
  "change_note" TEXT,
  "actor_id" UUID,
  "actor_name" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cms_revisions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "cms_revisions_entity_type_entity_id_created_at_idx" ON "cms_revisions"("entity_type", "entity_id", "created_at");
