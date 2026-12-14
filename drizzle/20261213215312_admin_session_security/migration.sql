ALTER TABLE "admin_credentials" ADD COLUMN "session_revision" bigint DEFAULT 1 NOT NULL;--> statement-breakpoint
-- Enforce new writes without inventing a device for historical sessions.
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_required" CHECK (device_id IS NOT NULL AND btrim(device_id) <> '') NOT VALID;
