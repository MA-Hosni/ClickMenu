DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "menu_images") THEN
    RAISE EXCEPTION 'Reset disposable image data with scripts/reset-disposable-image-data.mjs before applying the image lifecycle migration.';
  END IF;
END $$;--> statement-breakpoint
INSERT INTO "restaurant_catalogs" ("id", "payload", "revision", "updated_at")
VALUES (1, '{"settings":{"name":"The Hood","tagline":"","description":"","address":"","hours":"","publicUrl":""},"categories":[],"items":[],"revision":0}', 0, 0)
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
UPDATE "image_upload_capacity" SET "image_count" = 0;--> statement-breakpoint
ALTER TABLE "image_upload_capacity" RENAME COLUMN "id" TO "catalog_id";--> statement-breakpoint
ALTER TABLE "image_upload_capacity" DROP CONSTRAINT "image_upload_capacity_singleton_check";--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "catalog_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "status" text NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "upload_request_hash" text NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "content_sha256" text NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "ready_at" bigint;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "attached_at" bigint;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "detached_at" bigint;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "expires_at" bigint;--> statement-breakpoint
ALTER TABLE "menu_images" ADD COLUMN "cleanup_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "menu_images_catalog_upload_request_unique" ON "menu_images" ("catalog_id","upload_request_hash");--> statement-breakpoint
CREATE INDEX "menu_images_expired_idx" ON "menu_images" ("expires_at") WHERE "status" IN ('uploading', 'provisional');--> statement-breakpoint
CREATE INDEX "menu_images_delete_pending_idx" ON "menu_images" ("created_at") WHERE "status" = 'delete_pending';--> statement-breakpoint
ALTER TABLE "image_upload_capacity" ADD CONSTRAINT "image_upload_capacity_catalog_id_restaurant_catalogs_id_fkey" FOREIGN KEY ("catalog_id") REFERENCES "restaurant_catalogs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_catalog_id_restaurant_catalogs_id_fkey" FOREIGN KEY ("catalog_id") REFERENCES "restaurant_catalogs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_id_check" CHECK ("id" ~ '^[a-f0-9]{32}$');--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_content_type_check" CHECK ("content_type" IN ('image/jpeg', 'image/png', 'image/webp'));--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_byte_length_check" CHECK ("byte_length" BETWEEN 1 AND 700000);--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_status_check" CHECK ("status" IN ('uploading', 'provisional', 'attached', 'delete_pending'));--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_upload_hash_check" CHECK ("upload_request_hash" ~ '^[a-f0-9]{64}$');--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_content_hash_check" CHECK ("content_sha256" ~ '^[a-f0-9]{64}$');--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_cleanup_attempts_check" CHECK ("cleanup_attempts" >= 0);

--> statement-breakpoint
ALTER TABLE "menu_images" ADD CONSTRAINT "menu_images_object_key_check" CHECK ("object_key" ~ '^menu-images/[a-f0-9]{32}$');