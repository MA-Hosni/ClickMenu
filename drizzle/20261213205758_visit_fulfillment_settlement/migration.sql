CREATE TABLE "activity_events" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"actor_kind" text NOT NULL,
	"device_ref" text,
	"action" text NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" text NOT NULL,
	"outcome" text NOT NULL,
	"reason" text,
	"command_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistance_requests" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"visit_id" text NOT NULL,
	"participant_id" text NOT NULL,
	"type" text NOT NULL,
	"state" text NOT NULL,
	"revision" bigint DEFAULT 1 NOT NULL,
	"acknowledged_at" bigint,
	"last_reminder_at" bigint,
	"resolved_at" bigint,
	CONSTRAINT "assistance_valid" CHECK (revision > 0 AND type IN ('waiter','water','cutlery','bill','other') AND state IN ('requested','acknowledged','resolved','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "cancellation_requests" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"fulfillment_id" text NOT NULL,
	"requester_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"status" text NOT NULL,
	"revision" bigint DEFAULT 1 NOT NULL,
	"decided_at" bigint,
	"reason" text,
	CONSTRAINT "cancellation_valid" CHECK (quantity > 0 AND revision > 0 AND status IN ('pending','approved','rejected') AND (status = 'pending') = (decided_at IS NULL))
);
--> statement-breakpoint
CREATE TABLE "command_receipts" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"actor_scope" text NOT NULL,
	"operation" text NOT NULL,
	"key_digest" text NOT NULL,
	"request_digest" text NOT NULL,
	"resource_id" text NOT NULL,
	"result_revision" bigint NOT NULL,
	"response_code" integer NOT NULL,
	CONSTRAINT "command_receipts_actor_scope_operation_key_digest_unique" UNIQUE("actor_scope","operation","key_digest"),
	CONSTRAINT "receipt_valid" CHECK (key_digest ~ '^[0-9a-f]{64}$' AND request_digest ~ '^[0-9a-f]{64}$' AND result_revision > 0 AND response_code BETWEEN 100 AND 599)
);
--> statement-breakpoint
CREATE TABLE "order_item_events" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"line_id" text NOT NULL,
	"fulfillment_id" text NOT NULL,
	"from_state" text,
	"to_state" text NOT NULL,
	"quantity" integer NOT NULL,
	"actor_ref" text NOT NULL,
	"reason" text,
	"command_id" text NOT NULL,
	CONSTRAINT "event_valid" CHECK (quantity > 0 AND to_state IN ('pending','confirmed','preparing','ready','served','rejected','cancelled','discarded') AND from_state IN ('pending','confirmed','preparing','ready','served','rejected','cancelled','discarded'))
);
--> statement-breakpoint
CREATE TABLE "order_item_fulfillments" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"line_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"state" text NOT NULL,
	"revision" bigint DEFAULT 1 NOT NULL,
	"changed_at" bigint NOT NULL,
	CONSTRAINT "order_item_fulfillments_line_id_id_unique" UNIQUE("line_id","id"),
	CONSTRAINT "fulfillment_valid" CHECK (quantity > 0 AND revision > 0 AND state IN ('pending','confirmed','preparing','ready','served','rejected','cancelled','discarded'))
);
--> statement-breakpoint
CREATE TABLE "participant_credentials" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"participant_id" text NOT NULL,
	"digest" text NOT NULL UNIQUE,
	"issued_at" bigint NOT NULL,
	"revoked_at" bigint,
	CONSTRAINT "credential_digest" CHECK (digest ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "payment_items" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"visit_id" text NOT NULL,
	"payment_id" text NOT NULL,
	"line_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_millimes" bigint NOT NULL,
	"total_millimes" bigint NOT NULL,
	"snapshot" jsonb NOT NULL,
	CONSTRAINT "payment_items_payment_id_line_id_unique" UNIQUE("payment_id","line_id"),
	CONSTRAINT "allocation_valid" CHECK (quantity > 0 AND unit_millimes BETWEEN 0 AND 9007199254740991 AND total_millimes BETWEEN 0 AND 9007199254740991 AND total_millimes = quantity * unit_millimes AND jsonb_typeof(snapshot)='object')
);
--> statement-breakpoint
CREATE TABLE "payment_reversals" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"amount_millimes" bigint NOT NULL,
	"device_id" text NOT NULL,
	"command_id" text NOT NULL UNIQUE,
	"payment_id" text NOT NULL UNIQUE,
	"reason" text NOT NULL,
	CONSTRAINT "reversal_reason" CHECK (btrim(reason) <> '')
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"amount_millimes" bigint NOT NULL,
	"device_id" text NOT NULL,
	"command_id" text NOT NULL UNIQUE,
	"visit_id" text NOT NULL,
	"bill_revision" bigint NOT NULL,
	"item_count" integer NOT NULL,
	"method" text NOT NULL,
	"cash_received_millimes" bigint,
	CONSTRAINT "payments_visit_id_bill_revision_unique" UNIQUE("visit_id","bill_revision"),
	CONSTRAINT "payments_visit_id_id_unique" UNIQUE("visit_id","id"),
	CONSTRAINT "payments_id_amount_millimes_unique" UNIQUE("id","amount_millimes"),
	CONSTRAINT "payment_valid" CHECK (bill_revision > 0 AND method IN ('cash','card','other') AND amount_millimes > 0 AND amount_millimes BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "payment_cash" CHECK (cash_received_millimes IS NULL OR (method='cash' AND cash_received_millimes >= amount_millimes AND cash_received_millimes BETWEEN 0 AND 9007199254740991))
);
--> statement-breakpoint
CREATE TABLE "preparation_stations" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"name" text NOT NULL UNIQUE,
	"enabled" boolean DEFAULT true NOT NULL,
	"revision" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "station_valid" CHECK (revision > 0 AND btrim(name) <> '')
);
--> statement-breakpoint
CREATE TABLE "realtime_outbox" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"event_type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"version" bigint NOT NULL,
	"audience" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" bigint NOT NULL,
	"lease_until" bigint,
	"delivered_at" bigint,
	CONSTRAINT "outbox_valid" CHECK (attempts >= 0 AND version > 0)
);
--> statement-breakpoint
CREATE TABLE "restaurant_settings" (
	"id" integer PRIMARY KEY DEFAULT 1,
	"revision" bigint DEFAULT 1 NOT NULL,
	"mode" text NOT NULL,
	"timezone" text NOT NULL,
	"thresholds" jsonb NOT NULL,
	"assistance_policy" jsonb NOT NULL,
	"limits" jsonb NOT NULL,
	CONSTRAINT "settings_valid" CHECK (id=1 AND revision > 0 AND mode IN ('open','paused','closed') AND btrim(timezone) <> '' AND jsonb_typeof(thresholds)='object' AND jsonb_typeof(assistance_policy)='object' AND jsonb_typeof(limits)='object')
);
--> statement-breakpoint
CREATE TABLE "table_visits" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"state" text DEFAULT 'open' NOT NULL,
	"ordering_gate" text DEFAULT 'open' NOT NULL,
	"revision" bigint DEFAULT 1 NOT NULL,
	"bill_revision" bigint DEFAULT 1 NOT NULL,
	"last_activity_at" bigint NOT NULL,
	"requested_at" bigint,
	"requested_by" text,
	"closed_at" bigint,
	"closure_kind" text,
	"reason" text,
	"unresolved_millimes" bigint,
	CONSTRAINT "visit_state" CHECK (state IN ('open','bill_requested','closed','exceptional')),
	CONSTRAINT "visit_gate" CHECK (ordering_gate IN ('open','locked') AND (state = 'open' OR ordering_gate = 'locked')),
	CONSTRAINT "visit_revisions" CHECK (revision > 0 AND bill_revision > 0),
	CONSTRAINT "visit_request" CHECK (state <> 'bill_requested' OR requested_at IS NOT NULL),
	CONSTRAINT "visit_terminal" CHECK ((closed_at IS NOT NULL) = (state IN ('closed','exceptional'))),
	CONSTRAINT "visit_exception" CHECK (state <> 'exceptional' OR (closure_kind IN ('walkout','waiver','erroneous','other') AND closure_kind IS NOT NULL AND reason IS NOT NULL AND btrim(reason) <> '' AND unresolved_millimes IS NOT NULL)),
	CONSTRAINT "visit_balance" CHECK (unresolved_millimes BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "visit_join_requests" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"table_id" text NOT NULL,
	"qr_version" integer NOT NULL,
	"generation" bigint NOT NULL,
	"device_digest" text NOT NULL,
	"match_number" text NOT NULL,
	"nickname" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"expires_at" bigint NOT NULL,
	"decided_at" bigint,
	"participant_id" text,
	"encrypted_exchange" text,
	"exchange_expires_at" bigint,
	CONSTRAINT "join_shape" CHECK (qr_version > 0 AND generation > 0 AND device_digest ~ '^[0-9a-f]{64}$' AND match_number ~ '^[0-9]{4}$' AND expires_at = created_at + 300000 AND (nickname IS NULL OR length(nickname) <= 40)),
	CONSTRAINT "join_state" CHECK (state IN ('pending','approved','rejected','expired') AND (state = 'pending') = (decided_at IS NULL) AND (state = 'approved') = (participant_id IS NOT NULL)),
	CONSTRAINT "join_exchange" CHECK ((encrypted_exchange IS NULL) = (exchange_expires_at IS NULL) AND (encrypted_exchange IS NULL OR state = 'approved'))
);
--> statement-breakpoint
CREATE TABLE "visit_participants" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"visit_id" text NOT NULL,
	"assignment_id" text NOT NULL,
	"guest_number" integer NOT NULL,
	"nickname" text,
	"revoked_at" bigint,
	CONSTRAINT "visit_participants_visit_id_guest_number_unique" UNIQUE("visit_id","guest_number"),
	CONSTRAINT "visit_participants_visit_id_id_unique" UNIQUE("visit_id","id"),
	CONSTRAINT "guest_details" CHECK (guest_number > 0 AND (nickname IS NULL OR length(nickname) <= 40))
);
--> statement-breakpoint
CREATE TABLE "visit_tables" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"visit_id" text NOT NULL,
	"table_id" text NOT NULL,
	"generation" bigint NOT NULL,
	"assigned_at" bigint NOT NULL,
	"released_at" bigint,
	CONSTRAINT "visit_tables_visit_id_id_unique" UNIQUE("visit_id","id"),
	CONSTRAINT "visit_tables_visit_id_id_table_id_unique" UNIQUE("visit_id","id","table_id"),
	CONSTRAINT "visit_tables_table_id_generation_unique" UNIQUE("table_id","generation"),
	CONSTRAINT "assignment_period" CHECK (generation > 0 AND released_at >= assigned_at)
);
--> statement-breakpoint
ALTER TABLE "dine_in_order_items" ADD COLUMN "visit_id" text;--> statement-breakpoint
ALTER TABLE "dine_in_order_items" ADD COLUMN "station_id_snapshot" text;--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD COLUMN "visit_id" text;--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD COLUMN "assignment_id" text;--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD COLUMN "participant_id" text;--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD COLUMN "revision" bigint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "restaurant_tables" ADD COLUMN "occupancy_generation" bigint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "device_id" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "device_label" text;--> statement-breakpoint
ALTER TABLE "dine_in_order_items" ADD CONSTRAINT "dine_in_order_items_visit_id_id_unique" UNIQUE("visit_id","id");--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD CONSTRAINT "dine_in_orders_visit_id_id_unique" UNIQUE("visit_id","id");--> statement-breakpoint
CREATE INDEX "target_history" ON "activity_events" ("target_kind","target_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "active_assistance" ON "assistance_requests" ("visit_id","type") WHERE state IN ('requested','acknowledged');--> statement-breakpoint
CREATE UNIQUE INDEX "pending_group_request" ON "cancellation_requests" ("fulfillment_id") WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX "line_history" ON "order_item_events" ("line_id","created_at");--> statement-breakpoint
CREATE INDEX "fulfillment_queue" ON "order_item_fulfillments" ("state","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_active_credential" ON "participant_credentials" ("participant_id") WHERE revoked_at IS NULL;--> statement-breakpoint
CREATE INDEX "line_allocations" ON "payment_items" ("line_id");--> statement-breakpoint
CREATE INDEX "outbox_due" ON "realtime_outbox" ("next_attempt_at") WHERE delivered_at IS NULL;--> statement-breakpoint
CREATE INDEX "visits_activity" ON "table_visits" ("state","last_activity_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pending_join_device" ON "visit_join_requests" ("table_id","device_digest") WHERE state = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "pending_join_number" ON "visit_join_requests" ("table_id","match_number") WHERE state = 'pending';--> statement-breakpoint
CREATE INDEX "join_expiry" ON "visit_join_requests" ("state","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_active_visit_per_table" ON "visit_tables" ("table_id") WHERE released_at IS NULL;--> statement-breakpoint
CREATE INDEX "visit_assignments" ON "visit_tables" ("visit_id","assigned_at");--> statement-breakpoint
ALTER TABLE "assistance_requests" ADD CONSTRAINT "assistance_requests_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "assistance_requests" ADD CONSTRAINT "assistance_guest" FOREIGN KEY ("visit_id","participant_id") REFERENCES "visit_participants"("visit_id","id");--> statement-breakpoint
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_2agYABM7pG9y_fkey" FOREIGN KEY ("fulfillment_id") REFERENCES "order_item_fulfillments"("id");--> statement-breakpoint
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_requester_id_visit_participants_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "visit_participants"("id");--> statement-breakpoint
ALTER TABLE "dine_in_order_items" ADD CONSTRAINT "dine_in_order_items_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "dine_in_order_items" ADD CONSTRAINT "line_ticket" FOREIGN KEY ("visit_id","order_id") REFERENCES "dine_in_orders"("visit_id","id");--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD CONSTRAINT "dine_in_orders_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD CONSTRAINT "ticket_participant" FOREIGN KEY ("visit_id","participant_id") REFERENCES "visit_participants"("visit_id","id");--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD CONSTRAINT "ticket_assignment" FOREIGN KEY ("visit_id","assignment_id","table_id") REFERENCES "visit_tables"("visit_id","id","table_id");--> statement-breakpoint
ALTER TABLE "order_item_events" ADD CONSTRAINT "order_item_events_line_id_dine_in_order_items_id_fkey" FOREIGN KEY ("line_id") REFERENCES "dine_in_order_items"("id");--> statement-breakpoint
ALTER TABLE "order_item_events" ADD CONSTRAINT "order_item_events_wi6stJJ0Z3wS_fkey" FOREIGN KEY ("fulfillment_id") REFERENCES "order_item_fulfillments"("id");--> statement-breakpoint
ALTER TABLE "order_item_events" ADD CONSTRAINT "event_group" FOREIGN KEY ("line_id","fulfillment_id") REFERENCES "order_item_fulfillments"("line_id","id");--> statement-breakpoint
ALTER TABLE "order_item_fulfillments" ADD CONSTRAINT "order_item_fulfillments_line_id_dine_in_order_items_id_fkey" FOREIGN KEY ("line_id") REFERENCES "dine_in_order_items"("id");--> statement-breakpoint
ALTER TABLE "participant_credentials" ADD CONSTRAINT "participant_credentials_rXIaenoz6MLB_fkey" FOREIGN KEY ("participant_id") REFERENCES "visit_participants"("id");--> statement-breakpoint
ALTER TABLE "payment_items" ADD CONSTRAINT "payment_items_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "payment_items" ADD CONSTRAINT "payment_items_line_id_dine_in_order_items_id_fkey" FOREIGN KEY ("line_id") REFERENCES "dine_in_order_items"("id");--> statement-breakpoint
ALTER TABLE "payment_items" ADD CONSTRAINT "allocation_payment" FOREIGN KEY ("visit_id","payment_id") REFERENCES "payments"("visit_id","id");--> statement-breakpoint
ALTER TABLE "payment_items" ADD CONSTRAINT "allocation_line" FOREIGN KEY ("visit_id","line_id") REFERENCES "dine_in_order_items"("visit_id","id");--> statement-breakpoint
ALTER TABLE "payment_reversals" ADD CONSTRAINT "full_reversal" FOREIGN KEY ("payment_id","amount_millimes") REFERENCES "payments"("id","amount_millimes");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "visit_join_requests" ADD CONSTRAINT "visit_join_requests_table_id_restaurant_tables_id_fkey" FOREIGN KEY ("table_id") REFERENCES "restaurant_tables"("id");--> statement-breakpoint
ALTER TABLE "visit_join_requests" ADD CONSTRAINT "visit_join_requests_participant_id_visit_participants_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "visit_participants"("id");--> statement-breakpoint
ALTER TABLE "visit_participants" ADD CONSTRAINT "visit_participants_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "visit_participants" ADD CONSTRAINT "participant_assignment" FOREIGN KEY ("visit_id","assignment_id") REFERENCES "visit_tables"("visit_id","id");--> statement-breakpoint
ALTER TABLE "visit_tables" ADD CONSTRAINT "visit_tables_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "visit_tables" ADD CONSTRAINT "visit_tables_table_id_restaurant_tables_id_fkey" FOREIGN KEY ("table_id") REFERENCES "restaurant_tables"("id");--> statement-breakpoint
ALTER TABLE "dine_in_orders" ADD CONSTRAINT "ticket_origin" CHECK (revision > 0 AND num_nonnulls(visit_id, assignment_id, participant_id, origin) IN (0, 4) AND (origin IS NULL OR origin IN ('guest','staff')));--> statement-breakpoint
ALTER TABLE "restaurant_tables" ADD CONSTRAINT "tables_generation" CHECK (occupancy_generation > 0);
--> statement-breakpoint
-- Handwritten D02 invariants beyond the Drizzle snapshot.
CREATE FUNCTION preserve_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'immutable history: %', TG_TABLE_NAME USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['dine_in_order_items','payments','payment_items',
      'payment_reversals','order_item_events','activity_events','command_receipts']
  LOOP
    EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON %I
      FOR EACH ROW EXECUTE FUNCTION preserve_history()', relation_name);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE TRIGGER fixed_group_line BEFORE UPDATE OF line_id ON order_item_fulfillments
  FOR EACH ROW WHEN (OLD.line_id IS DISTINCT FROM NEW.line_id) EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
-- Command handlers lock all affected lines in sorted order before mutation.
-- Serialize final counts on the original line even for a direct insert.
CREATE FUNCTION verify_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target text;
  original dine_in_order_items%ROWTYPE;
  units bigint;
  chargeable bigint;
  allocated bigint;
BEGIN
  IF TG_TABLE_NAME = 'dine_in_order_items' THEN target := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN target := OLD.line_id;
  ELSE target := NEW.line_id;
  END IF;
  SELECT * INTO STRICT original FROM dine_in_order_items WHERE id = target FOR NO KEY UPDATE;
  -- A nullable composite FK alone would let a visit ticket omit its line scope.
  IF original.visit_id IS NULL THEN
    IF TG_TABLE_NAME <> 'dine_in_order_items' OR EXISTS (
      SELECT FROM dine_in_orders WHERE id = original.order_id AND visit_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'missing line visit' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
  END IF;
  SELECT sum(quantity), sum(quantity) FILTER (WHERE state IN
    ('confirmed','preparing','ready','served','discarded'))
    INTO units, chargeable FROM order_item_fulfillments WHERE line_id = target;
  IF units IS DISTINCT FROM original.quantity THEN
    RAISE EXCEPTION 'incomplete fulfillment allocation' USING ERRCODE = '23514';
  END IF;
  SELECT sum(i.quantity) INTO allocated FROM payment_items i
    WHERE i.line_id = target AND NOT EXISTS
      (SELECT FROM payment_reversals r WHERE r.payment_id = i.payment_id);
  IF allocated > coalesce(chargeable,0) THEN
    RAISE EXCEPTION 'paid quantity exceeds chargeable quantity' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER line_total AFTER INSERT ON dine_in_order_items
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_line();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER split_total AFTER INSERT OR UPDATE OR DELETE ON order_item_fulfillments
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_line();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER allocation_total AFTER INSERT ON payment_items
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_line();
--> statement-breakpoint
CREATE FUNCTION verify_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target text;
BEGIN
  IF TG_TABLE_NAME = 'payments' THEN target := NEW.id;
  ELSE target := NEW.payment_id;
  END IF;
  -- The immutable header fixes the number of detail rows, including free items.
  -- Once committed, even a single additional row exceeds that count.
  IF (SELECT ROW(item_count::bigint, amount_millimes::numeric) FROM payments WHERE id = target)
    IS DISTINCT FROM
    (SELECT ROW(count(*), sum(total_millimes)) FROM payment_items WHERE payment_id = target)
    OR EXISTS (SELECT FROM payment_items i JOIN dine_in_order_items l ON l.id = i.line_id
      WHERE i.payment_id = target AND i.unit_millimes <> l.unit_price_millimes)
  THEN
    RAISE EXCEPTION 'payment snapshot mismatch' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER receipt_total AFTER INSERT ON payments
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_receipt();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER receipt_detail AFTER INSERT ON payment_items
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_receipt();
--> statement-breakpoint
CREATE TRIGGER fixed_ticket BEFORE UPDATE OF visit_id, assignment_id, participant_id,
  table_id, table_label_snapshot, origin, subtotal_millimes, total_millimes ON dine_in_orders
  FOR EACH ROW EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
CREATE TRIGGER terminal_visit BEFORE UPDATE OF state ON table_visits
  FOR EACH ROW WHEN (OLD.state IN ('closed','exceptional') AND OLD.state <> NEW.state)
  EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
-- Hold the selected confirmed split until staff decide. Both sides are checked
-- against their final state so approval and cancellation can commit together.
CREATE FUNCTION verify_hold() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target text;
BEGIN
  IF TG_TABLE_NAME = 'cancellation_requests' THEN target := NEW.fulfillment_id;
  ELSE target := NEW.id;
  END IF;
  PERFORM FROM order_item_fulfillments WHERE id = target FOR NO KEY UPDATE;
  IF EXISTS (
    SELECT FROM cancellation_requests c
      JOIN order_item_fulfillments f ON f.id = c.fulfillment_id
      JOIN dine_in_order_items l ON l.id = f.line_id
      JOIN dine_in_orders o ON o.id = l.order_id
      WHERE f.id = target AND (o.participant_id <> c.requester_id OR
        (c.status = 'pending' AND (f.quantity <> c.quantity OR f.state <> 'confirmed')))
  ) THEN
    RAISE EXCEPTION 'invalid cancellation hold' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER check_request AFTER INSERT OR UPDATE ON cancellation_requests
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_hold();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER check_hold AFTER UPDATE ON order_item_fulfillments
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_hold();
