CREATE TABLE "visit_members" (
	"visit_id" text PRIMARY KEY,
	"member_id" text NOT NULL,
	"source" text NOT NULL,
	"linked_at" bigint NOT NULL,
	"order_id" text,
	"command_id" text,
	CONSTRAINT "visit_member_pair" UNIQUE("visit_id","member_id"),
	CONSTRAINT "visit_member_origin" CHECK (linked_at >= 0 AND ((source = 'automatic' AND order_id IS NOT NULL AND command_id IS NULL) OR (source = 'cashier' AND order_id IS NULL AND command_id IS NOT NULL)))
);
--> statement-breakpoint
CREATE INDEX "visit_member_history" ON "visit_members" ("member_id","linked_at","visit_id");--> statement-breakpoint
ALTER TABLE "visit_members" ADD CONSTRAINT "visit_members_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "visit_members" ADD CONSTRAINT "visit_members_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "visit_members" ADD CONSTRAINT "visit_members_command_id_command_receipts_id_fkey" FOREIGN KEY ("command_id") REFERENCES "command_receipts"("id") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "visit_members" ADD CONSTRAINT "visit_members_visit_id_order_id_dine_in_orders_visit_id_id_fkey" FOREIGN KEY ("visit_id","order_id") REFERENCES "dine_in_orders"("visit_id","id");
--> statement-breakpoint
CREATE TRIGGER immutable_visit_member BEFORE UPDATE OR DELETE ON visit_members
  FOR EACH ROW EXECUTE FUNCTION preserve_history();
