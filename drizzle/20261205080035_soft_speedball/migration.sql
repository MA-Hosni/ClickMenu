ALTER TABLE "restaurant_tables" ADD COLUMN "qr_status" text;--> statement-breakpoint
UPDATE "restaurant_tables" SET "qr_status" = CASE WHEN "is_active" THEN 'active' ELSE 'inactive' END;--> statement-breakpoint
ALTER TABLE "restaurant_tables" ALTER COLUMN "qr_status" SET DEFAULT 'active';--> statement-breakpoint
ALTER TABLE "restaurant_tables" ALTER COLUMN "qr_status" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "restaurant_tables" DROP COLUMN "is_active";--> statement-breakpoint
ALTER TABLE "restaurant_tables" ALTER COLUMN "qr_token_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "restaurant_tables" ADD CONSTRAINT "restaurant_tables_qr_status_check" CHECK ("qr_status" IN ('active', 'inactive', 'deleted'));--> statement-breakpoint
ALTER TABLE "restaurant_tables" ADD CONSTRAINT "restaurant_tables_qr_credential_state_check" CHECK (("qr_status" IN ('active', 'inactive') AND "qr_token_hash" IS NOT NULL) OR ("qr_status" = 'deleted' AND "qr_token_hash" IS NULL AND "rotation_request_hash" IS NULL AND "rotation_token_ciphertext" IS NULL));
