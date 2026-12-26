CREATE TABLE "birthday_notices" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"award" text NOT NULL,
	"days_before" integer NOT NULL,
	"language" text NOT NULL,
	CONSTRAINT "birthday_notices_award_days_before_unique" UNIQUE("award","days_before"),
	CONSTRAINT "notice_purpose" CHECK (days_before IN (7,1,0) AND language IN ('en','fr','ar'))
);
--> statement-breakpoint
CREATE TABLE "birthday_policies" (
	"id" text PRIMARY KEY,
	"member_id" text UNIQUE,
	"reward" text,
	"prior" integer,
	"following" integer,
	"first_day" date,
	"last_day" date,
	CONSTRAINT "birthday_scope" CHECK (id=coalesce(member_id,'global') AND member_id IS DISTINCT FROM 'global'),
	CONSTRAINT "birthday_window" CHECK ((reward IS NULL AND num_nonnulls(prior,following,first_day,last_day)=0) OR (reward IS NOT NULL AND ((prior>=0 AND following>=0 AND num_nonnulls(prior,following)=2 AND num_nonnulls(first_day,last_day)=0) OR (first_day<=last_day AND num_nonnulls(first_day,last_day)=2 AND num_nonnulls(prior,following)=0))))
);
--> statement-breakpoint
CREATE TABLE "reward_definitions" (
	"id" text PRIMARY KEY,
	"enabled" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reward_holds" (
	"award" text PRIMARY KEY,
	"member_id" text NOT NULL,
	"token" text NOT NULL UNIQUE,
	"visit_id" text UNIQUE,
	"line_id" text,
	"order_id" text,
	"draft" jsonb NOT NULL,
	"lease_end" bigint,
	"created_at" bigint NOT NULL,
	CONSTRAINT "lease_shape" CHECK ((visit_id IS NULL AND order_id IS NULL AND line_id IS NULL AND lease_end IS NOT NULL AND lease_end>created_at) OR (visit_id IS NOT NULL AND order_id IS NOT NULL AND lease_end IS NULL))
);
--> statement-breakpoint
CREATE TABLE "reward_items" (
	"line_id" text PRIMARY KEY,
	"category" text NOT NULL,
	"base" bigint NOT NULL,
	CONSTRAINT "reward_base" CHECK (base>=0)
);
--> statement-breakpoint
CREATE TABLE "reward_selections" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"award" text NOT NULL,
	"action" text NOT NULL,
	"visit_id" text,
	"line_id" text,
	"token" text NOT NULL,
	CONSTRAINT "reward_selections_token_action_unique" UNIQUE("token","action"),
	CONSTRAINT "selection_action" CHECK (action IN ('draft','submit','release','consume'))
);
--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "origin" text DEFAULT 'stamp' NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "starts" bigint;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "zone" text;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "birthday_year" integer;--> statement-breakpoint
ALTER TABLE "reward_versions" ADD COLUMN "labels" jsonb;--> statement-breakpoint
ALTER TABLE "issued_rewards" ALTER COLUMN "visit_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_rewards" ALTER COLUMN "card" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_rewards" ALTER COLUMN "generation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_member_id_origin_source_unique" UNIQUE("member_id","origin","source");--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_member_id_birthday_year_unique" UNIQUE("member_id","birthday_year");--> statement-breakpoint
CREATE INDEX "wallet_member" ON "issued_rewards" ("member_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "member_draft" ON "reward_holds" ("member_id") WHERE "visit_id" IS NULL;--> statement-breakpoint
ALTER TABLE "birthday_notices" ADD CONSTRAINT "birthday_notices_award_issued_rewards_id_fkey" FOREIGN KEY ("award") REFERENCES "issued_rewards"("id");--> statement-breakpoint
ALTER TABLE "birthday_policies" ADD CONSTRAINT "birthday_policies_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "birthday_policies" ADD CONSTRAINT "birthday_policies_reward_reward_versions_id_fkey" FOREIGN KEY ("reward") REFERENCES "reward_versions"("id");--> statement-breakpoint
ALTER TABLE "reward_holds" ADD CONSTRAINT "reward_holds_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "reward_holds" ADD CONSTRAINT "reward_holds_order_id_dine_in_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "dine_in_orders"("id");--> statement-breakpoint
ALTER TABLE "reward_holds" ADD CONSTRAINT "reward_holds_member_id_award_issued_rewards_member_id_id_fkey" FOREIGN KEY ("member_id","award") REFERENCES "issued_rewards"("member_id","id");--> statement-breakpoint
ALTER TABLE "reward_holds" ADD CONSTRAINT "reward_holds_6R4oxLAQpaj4_fkey" FOREIGN KEY ("visit_id","member_id") REFERENCES "visit_members"("visit_id","member_id");--> statement-breakpoint
ALTER TABLE "reward_holds" ADD CONSTRAINT "reward_holds_LJdgKG44hxko_fkey" FOREIGN KEY ("visit_id","line_id") REFERENCES "dine_in_order_items"("visit_id","id");--> statement-breakpoint
ALTER TABLE "reward_items" ADD CONSTRAINT "reward_items_line_id_dine_in_order_items_id_fkey" FOREIGN KEY ("line_id") REFERENCES "dine_in_order_items"("id");--> statement-breakpoint
ALTER TABLE "reward_selections" ADD CONSTRAINT "reward_selections_award_issued_rewards_id_fkey" FOREIGN KEY ("award") REFERENCES "issued_rewards"("id");--> statement-breakpoint
ALTER TABLE "reward_selections" ADD CONSTRAINT "reward_selections_visit_id_table_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "table_visits"("id");--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "grant_origin" CHECK ((origin='stamp' AND num_nonnulls(visit_id,card,generation)=3 AND num_nonnulls(source,starts,zone,birthday_year)=0) OR (origin IN ('manual','campaign','birthday') AND num_nonnulls(visit_id,card,generation)=0 AND num_nonnulls(source,starts,zone)=3 AND length(source)>0 AND starts<expires_at AND (origin='birthday')=(birthday_year IS NOT NULL)));
--> statement-breakpoint
-- Existing card grants keep their mandatory generating visit. Other sources have independent origin keys.
DROP TRIGGER derived ON issued_rewards;
--> statement-breakpoint
CREATE TRIGGER derived BEFORE INSERT ON issued_rewards FOR EACH ROW
 WHEN (NEW.origin='stamp' AND pg_trigger_depth()=0) EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
CREATE FUNCTION check_grant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.origin<>'stamp' AND EXISTS (SELECT FROM reward_versions v JOIN reward_definitions d ON d.id=v.definition
     WHERE v.id=NEW.reward AND NOT d.enabled FOR SHARE OF d)
 THEN RAISE EXCEPTION 'disabled definition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER grant_enabled BEFORE INSERT ON issued_rewards FOR EACH ROW EXECUTE FUNCTION check_grant();
--> statement-breakpoint
CREATE FUNCTION prepare_birthday(who text, instant timestamptz, zone_name text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
 person members%ROWTYPE; policy birthday_policies%ROWTYPE;
 today date:=(instant AT TIME ZONE zone_name)::date; y int; anniversary date;
 first_date date; last_date date; gift issued_rewards%ROWTYPE; notice_day date; moment bigint:=floor(extract(epoch FROM instant)*1000);
BEGIN
 SELECT * INTO policy FROM birthday_policies WHERE id IN (who,'global') ORDER BY member_id NULLS LAST LIMIT 1 FOR SHARE;
 SELECT * INTO STRICT person FROM members WHERE id=who FOR NO KEY UPDATE;
 FOR y IN extract(year FROM today)::int-1..extract(year FROM today)::int+1 LOOP
   anniversary:=make_date(y,extract(month FROM person.birthday)::int,1);
   anniversary:=least(anniversary+extract(day FROM person.birthday)::int-1,(anniversary+interval '1 month')::date-1);
   SELECT * INTO gift FROM issued_rewards WHERE member_id=who AND birthday_year=y;
   IF NOT FOUND THEN
     IF policy.reward IS NULL THEN CONTINUE; END IF;
     first_date:=coalesce(policy.first_day,anniversary-policy.prior);
     last_date:=coalesce(policy.last_day,anniversary+policy.following);
     IF policy.first_day IS NOT NULL AND anniversary NOT BETWEEN first_date AND last_date THEN CONTINUE; END IF;
     IF today<least(first_date,anniversary-7) OR today>last_date THEN CONTINUE; END IF;
     INSERT INTO issued_rewards(id,member_id,reward,created_at,starts,expires_at,zone,origin,source,birthday_year)
       SELECT gen_random_uuid(),who,policy.reward,moment,
         extract(epoch FROM (first_date::timestamp AT TIME ZONE zone_name))*1000,
         extract(epoch FROM ((last_date+1)::timestamp AT TIME ZONE zone_name))*1000,zone_name,'birthday',y::text,y
       FROM reward_versions v LEFT JOIN reward_definitions d ON d.id=v.definition
       WHERE v.id=policy.reward AND coalesce(d.enabled,true)
       ON CONFLICT DO NOTHING;
     SELECT * INTO gift FROM issued_rewards WHERE member_id=who AND birthday_year=y;
   END IF;
   -- Recheck the corrected anniversary against the original issued interval and zone.
   IF gift.id IS NULL OR gift.expires_at<=moment OR live_award(gift.id)<>'available' THEN CONTINUE; END IF;
   notice_day:=(instant AT TIME ZONE gift.zone)::date;
   IF anniversary-notice_day IN (7,1,0)
      AND anniversary BETWEEN (to_timestamp(gift.starts/1000.0) AT TIME ZONE gift.zone)::date
        AND (to_timestamp((gift.expires_at-1)/1000.0) AT TIME ZONE gift.zone)::date THEN
     INSERT INTO birthday_notices(id,created_at,award,days_before,language)
       VALUES(gen_random_uuid(),moment,gift.id,anniversary-notice_day,person.language) ON CONFLICT DO NOTHING;
   END IF;
 END LOOP;
END $$;
--> statement-breakpoint
CREATE TRIGGER frozen_notice BEFORE UPDATE OR DELETE ON birthday_notices FOR EACH ROW EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
CREATE TRIGGER frozen_selection BEFORE UPDATE OR DELETE ON reward_selections FOR EACH ROW EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
CREATE TRIGGER frozen_item BEFORE UPDATE OR DELETE ON reward_items FOR EACH ROW EXECUTE FUNCTION preserve_history();

--> statement-breakpoint
CREATE FUNCTION hold_transition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE linked boolean; at_ms bigint:=floor(extract(epoch FROM clock_timestamp())*1000);
BEGIN
 IF TG_OP='DELETE' THEN
   SELECT EXISTS(SELECT FROM visit_settlements WHERE visit_id=OLD.visit_id AND award=OLD.award) INTO linked;
   INSERT INTO reward_selections(id,created_at,award,visit_id,line_id,token,action)
     VALUES(gen_random_uuid(),at_ms,OLD.award,OLD.visit_id,OLD.line_id,OLD.token,CASE WHEN linked THEN 'consume' ELSE 'release' END);
   RETURN OLD;
 END IF;
 IF NOT EXISTS (SELECT FROM issued_rewards r WHERE id=NEW.award AND member_id=NEW.member_id
    AND coalesce(starts,created_at)<=at_ms AND expires_at>at_ms AND live_award(id)='available' FOR UPDATE)
    OR (TG_OP='UPDATE' AND (OLD.visit_id IS NOT NULL OR OLD.lease_end<=at_ms OR NEW.visit_id IS NULL
        OR (NEW.token,NEW.member_id,NEW.award) IS DISTINCT FROM (OLD.token,OLD.member_id,OLD.award)))
    OR (TG_OP='INSERT' AND NEW.visit_id IS NOT NULL)
    OR (NEW.visit_id IS NOT NULL AND NOT EXISTS (
      SELECT FROM dine_in_orders o JOIN table_visits v ON v.id=o.visit_id
      JOIN issued_rewards r ON r.id=NEW.award JOIN reward_versions t ON t.id=r.reward
      WHERE o.id=NEW.order_id AND o.status='pending' AND v.id=NEW.visit_id AND v.closed_at IS NULL
        AND (r.origin<>'stamp' OR r.created_at<v.created_at)
        AND CASE WHEN t.kind IN ('fixed','percent') THEN NEW.line_id IS NULL ELSE EXISTS (
          SELECT FROM dine_in_order_items i JOIN reward_items x ON x.line_id=i.id
          WHERE i.id=NEW.line_id AND i.order_id=o.id AND (t.kind='choice' OR t.kind='dish' AND i.product_id_snapshot=t.target
            OR t.kind='category' AND x.category=t.target)) END))
 THEN RAISE EXCEPTION 'invalid reward hold' USING ERRCODE='23514'; END IF;
 INSERT INTO reward_selections(id,created_at,award,visit_id,line_id,token,action)
   VALUES(gen_random_uuid(),at_ms,NEW.award,NEW.visit_id,NEW.line_id,NEW.token,CASE WHEN NEW.visit_id IS NULL THEN 'draft' ELSE 'submit' END);
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER hold_transition BEFORE INSERT OR UPDATE OR DELETE ON reward_holds FOR EACH ROW EXECUTE FUNCTION hold_transition();
--> statement-breakpoint
CREATE FUNCTION release_reward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='dine_in_orders' THEN DELETE FROM reward_holds WHERE order_id=NEW.id;
 ELSIF TG_TABLE_NAME='reward_events' THEN DELETE FROM reward_holds WHERE award=NEW.award;
 ELSE DELETE FROM reward_holds WHERE visit_id=NEW.visit_id; END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER release_ticket AFTER UPDATE OF status ON dine_in_orders FOR EACH ROW
 WHEN (NEW.status IN ('cancelled','rejected')) EXECUTE FUNCTION release_reward();
--> statement-breakpoint
CREATE TRIGGER release_visit AFTER INSERT ON visit_settlements FOR EACH ROW EXECUTE FUNCTION release_reward();
--> statement-breakpoint
CREATE TRIGGER release_void AFTER INSERT ON reward_events FOR EACH ROW WHEN (NEW.action='void') EXECUTE FUNCTION release_reward();

--> statement-breakpoint
CREATE OR REPLACE FUNCTION prove_settlement() RETURNS trigger LANGUAGE plpgsql AS $$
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
    OR (CASE WHEN EXISTS (SELECT FROM issued_rewards r JOIN reward_versions t ON t.id=r.reward
      WHERE r.id=s.award AND t.kind IN ('dish','category','choice')) THEN
      NOT EXISTS (SELECT FROM settlement_lines l JOIN dine_in_order_items i ON i.id=l.line_id
        JOIN reward_items x ON x.line_id=i.id JOIN issued_rewards r ON r.id=s.award JOIN reward_versions t ON t.id=r.reward
        WHERE l.visit_id=s.visit_id AND l.selected_unit=1 AND l.eligible=s.eligible
          AND s.eligible=CASE WHEN t.extras THEN l.unit ELSE x.base END
          AND (t.kind='choice' OR t.kind='dish' AND i.product_id_snapshot=t.target OR t.kind='category' AND x.category=t.target)
          AND NOT EXISTS (SELECT FROM reward_selections a WHERE a.visit_id=s.visit_id AND a.award=s.award
            AND a.action='consume' AND a.line_id IS DISTINCT FROM i.id))
      ELSE EXISTS (SELECT FROM settlement_lines WHERE visit_id=s.visit_id
      AND (selected_unit IS NOT NULL OR eligible<>gross)) END)
    OR (s.discount>0 AND EXISTS (
      WITH shares AS (
        SELECT line_id,discount,floor(eligible::numeric*s.discount/s.eligible) AS base,
          row_number() OVER (ORDER BY mod(eligible::numeric*s.discount,s.eligible) DESC,line_id COLLATE "C") AS ordinal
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
-- Once a card has any history, including a compensated stamp, its terms stay frozen.
CREATE FUNCTION stamp_offer(who text, cycle integer, version_id text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE active boolean;
BEGIN
 IF version_id IS NULL THEN RETURN false; END IF;
 IF EXISTS (SELECT FROM loyalty_entries WHERE member_id=who AND card=cycle) THEN RETURN true; END IF;
 SELECT d.enabled INTO active FROM reward_versions v JOIN reward_definitions d ON d.id=v.definition
   WHERE v.id=version_id FOR SHARE OF d;
 RETURN coalesce(active,true);
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION earn_visit() RETURNS trigger LANGUAGE plpgsql AS $$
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
   IF NOT EXISTS (SELECT FROM issued_rewards r JOIN reward_versions t ON t.id=r.reward
      JOIN table_visits v ON v.id=s.visit_id LEFT JOIN reward_holds h ON h.award=r.id
      WHERE r.id=s.award AND r.member_id=s.member_id AND live_award(r.id)='available'
      AND (r.origin<>'stamp' OR r.created_at<v.created_at AND r.visit_id<>v.id)
      AND coalesce(r.starts,r.created_at)<=s.created_at
      AND (h.visit_id=v.id OR (h.award IS NULL OR h.lease_end<=s.created_at) AND s.created_at<r.expires_at)
      AND s.eligible>=t.minimum AND s.discount=least(s.eligible,t.maximum,CASE t.kind WHEN 'fixed' THEN t.value
        WHEN 'percent' THEN floor(s.eligible::numeric*t.value/10000) ELSE s.eligible END)
      FOR UPDATE OF r)
   THEN RAISE EXCEPTION 'award unavailable' USING ERRCODE='23514'; END IF;
   INSERT INTO reward_events(id,created_at,award,visit_id,action) VALUES (gen_random_uuid(),s.created_at,s.award,s.visit_id,'redeem');
 END IF;
 IF s.tender=0 THEN RETURN NULL; END IF;
 SELECT * INTO STRICT c FROM open_card(s.member_id,s.policy);
 SELECT * INTO STRICT p FROM loyalty_policies WHERE id=c.terms;
 SELECT coalesce(sum(spend),0)+s.tender,coalesce(sum(stamps) FILTER(WHERE local_date=s.local_date),0)
   INTO balance,n FROM loyalty_entries WHERE member_id=s.member_id;
 -- open_card prefers frozen terms over the opening policy for a new cycle.
 stamp:=(n<p.daily AND s.tender>=p.minimum AND stamp_offer(s.member_id,c.seq,p.reward))::int;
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
CREATE OR REPLACE FUNCTION compensate_payment() RETURNS trigger LANGUAGE plpgsql AS $$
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
   IF r.origin<>'stamp' THEN
     adjustment:=CASE WHEN NEW.created_at<r.expires_at THEN 'restore' ELSE 'expired' END;
   ELSE
   -- The grant identifies its original card and frozen policy. Historical
   -- deficits may already have been repaid, including on a later schedule.
   SELECT CASE WHEN (SELECT sum(stamps) FROM loyalty_entries
       WHERE member_id=r.member_id AND card=r.card) < p.goal THEN 'void'
     WHEN NEW.created_at<r.expires_at THEN 'restore' ELSE 'expired' END
     INTO STRICT adjustment FROM loyalty_entries origin JOIN loyalty_policies p ON p.id=origin.policy
     WHERE origin.visit_id=r.visit_id AND origin.original IS NULL;
   END IF;
   INSERT INTO reward_events(id,created_at,award,visit_id,action) VALUES (gen_random_uuid(),NEW.created_at,r.id,e.visit_id,adjustment);
 END IF;
 RETURN NULL;
END $$;

--> statement-breakpoint
-- M06/M07 supply a durable issuer key. An exact retry returns the original grant.
CREATE FUNCTION issue_gift(who text, terms text, purpose text, issuer_key text, instant timestamptz, zone_name text)
 RETURNS text LANGUAGE plpgsql AS $$
DECLARE prior issued_rewards%ROWTYPE; moment bigint:=floor(extract(epoch FROM instant)*1000); gift text:=gen_random_uuid();
BEGIN
 IF purpose NOT IN ('manual','campaign') OR btrim(issuer_key)='' THEN RAISE EXCEPTION 'invalid gift' USING ERRCODE='23514'; END IF;
 PERFORM id FROM members WHERE id=who FOR NO KEY UPDATE;
 SELECT * INTO prior FROM issued_rewards WHERE member_id=who AND origin=purpose AND source=issuer_key;
 IF FOUND THEN
   IF prior.reward<>terms THEN RAISE EXCEPTION 'changed gift' USING ERRCODE='23514'; END IF;
   RETURN prior.id;
 END IF;
 INSERT INTO issued_rewards(id,member_id,reward,origin,source,created_at,starts,zone,expires_at)
 SELECT gift,who,id,purpose,issuer_key,moment,moment,zone_name,
   extract(epoch FROM (((instant AT TIME ZONE zone_name)::date+days)::timestamp AT TIME ZONE zone_name))*1000
 FROM reward_versions WHERE id=terms;
 IF NOT FOUND THEN RAISE EXCEPTION 'missing reward version' USING ERRCODE='23503'; END IF;
 RETURN gift;
END $$;
