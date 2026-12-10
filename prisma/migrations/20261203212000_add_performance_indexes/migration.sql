-- Add composite indexes for homepage and public listing queries
CREATE INDEX IF NOT EXISTS "member_profiles_verification_status_deleted_at_idx" ON "member_profiles"("verification_status", "deleted_at");
CREATE INDEX IF NOT EXISTS "events_status_deleted_at_end_at_idx" ON "events"("status", "deleted_at", "end_at");
CREATE INDEX IF NOT EXISTS "banners_status_sort_order_idx" ON "banners"("status", "sort_order");
CREATE INDEX IF NOT EXISTS "community_posts_status_visibility_deleted_at_is_featured_cr_idx" ON "community_posts"("status", "visibility", "deleted_at", "is_featured", "created_at");
CREATE INDEX IF NOT EXISTS "gallery_media_is_published_deleted_at_asset_scope_is_featur_idx" ON "gallery_media"("is_published", "deleted_at", "asset_scope", "is_featured", "created_at");
