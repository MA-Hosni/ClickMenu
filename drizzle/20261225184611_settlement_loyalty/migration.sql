CREATE TABLE "club_settings" (
	"id" integer PRIMARY KEY,
	"revision" bigint DEFAULT 1 NOT NULL,
	"policy" text NOT NULL,
	CONSTRAINT "single_club" CHECK (id=1 AND revision>0)
);
--> statement-breakpoint
CREATE TABLE "issued_rewards" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"member_id" text NOT NULL,
	"visit_id" text NOT NULL UNIQUE,
	"reward" text NOT NULL,
	"card" integer NOT NULL,
	"generation" integer NOT NULL,
	"expires_at" bigint NOT NULL,
	CONSTRAINT "issued_rewards_member_id_card_generation_unique" UNIQUE("member_id","card","generation"),
	CONSTRAINT "issued_rewards_member_id_id_unique" UNIQUE("member_id","id"),
	CONSTRAINT "grant_valid" CHECK (generation>0 AND card>0 AND expires_at>created_at)
);
--> statement-breakpoint
CREATE TABLE "loyalty_entries" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"visit_id" text NOT NULL,
	"member_id" text NOT NULL,
	"policy" text NOT NULL,
	"local_date" date NOT NULL,
	"spend" bigint NOT NULL,
	"stamps" integer NOT NULL,
	"card" integer,
	"reversal" text UNIQUE,
	"original" text UNIQUE,
	"day_count" integer NOT NULL,
	CONSTRAINT "credit_sign" CHECK ((original IS NULL)=(reversal IS NULL) AND (card IS NULL)=(stamps=0) AND ((original IS NULL AND spend>0 AND stamps IN (0,1)) OR (original IS NOT NULL AND spend<0 AND stamps IN (-1,0))))
);
--> statement-breakpoint
CREATE TABLE "loyalty_policies" (
	"id" text PRIMARY KEY,
	"goal" integer,
	"daily" integer DEFAULT 1 NOT NULL,
	"minimum" bigint DEFAULT 1 NOT NULL,
	"reward" text,
	CONSTRAINT "stamp_terms" CHECK (daily>0 AND minimum>=0 AND (goal IS NULL)=(reward IS NULL) AND (goal IS NULL OR goal>0))
);
--> statement-breakpoint
CREATE TABLE "reward_events" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"award" text NOT NULL,
	"visit_id" text NOT NULL,
	"action" text NOT NULL,
	CONSTRAINT "reward_events_award_visit_id_action_unique" UNIQUE("award","visit_id","action"),
	CONSTRAINT "award_action" CHECK (action IN ('redeem','restore','void','expired','deficit'))
);
--> statement-breakpoint
CREATE TABLE "reward_versions" (
	"id" text PRIMARY KEY,
	"definition" text NOT NULL,
	"version" integer NOT NULL,
	"kind" text NOT NULL,
	"value" bigint,
	"target" text,
	"extras" boolean DEFAULT false NOT NULL,
	"minimum" bigint DEFAULT 0 NOT NULL,
	"maximum" bigint,
	"days" integer NOT NULL,
	CONSTRAINT "reward_versions_definition_version_unique" UNIQUE("definition","version"),
	CONSTRAINT "reward_terms" CHECK (version>0 AND days>0 AND minimum>=0 AND (maximum IS NULL OR maximum>0) AND ((kind IN ('fixed','percent') AND target IS NULL AND value IS NOT NULL AND value>0 AND (kind='fixed' OR value<=10000)) OR (kind IN ('dish','category','choice') AND value IS NULL AND (kind='choice')=(target IS NULL))))
);
--> statement-breakpoint
CREATE TABLE "settlement_lines" (
	"visit_id" text NOT NULL,
	"line_id" text PRIMARY KEY,
	"quantity" integer NOT NULL,
	"unit" bigint NOT NULL,
	"selected_unit" integer,
	"gross" bigint NOT NULL,
	"eligible" bigint NOT NULL,
	"discount" bigint NOT NULL,
	"net" bigint NOT NULL,
	CONSTRAINT "line_balance" CHECK (gross BETWEEN 0 AND 9007199254740991 AND eligible BETWEEN 0 AND gross AND discount BETWEEN 0 AND eligible AND net=gross-discount AND quantity>0 AND gross=unit::numeric*quantity AND (selected_unit IS NULL OR selected_unit BETWEEN 1 AND quantity))
);
--> statement-breakpoint
CREATE TABLE "tier_events" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"member_id" text NOT NULL,
	"entry" text NOT NULL,
	"tier" text NOT NULL,
	"revoked" text UNIQUE,
	CONSTRAINT "tier_events_entry_tier_unique" UNIQUE("entry","tier")
);
--> statement-breakpoint
CREATE TABLE "tier_versions" (
	"id" text PRIMARY KEY,
	"policy" text NOT NULL,
	"rank" integer NOT NULL,
	"threshold" bigint NOT NULL,
	"bps" integer NOT NULL,
	CONSTRAINT "tier_versions_policy_rank_unique" UNIQUE("policy","rank"),
	CONSTRAINT "tier_versions_policy_threshold_unique" UNIQUE("policy","threshold"),
	CONSTRAINT "tier_terms" CHECK (threshold>=0 AND rank>=0 AND (rank=0)=(threshold=0) AND bps BETWEEN 0 AND 10000)
);
--> statement-breakpoint
CREATE TABLE "visit_policies" (
	"visit_id" text PRIMARY KEY,
	"policy" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visit_settlements" (
	"visit_id" text PRIMARY KEY,
	"command_id" text NOT NULL UNIQUE,
	"revision" bigint NOT NULL,
	"bill_revision" bigint NOT NULL,
	"member_id" text,
	"payment_id" text UNIQUE,
	"kind" text NOT NULL,
	"created_at" bigint NOT NULL,
	"zone" text NOT NULL,
	"local_date" date NOT NULL,
	"policy" text NOT NULL,
	"tier" text,
	"award" text,
	"tender" bigint NOT NULL,
	"unresolved" bigint NOT NULL,
	"gross" bigint NOT NULL,
	"eligible" bigint NOT NULL,
	"discount" bigint NOT NULL,
	"net" bigint NOT NULL,
	CONSTRAINT "bill_balance" CHECK (gross BETWEEN 0 AND 9007199254740991 AND eligible BETWEEN 0 AND gross AND discount BETWEEN 0 AND eligible AND net=gross-discount AND num_nonnulls(tier,award)=CASE WHEN discount>0 THEN 1 ELSE 0 END AND (discount=0 OR member_id IS NOT NULL)),
	CONSTRAINT "bill_outcome" CHECK ((payment_id IS NOT NULL)=(kind='paid') AND tender=CASE WHEN kind='paid' THEN net ELSE 0 END AND unresolved=CASE WHEN kind='unpaid' THEN gross ELSE 0 END AND ((kind='paid' AND net>0) OR (kind IN ('zero','rejected') AND gross=0) OR (kind='discounted' AND net=0 AND gross>0) OR (kind='unpaid' AND gross>0 AND discount=0)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "one_credit" ON "loyalty_entries" ("visit_id") WHERE "original" IS NULL;--> statement-breakpoint
CREATE INDEX "stamp_days" ON "loyalty_entries" ("member_id","local_date");--> statement-breakpoint
CREATE INDEX "card_entries" ON "loyalty_entries" ("member_id","card");--> statement-breakpoint
CREATE INDEX "close_lines" ON "settlement_lines" ("visit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_selected_unit" ON "settlement_lines" ("visit_id") WHERE "selected_unit" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "member_rank" ON "tier_events" ("member_id");--> statement-breakpoint
ALTER TABLE "club_settings" ADD CONSTRAINT "club_settings_policy_loyalty_policies_id_fkey" FOREIGN KEY ("policy") REFERENCES "loyalty_policies"("id");--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_visit_id_visit_settlements_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visit_settlements"("visit_id");--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_reward_reward_versions_id_fkey" FOREIGN KEY ("reward") REFERENCES "reward_versions"("id");--> statement-breakpoint
ALTER TABLE "loyalty_entries" ADD CONSTRAINT "loyalty_entries_visit_id_visit_settlements_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visit_settlements"("visit_id");--> statement-breakpoint
ALTER TABLE "loyalty_entries" ADD CONSTRAINT "loyalty_entries_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "loyalty_entries" ADD CONSTRAINT "loyalty_entries_policy_loyalty_policies_id_fkey" FOREIGN KEY ("policy") REFERENCES "loyalty_policies"("id");--> statement-breakpoint
ALTER TABLE "loyalty_entries" ADD CONSTRAINT "loyalty_entries_reversal_payment_reversals_id_fkey" FOREIGN KEY ("reversal") REFERENCES "payment_reversals"("id");--> statement-breakpoint
ALTER TABLE "loyalty_policies" ADD CONSTRAINT "loyalty_policies_reward_reward_versions_id_fkey" FOREIGN KEY ("reward") REFERENCES "reward_versions"("id");--> statement-breakpoint
ALTER TABLE "reward_events" ADD CONSTRAINT "reward_events_award_issued_rewards_id_fkey" FOREIGN KEY ("award") REFERENCES "issued_rewards"("id");--> statement-breakpoint
ALTER TABLE "reward_events" ADD CONSTRAINT "reward_events_visit_id_visit_settlements_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visit_settlements"("visit_id");--> statement-breakpoint
ALTER TABLE "settlement_lines" ADD CONSTRAINT "settlement_lines_visit_id_visit_settlements_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visit_settlements"("visit_id");--> statement-breakpoint
ALTER TABLE "settlement_lines" ADD CONSTRAINT "settlement_lines_jZI2r9OAL56h_fkey" FOREIGN KEY ("visit_id","line_id") REFERENCES "dine_in_order_items"("visit_id","id");--> statement-breakpoint
ALTER TABLE "tier_events" ADD CONSTRAINT "tier_events_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "tier_events" ADD CONSTRAINT "tier_events_entry_loyalty_entries_id_fkey" FOREIGN KEY ("entry") REFERENCES "loyalty_entries"("id");--> statement-breakpoint
ALTER TABLE "tier_events" ADD CONSTRAINT "tier_events_tier_tier_versions_id_fkey" FOREIGN KEY ("tier") REFERENCES "tier_versions"("id");--> statement-breakpoint
ALTER TABLE "tier_versions" ADD CONSTRAINT "tier_versions_policy_loyalty_policies_id_fkey" FOREIGN KEY ("policy") REFERENCES "loyalty_policies"("id");--> statement-breakpoint
ALTER TABLE "visit_policies" ADD CONSTRAINT "visit_policies_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "visit_policies" ADD CONSTRAINT "visit_policies_policy_loyalty_policies_id_fkey" FOREIGN KEY ("policy") REFERENCES "loyalty_policies"("id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_command_id_command_receipts_id_fkey" FOREIGN KEY ("command_id") REFERENCES "command_receipts"("id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_policy_loyalty_policies_id_fkey" FOREIGN KEY ("policy") REFERENCES "loyalty_policies"("id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_tier_tier_versions_id_fkey" FOREIGN KEY ("tier") REFERENCES "tier_versions"("id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_VzR72AZ3msPg_fkey" FOREIGN KEY ("visit_id","member_id") REFERENCES "visit_members"("visit_id","member_id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_visit_id_payment_id_payments_visit_id_id_fkey" FOREIGN KEY ("visit_id","payment_id") REFERENCES "payments"("visit_id","id");--> statement-breakpoint
ALTER TABLE "mail_jobs" DROP CONSTRAINT "mail_recipient", ADD CONSTRAINT "mail_recipient" CHECK ((purpose IN ('welcome','tier','stamp') AND member_id IS NOT NULL AND challenge_id IS NULL) OR (purpose IN ('register','login') AND challenge_id IS NOT NULL AND status <> 'queued'));
--> statement-breakpoint
-- The command framework writes its receipt last.
ALTER TABLE visit_settlements ALTER CONSTRAINT visit_settlements_command_id_command_receipts_id_fkey DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
ALTER TABLE visit_settlements ADD FOREIGN KEY(member_id,award) REFERENCES issued_rewards(member_id,id);
--> statement-breakpoint
ALTER TABLE loyalty_entries ADD FOREIGN KEY(original) REFERENCES loyalty_entries(id);
--> statement-breakpoint
ALTER TABLE tier_events ADD FOREIGN KEY(revoked) REFERENCES tier_events(id);
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['visit_settlements','settlement_lines','loyalty_policies','tier_versions','reward_versions',
    'visit_policies','loyalty_entries','issued_rewards','reward_events','tier_events'] LOOP
    EXECUTE format('CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION preserve_history()',t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Membership and tiers operate without a stamp program.
INSERT INTO loyalty_policies(id) VALUES ('initial');
--> statement-breakpoint
INSERT INTO tier_versions(id,policy,rank,threshold,bps) VALUES
 ('member','initial',0,0,0),('silver','initial',1,150000,500),('gold','initial',2,500000,1000);
--> statement-breakpoint
INSERT INTO club_settings(id,policy) VALUES (1,'initial');
--> statement-breakpoint
INSERT INTO visit_policies(visit_id,policy) SELECT id,'initial' FROM table_visits WHERE closed_at IS NULL;
--> statement-breakpoint
CREATE FUNCTION pin_visit_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO visit_policies(visit_id,policy) VALUES (NEW.id,(SELECT policy FROM club_settings WHERE id=1));
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER opening_policy AFTER INSERT ON table_visits FOR EACH ROW EXECUTE FUNCTION pin_visit_policy();
--> statement-breakpoint
CREATE FUNCTION validate_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM tier_versions WHERE policy=NEW.policy AND rank IN (0,1,2))<>3
    OR EXISTS (SELECT FROM tier_versions a JOIN tier_versions b ON b.policy=a.policy
      WHERE a.policy=NEW.policy AND a.rank<b.rank AND a.threshold>=b.threshold)
    OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'invalid schedule' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER publish_policy BEFORE UPDATE ON club_settings FOR EACH ROW EXECUTE FUNCTION validate_schedule();
--> statement-breakpoint
-- Serialize additions with the close. Legacy receipts still use the D02 proof.
CREATE FUNCTION guard_close() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v text; closed bigint;
BEGIN
  IF TG_TABLE_NAME='order_item_fulfillments' THEN
    SELECT visit_id INTO v FROM dine_in_order_items WHERE id=coalesce(NEW.line_id,OLD.line_id);
  ELSE v:=NEW.visit_id;
  END IF;
  IF v IS NULL THEN RETURN coalesce(NEW,OLD); END IF;
  SELECT closed_at INTO closed FROM table_visits WHERE id=v FOR NO KEY UPDATE;
  IF (TG_TABLE_NAME IN ('visit_settlements','settlement_lines') AND closed IS NOT NULL)
     OR (TG_TABLE_NAME NOT IN ('visit_settlements','settlement_lines') AND EXISTS (SELECT FROM visit_settlements WHERE visit_id=v))
  THEN RAISE EXCEPTION 'sealed settlement' USING ERRCODE='23514'; END IF;
  RETURN coalesce(NEW,OLD);
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['visit_settlements','settlement_lines','payments','visit_members','dine_in_order_items'] LOOP
    EXECUTE format('CREATE TRIGGER seal BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION guard_close()',t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE TRIGGER seal BEFORE INSERT OR UPDATE OF status,visit_id,total_millimes ON dine_in_orders FOR EACH ROW EXECUTE FUNCTION guard_close();
--> statement-breakpoint
CREATE TRIGGER seal BEFORE INSERT OR UPDATE OR DELETE ON order_item_fulfillments FOR EACH ROW EXECUTE FUNCTION guard_close();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION verify_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target text;
BEGIN
  IF TG_TABLE_NAME='payments' THEN target:=NEW.id; ELSE target:=NEW.payment_id; END IF;
  IF (SELECT ROW(item_count::bigint, amount_millimes::numeric +
      coalesce((SELECT discount FROM visit_settlements WHERE payment_id=target),0)) FROM payments WHERE id=target)
    IS DISTINCT FROM (SELECT ROW(count(*),sum(total_millimes)) FROM payment_items WHERE payment_id=target)
    OR EXISTS (SELECT FROM payment_items i JOIN dine_in_order_items l ON l.id=i.line_id
      WHERE i.payment_id=target AND i.unit_millimes<>l.unit_price_millimes)
  THEN RAISE EXCEPTION 'payment snapshot mismatch' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE FUNCTION prove_settlement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s visit_settlements%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME='command_receipts' THEN
    IF NOT EXISTS (SELECT FROM visit_settlements WHERE command_id=NEW.id AND visit_id=NEW.resource_id) THEN
      RAISE EXCEPTION 'missing settlement' USING ERRCODE='23514';
    END IF;
    RETURN NULL;
  END IF;
  s:=NEW;
  IF NOT EXISTS (SELECT FROM table_visits v JOIN command_receipts c ON c.id=s.command_id
      JOIN visit_policies vp ON vp.visit_id=v.id AND vp.policy=s.policy
      WHERE v.id=s.visit_id AND v.closed_at=s.created_at AND v.revision=s.revision+1 AND v.bill_revision=s.bill_revision+1
      AND (v.state='exceptional')=(s.kind='unpaid') AND coalesce(v.unresolved_millimes,0)=s.unresolved
      AND c.resource_id=v.id AND c.operation='staff.settle' AND c.result_revision=v.revision)
    OR EXISTS (SELECT FROM visit_tables WHERE visit_id=s.visit_id AND released_at IS NULL)
    OR s.local_date<>(to_timestamp(s.created_at/1000.0) AT TIME ZONE s.zone)::date
    OR s.member_id IS DISTINCT FROM (SELECT member_id FROM visit_members WHERE visit_id=s.visit_id)
    OR NOT EXISTS (SELECT FROM visit_tables WHERE visit_id=s.visit_id AND released_at=s.created_at)
    OR NOT EXISTS (SELECT FROM dine_in_orders WHERE visit_id=s.visit_id)
    OR EXISTS (SELECT FROM dine_in_orders o WHERE o.visit_id=s.visit_id AND o.total_millimes IS DISTINCT FROM
      (SELECT sum(line_subtotal_millimes) FROM dine_in_order_items WHERE order_id=o.id))
    OR (s.kind='rejected') IS DISTINCT FROM (SELECT bool_and(status='rejected') FROM dine_in_orders WHERE visit_id=s.visit_id)
    OR EXISTS (SELECT FROM dine_in_orders o LEFT JOIN dine_in_order_items i ON i.order_id=o.id
      LEFT JOIN settlement_lines l ON l.line_id=i.id
      WHERE o.visit_id=s.visit_id AND (o.status NOT IN ('completed','cancelled','rejected') OR i.id IS NULL
        OR (o.status='completed')<>(l.line_id IS NOT NULL)
        OR (l.quantity,l.unit,l.gross) IS DISTINCT FROM (i.quantity,i.unit_price_millimes,i.line_subtotal_millimes) AND l.line_id IS NOT NULL
        OR NOT EXISTS (SELECT FROM order_item_fulfillments f WHERE f.line_id=i.id AND f.quantity=i.quantity
          AND f.state=CASE WHEN o.status='completed' THEN 'served' ELSE o.status END)))
    OR (SELECT ROW(coalesce(sum(gross),0),coalesce(sum(eligible),0),coalesce(sum(discount),0),coalesce(sum(net),0))
        FROM settlement_lines WHERE visit_id=s.visit_id)
       IS DISTINCT FROM ROW(s.gross::numeric,s.eligible::numeric,s.discount::numeric,s.net::numeric)
    OR (SELECT count(*) FROM payments WHERE visit_id=s.visit_id)<>num_nonnulls(s.payment_id)
    OR (s.payment_id IS NOT NULL AND (NOT EXISTS (SELECT FROM payments WHERE id=s.payment_id AND command_id=s.command_id
      AND item_count=(SELECT count(*) FROM settlement_lines WHERE visit_id=s.visit_id)
      AND amount_millimes=s.tender AND bill_revision=s.bill_revision AND created_at=s.created_at)
      OR EXISTS (SELECT FROM settlement_lines l LEFT JOIN payment_items p ON p.payment_id=s.payment_id AND p.line_id=l.line_id
        WHERE l.visit_id=s.visit_id AND (p.quantity,p.unit_millimes,p.total_millimes) IS DISTINCT FROM (l.quantity,l.unit,l.gross))))
    OR (s.tier IS NOT NULL AND NOT EXISTS (SELECT FROM tier_versions WHERE id=s.tier AND policy=s.policy
      AND s.eligible=s.gross AND s.discount=floor(s.gross::numeric*bps/10000)))
    OR (EXISTS (SELECT FROM settlement_lines WHERE visit_id=s.visit_id
      AND (selected_unit IS NOT NULL OR eligible<>gross)))
    OR (s.discount>0 AND EXISTS (
      WITH shares AS (
        SELECT line_id,discount,floor(gross::numeric*s.discount/s.gross) AS base,
          row_number() OVER (ORDER BY mod(gross::numeric*s.discount,s.gross) DESC,line_id COLLATE "C") AS ordinal
        FROM settlement_lines WHERE visit_id=s.visit_id
      )
      SELECT FROM shares WHERE discount<>base+(ordinal<=s.discount-(SELECT sum(base) FROM shares))::int))
    OR (s.award IS NOT NULL AND NOT EXISTS (SELECT FROM reward_events WHERE visit_id=s.visit_id AND award=s.award AND action='redeem'))
    OR (s.member_id IS NOT NULL AND s.tender>0 AND NOT EXISTS (SELECT FROM loyalty_entries
        WHERE visit_id=s.visit_id AND member_id=s.member_id AND spend=s.tender))
  THEN RAISE EXCEPTION 'settlement proof mismatch' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER settlement_proof AFTER INSERT ON visit_settlements
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION prove_settlement();

--> statement-breakpoint
CREATE CONSTRAINT TRIGGER command_proof AFTER INSERT ON command_receipts
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.operation='staff.settle') EXECUTE FUNCTION prove_settlement();
--> statement-breakpoint
CREATE TRIGGER seal_visit BEFORE UPDATE OF closed_at,revision,bill_revision,unresolved_millimes,reason,closure_kind,ordering_gate
 ON table_visits FOR EACH ROW WHEN (OLD.closed_at IS NOT NULL) EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
-- Serialize both spending and compensation on the same member, including SQL imports.
CREATE FUNCTION member_rank(who text, before_ms bigint DEFAULT NULL) RETURNS integer LANGUAGE sql STABLE AS $$
 SELECT coalesce(max(t.rank),0) FROM tier_events e JOIN tier_versions t ON t.id=e.tier
 WHERE e.member_id=who AND e.revoked IS NULL AND (before_ms IS NULL OR e.created_at<before_ms)
 AND NOT EXISTS (SELECT FROM tier_events r WHERE r.revoked=e.id)
$$;
--> statement-breakpoint
CREATE FUNCTION live_award(grant_id text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE
   WHEN bool_or(action='void') THEN 'void'
   WHEN bool_or(action='expired') THEN 'expired'
   WHEN count(*) FILTER(WHERE action='redeem')>count(*) FILTER(WHERE action='restore') THEN 'spent'
   ELSE 'available' END FROM reward_events WHERE award=grant_id
$$;
--> statement-breakpoint
-- A reversed spent cycle takes priority over any new card. Filling its
-- deficit never issues another award. Reopened unused cards can complete again.
CREATE FUNCTION open_card(who text, fallback text)
RETURNS TABLE(seq integer, terms text, credits integer, deficit boolean) LANGUAGE sql STABLE AS $$
 WITH cards AS (
   SELECT card,policy,sum(stamps)::integer AS n FROM loyalty_entries
   WHERE member_id=who AND card IS NOT NULL GROUP BY card,policy
 ), pending AS (
   SELECT card,policy,n,EXISTS (SELECT FROM issued_rewards r WHERE r.member_id=who AND r.card=c.card
     AND live_award(r.id)='spent') AS debt
   FROM cards c JOIN loyalty_policies p ON p.id=c.policy WHERE n<p.goal
 )
 SELECT * FROM (
   SELECT * FROM pending UNION ALL
   SELECT coalesce(max(card),0)+1,fallback,0,false FROM cards
 ) options ORDER BY debt DESC,card LIMIT 1
$$;
--> statement-breakpoint
CREATE FUNCTION earn_visit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 s visit_settlements%ROWTYPE := NEW;
 c record; p loyalty_policies%ROWTYPE; n int; stamp int; balance numeric;
 credit text:=gen_random_uuid(); issued text; upgraded text; previous int;
BEGIN
 IF s.member_id IS NULL THEN RETURN NULL; END IF;
 PERFORM id FROM members WHERE id=s.member_id FOR NO KEY UPDATE;
 IF s.tier IS NOT NULL AND NOT EXISTS (SELECT FROM tier_versions t JOIN table_visits v ON v.id=s.visit_id
     WHERE t.id=s.tier AND t.rank=member_rank(s.member_id,v.created_at) AND t.policy=s.policy)
 THEN RAISE EXCEPTION 'tier not earned' USING ERRCODE='23514'; END IF;
 IF s.award IS NOT NULL THEN
   -- M04 accepts only proven bill-wide allocations from an integrated writer.
   -- A future dish writer must prove the submitted product, options and ordinal.
   IF NOT EXISTS (SELECT FROM issued_rewards r JOIN reward_versions terms ON terms.id=r.reward
      JOIN table_visits v ON v.id=s.visit_id
      WHERE r.id=s.award AND r.member_id=s.member_id AND r.visit_id<>s.visit_id AND r.created_at<v.created_at
      AND s.eligible=s.gross AND s.gross>=terms.minimum AND terms.kind IN ('fixed','percent')
      AND s.discount=least(s.gross,terms.maximum,CASE WHEN terms.kind='fixed' THEN terms.value
        ELSE floor(s.gross::numeric*terms.value/10000) END)
      AND s.created_at<r.expires_at AND live_award(r.id)='available' FOR UPDATE OF r)
   THEN RAISE EXCEPTION 'award unavailable' USING ERRCODE='23514'; END IF;
   INSERT INTO reward_events(id,created_at,award,visit_id,action) VALUES (gen_random_uuid(),s.created_at,s.award,s.visit_id,'redeem');
 END IF;
 IF s.tender=0 THEN RETURN NULL; END IF;
 SELECT * INTO STRICT c FROM open_card(s.member_id,s.policy);
 SELECT * INTO STRICT p FROM loyalty_policies WHERE id=c.terms;
 SELECT coalesce(sum(spend),0)+s.tender,coalesce(sum(stamps) FILTER(WHERE local_date=s.local_date),0)
   INTO balance,n FROM loyalty_entries WHERE member_id=s.member_id;
 -- open_card prefers frozen terms over the opening policy for a new cycle.
 stamp:=(p.goal IS NOT NULL AND n<p.daily AND s.tender>=p.minimum)::int;
 INSERT INTO loyalty_entries(id,created_at,visit_id,member_id,policy,local_date,spend,stamps,card,day_count)
   VALUES (credit,s.created_at,s.visit_id,s.member_id,p.id,s.local_date,s.tender,stamp,CASE WHEN stamp=1 THEN c.seq END,n+stamp);
 IF stamp=1 AND c.credits+stamp=p.goal AND NOT c.deficit THEN
   issued:=gen_random_uuid();
   INSERT INTO issued_rewards(id,created_at,member_id,visit_id,reward,card,generation,expires_at)
     SELECT issued,s.created_at,s.member_id,s.visit_id,p.reward,c.seq,
       (SELECT count(*)+1 FROM issued_rewards WHERE member_id=s.member_id AND card=c.seq),
       extract(epoch FROM ((s.local_date+days)::timestamp AT TIME ZONE s.zone))*1000
     FROM reward_versions WHERE id=p.reward;
   IF NOT FOUND THEN RAISE EXCEPTION 'completion terms not configured'; END IF;
 END IF;
 previous:=member_rank(s.member_id);
 INSERT INTO tier_events(id,created_at,member_id,entry,tier)
   SELECT gen_random_uuid(),s.created_at,s.member_id,credit,id FROM tier_versions
   WHERE policy=s.policy AND rank>previous AND threshold<=balance;
 IF FOUND THEN upgraded:=credit; END IF;
 INSERT INTO mail_jobs(id,created_at,member_id,purpose,language,status,attempts,updated_at)
   SELECT job, s.created_at,m.id,kind,m.language,'queued',0,s.created_at
   FROM members m CROSS JOIN (VALUES ('tier',upgraded),('stamp',issued)) j(kind,job)
   WHERE m.id=s.member_id AND job IS NOT NULL;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER earn AFTER INSERT ON visit_settlements FOR EACH ROW EXECUTE FUNCTION earn_visit();
--> statement-breakpoint
CREATE FUNCTION compensate_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 s visit_settlements%ROWTYPE; e loyalty_entries%ROWTYPE; r issued_rewards%ROWTYPE;
 correction text:=gen_random_uuid(); balance numeric; adjustment text;
BEGIN
 SELECT * INTO s FROM visit_settlements WHERE payment_id=NEW.payment_id;
 IF s.member_id IS NULL THEN RETURN NULL; END IF;
 PERFORM id FROM members WHERE id=s.member_id FOR NO KEY UPDATE;
 SELECT * INTO STRICT e FROM loyalty_entries WHERE visit_id=s.visit_id AND original IS NULL;
 IF NEW.created_at<s.created_at THEN RAISE EXCEPTION 'invalid reversal date' USING ERRCODE='23514'; END IF;
 INSERT INTO loyalty_entries(id,created_at,visit_id,member_id,policy,local_date,spend,stamps,card,reversal,original,day_count)
   VALUES (correction,NEW.created_at,e.visit_id,e.member_id,e.policy,e.local_date,-e.spend,-e.stamps,e.card,NEW.id,e.id,
     (SELECT sum(stamps)-e.stamps FROM loyalty_entries WHERE member_id=e.member_id AND local_date=e.local_date));
 SELECT sum(spend) INTO balance FROM loyalty_entries WHERE member_id=e.member_id;
 INSERT INTO tier_events(id,created_at,member_id,entry,tier,revoked)
   SELECT gen_random_uuid(),NEW.created_at,e.member_id,correction,q.tier,q.id
   FROM tier_events q JOIN tier_versions t ON q.tier=t.id
   WHERE q.member_id=e.member_id AND q.revoked IS NULL AND t.threshold>balance
     AND NOT EXISTS (SELECT FROM tier_events x WHERE x.revoked=q.id);
 UPDATE mail_jobs SET status='failed',failure='interrupted',attempts=1,updated_at=NEW.created_at
   WHERE status='queued' AND purpose='tier' AND id IN
   (SELECT q.entry FROM tier_events x JOIN tier_events q ON q.id=x.revoked WHERE x.entry=correction);
 SELECT * INTO r FROM issued_rewards WHERE member_id=e.member_id AND card=e.card AND live_award(id)<>'void'
   ORDER BY generation DESC LIMIT 1 FOR UPDATE;
 IF FOUND THEN
   adjustment:=CASE WHEN live_award(r.id)='spent' THEN 'deficit' ELSE 'void' END;
   INSERT INTO reward_events(id,created_at,award,visit_id,action) VALUES (gen_random_uuid(),NEW.created_at,r.id,e.visit_id,adjustment);
   UPDATE mail_jobs SET status='failed',failure='interrupted',attempts=1,updated_at=NEW.created_at
     WHERE id=r.id AND status='queued' AND purpose='stamp';
 END IF;
 IF s.award IS NOT NULL THEN
   SELECT * INTO STRICT r FROM issued_rewards WHERE id=s.award FOR UPDATE;
   -- The grant identifies its original card and frozen policy. Historical
   -- deficits may already have been repaid, including on a later schedule.
   SELECT CASE WHEN (SELECT sum(stamps) FROM loyalty_entries
       WHERE member_id=r.member_id AND card=r.card) < p.goal THEN 'void'
     WHEN NEW.created_at<r.expires_at THEN 'restore' ELSE 'expired' END
     INTO STRICT adjustment FROM loyalty_entries origin JOIN loyalty_policies p ON p.id=origin.policy
     WHERE origin.visit_id=r.visit_id AND origin.original IS NULL;
   INSERT INTO reward_events(id,created_at,award,visit_id,action) VALUES (gen_random_uuid(),NEW.created_at,r.id,e.visit_id,adjustment);
 END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER compensate AFTER INSERT ON payment_reversals FOR EACH ROW EXECUTE FUNCTION compensate_payment();
--> statement-breakpoint
-- Only the corresponding close and full reversal triggers write these journals.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['loyalty_entries','tier_events','issued_rewards','reward_events'] LOOP
    EXECUTE format('CREATE TRIGGER derived BEFORE INSERT ON %I FOR EACH ROW WHEN (pg_trigger_depth()=0) EXECUTE FUNCTION preserve_history()',t);
  END LOOP;
END $$;
