ALTER TABLE "activity_events" ADD COLUMN "club_change" jsonb;--> statement-breakpoint
ALTER TABLE "club_settings" ADD COLUMN "brand" text;--> statement-breakpoint
ALTER TABLE "tier_versions" ADD COLUMN "presentation" jsonb;