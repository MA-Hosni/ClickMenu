CREATE TABLE "level_grants" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"member_id" text NOT NULL,
	"source" text NOT NULL,
	"qualification" text
);
--> statement-breakpoint
ALTER TABLE "tier_versions" DROP CONSTRAINT "tier_versions_policy_threshold_unique";--> statement-breakpoint
ALTER TABLE "tier_versions" ADD COLUMN "level" text;
-- Legacy schedules were append-only by rank. Assign the same key to every version, including custom ranks.
ALTER TABLE tier_versions ALTER COLUMN level TYPE text USING ('legacy:'||rank);
ALTER TABLE tier_versions ALTER COLUMN level SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tier_versions" ADD COLUMN "archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD COLUMN "rate_source" text;--> statement-breakpoint
ALTER TABLE "tier_versions" ADD CONSTRAINT "tier_versions_policy_level_unique" UNIQUE("policy","level");--> statement-breakpoint
CREATE INDEX "level_grants_member" ON "level_grants" ("member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "active_level_threshold" ON "tier_versions" ("policy","threshold") WHERE not archived;--> statement-breakpoint
ALTER TABLE "level_grants" ADD CONSTRAINT "level_grants_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "level_grants" ADD CONSTRAINT "level_grants_source_tier_versions_id_fkey" FOREIGN KEY ("source") REFERENCES "tier_versions"("id");--> statement-breakpoint
ALTER TABLE "level_grants" ADD CONSTRAINT "level_grants_qualification_tier_events_id_fkey" FOREIGN KEY ("qualification") REFERENCES "tier_events"("id");--> statement-breakpoint
ALTER TABLE "visit_settlements" ADD CONSTRAINT "visit_settlements_rate_source_tier_versions_id_fkey" FOREIGN KEY ("rate_source") REFERENCES "tier_versions"("id");
--> statement-breakpoint
-- Earlier events retain their historical timestamp/rank ordering.
ALTER TABLE "tier_events" ADD COLUMN "schedule_revision" bigint;
--> statement-breakpoint
CREATE FUNCTION assign_level() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.level:=coalesce(NEW.level,'legacy:'||NEW.rank);
 RETURN NEW;
END $$;
CREATE TRIGGER level_key BEFORE INSERT ON tier_versions FOR EACH ROW EXECUTE FUNCTION assign_level();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION validate_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT FROM tier_versions WHERE policy=NEW.policy AND rank=0 AND NOT archived)
 OR EXISTS(SELECT FROM tier_versions a WHERE a.policy=OLD.policy AND NOT EXISTS(
 SELECT FROM tier_versions b WHERE b.policy=NEW.policy AND b.level=a.level AND (b.rank=0)=(a.rank=0)))
 OR EXISTS(SELECT FROM tier_versions a JOIN tier_versions b ON a.policy=b.policy AND a.rank<b.rank
 WHERE a.policy=NEW.policy AND a.threshold>b.threshold)
 THEN RAISE EXCEPTION 'invalid schedule' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION held_level(who text, schedule text, before_ms bigint DEFAULT NULL)
RETURNS TABLE(qualification text, position_rank integer, earned_bps integer) LANGUAGE sql STABLE AS $$
 SELECT e.id,current_level.rank,earned.bps FROM tier_events e
 JOIN tier_versions earned ON earned.id=e.tier
 JOIN tier_versions current_level ON current_level.policy=schedule AND current_level.level=earned.level
 WHERE e.member_id=who AND e.revoked IS NULL AND (before_ms IS NULL OR e.created_at<before_ms)
 AND NOT EXISTS(SELECT FROM tier_events r WHERE r.revoked=e.id)
 ORDER BY e.schedule_revision DESC NULLS LAST,e.created_at DESC,earned.rank DESC LIMIT 1
$$;
CREATE FUNCTION level_rank(who text, schedule text, before_ms bigint DEFAULT NULL) RETURNS integer LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT position_rank FROM held_level(who,schedule,before_ms)),0)
$$;
CREATE OR REPLACE FUNCTION member_rank(who text, before_ms bigint DEFAULT NULL) RETURNS integer LANGUAGE sql STABLE AS $$
 SELECT level_rank(who,(SELECT policy FROM club_settings),before_ms)
$$;
--> statement-breakpoint
-- Grants are conditional on the continued validity of the original qualification.
-- An entry-level entitlement has no financial prerequisite.
CREATE FUNCTION level_rate(who text, current_id text, before_ms bigint DEFAULT NULL) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT id FROM (
 SELECT id,bps,1 priority FROM tier_versions WHERE id=current_id
 UNION ALL
 SELECT t.id,t.bps,0 FROM tier_events e JOIN tier_versions t ON t.id=e.tier
 WHERE e.member_id=who AND e.revoked IS NULL AND (before_ms IS NULL OR e.created_at<before_ms)
 AND NOT EXISTS(SELECT FROM tier_events r WHERE r.revoked=e.id)
 UNION ALL
 SELECT t.id,t.bps,0 FROM level_grants g JOIN tier_versions t ON t.id=g.source
 WHERE g.member_id=who AND (before_ms IS NULL OR g.created_at<before_ms)
 AND NOT EXISTS(SELECT FROM tier_events r WHERE r.revoked=g.qualification)
 ) rates ORDER BY bps DESC,priority DESC,id LIMIT 1
$$;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE ON level_grants FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER derived BEFORE INSERT ON level_grants FOR EACH ROW WHEN (pg_trigger_depth()=0) EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
-- Both preview and publication compare the same normalized commercial projection.
-- validate_schedule prevents removal of an existing identity.
CREATE FUNCTION level_schedule_changed(previous text, proposed jsonb) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(
 SELECT rank,level,threshold,bps,archived FROM jsonb_to_recordset(proposed)
 AS p(rank int,level text,threshold bigint,bps int,archived boolean)
 EXCEPT SELECT rank,level,threshold,bps,archived FROM tier_versions WHERE policy=previous)
$$;
--> statement-breakpoint
CREATE FUNCTION publish_levels() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE moment bigint:=floor(extract(epoch FROM clock_timestamp())*1000);
BEGIN
 IF NEW.policy=OLD.policy OR NOT level_schedule_changed(OLD.policy,
 (SELECT jsonb_agg(t) FROM tier_versions t WHERE policy=NEW.policy)) THEN RETURN NULL; END IF;
 -- Resolve holders once against the pre-publication events. Both writes see
 -- the same snapshot, including when a rate change accompanies a promotion.
 WITH held AS MATERIALIZED (
 SELECT DISTINCT ON(e.member_id) e.member_id,e.id,v.level,v.bps FROM tier_events e JOIN tier_versions v ON v.id=e.tier
 WHERE e.revoked IS NULL AND NOT EXISTS(SELECT FROM tier_events r WHERE r.revoked=e.id)
 ORDER BY e.member_id,e.schedule_revision DESC NULLS LAST,e.created_at DESC,v.rank DESC
 ), eligible AS MATERIALIZED (
 SELECT totals.member_id,totals.entry,t.id tier
 FROM (SELECT member_id,sum(spend) balance,max(id) FILTER(WHERE original IS NULL) entry FROM loyalty_entries GROUP BY member_id) totals
 LEFT JOIN held h ON h.member_id=totals.member_id
 LEFT JOIN tier_versions current_level ON current_level.policy=NEW.policy AND current_level.level=h.level
 JOIN tier_versions t ON t.policy=NEW.policy AND NOT t.archived AND t.threshold<=totals.balance
 AND t.rank>coalesce(current_level.rank,0)
 ), protected AS (
 INSERT INTO level_grants(id,created_at,member_id,source,qualification)
 SELECT gen_random_uuid(),moment,m.id,t.id,q.id FROM members m
 LEFT JOIN held q ON q.member_id=m.id
 JOIN tier_versions a ON a.policy=OLD.policy AND a.level=coalesce(q.level,(SELECT level FROM tier_versions WHERE policy=OLD.policy AND rank=0))
 JOIN tier_versions b ON b.policy=NEW.policy AND b.level=a.level
 JOIN tier_versions t ON t.id IN(a.id,b.id)
 -- A restored holder can have better terms than the original event.
 -- Preserve the outgoing version even when its percentage did not change.
 WHERE t.bps>0 AND (a.bps<>b.bps OR (t.id=a.id AND a.bps>coalesce(q.bps,0)
 AND m.id IN (SELECT member_id FROM eligible)
 AND NOT EXISTS(SELECT FROM level_grants g JOIN tier_versions v ON v.id=g.source
 WHERE g.member_id=m.id AND g.qualification IS NOT DISTINCT FROM q.id AND v.bps>=a.bps)))
 AND NOT EXISTS(SELECT FROM level_grants g WHERE g.member_id=m.id AND g.source=t.id AND g.qualification IS NOT DISTINCT FROM q.id)
 ), promoted AS (
 INSERT INTO tier_events(id,created_at,member_id,entry,tier,schedule_revision)
 SELECT 'publication:'||gen_random_uuid(),moment,member_id,entry,tier,NEW.revision FROM eligible
 RETURNING id,member_id,tier)
 INSERT INTO mail_jobs(id,created_at,member_id,purpose,language,status,attempts,updated_at)
 SELECT DISTINCT ON(p.member_id) p.id,moment,p.member_id,'tier',m.language,'queued',0,moment
 FROM promoted p JOIN tier_versions v ON v.id=p.tier JOIN members m ON m.id=p.member_id
 ORDER BY p.member_id,v.rank DESC;
 RETURN NULL;
END $$;
CREATE TRIGGER promote_levels AFTER UPDATE OF policy ON club_settings FOR EACH ROW EXECUTE FUNCTION publish_levels();
--> statement-breakpoint
CREATE FUNCTION pin_level_rate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.tier IS NOT NULL THEN
  PERFORM id FROM members WHERE id=NEW.member_id FOR NO KEY UPDATE;
  NEW.rate_source:=level_rate(NEW.member_id,NEW.tier,(SELECT created_at FROM table_visits WHERE id=NEW.visit_id));
 ELSE NEW.rate_source:=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pin_level_rate BEFORE INSERT ON visit_settlements FOR EACH ROW EXECUTE FUNCTION pin_level_rate();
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
    OR (s.tier IS NOT NULL AND NOT EXISTS (SELECT FROM tier_versions WHERE id=s.rate_source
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
CREATE OR REPLACE FUNCTION earn_visit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 s visit_settlements%ROWTYPE := NEW;
 c record; p loyalty_policies%ROWTYPE; n int; stamp int; balance numeric;
 credit text:=gen_random_uuid(); issued text; upgraded text; previous int; outgoing text; earned_bps int;
BEGIN
 IF s.member_id IS NULL THEN RETURN NULL; END IF;
 PERFORM id FROM members WHERE id=s.member_id FOR NO KEY UPDATE;
 PERFORM id FROM club_settings WHERE id=1 FOR SHARE;
 IF s.tier IS NOT NULL AND NOT EXISTS (SELECT FROM tier_versions t JOIN table_visits v ON v.id=s.visit_id
     WHERE t.id=s.tier AND t.rank=level_rank(s.member_id,s.policy,v.created_at) AND t.policy=s.policy AND s.rate_source=level_rate(s.member_id,s.tier,v.created_at))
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
 IF p.goal IS NOT NULL AND p.reward IS NULL THEN
   -- Serialize incomplete terms with the first publication, including a racing tenth stamp.
   PERFORM id FROM club_settings WHERE id=1 FOR SHARE;
   SELECT reward INTO p.reward FROM loyalty_policies WHERE id='promise:'||p.id;
 END IF;
 stamp:=(p.goal IS NOT NULL AND n<p.daily AND s.tender>=p.minimum AND
   (p.reward IS NULL OR stamp_offer(s.member_id,c.seq,p.reward)))::int;
 INSERT INTO loyalty_entries(id,created_at,visit_id,member_id,policy,local_date,spend,stamps,card,day_count)
   VALUES (credit,s.created_at,s.visit_id,s.member_id,p.id,s.local_date,s.tender,stamp,CASE WHEN stamp=1 THEN c.seq END,n+stamp);
 IF p.reward IS NOT NULL AND stamp=1 AND c.credits+stamp=p.goal AND NOT c.deficit THEN
   issued:=gen_random_uuid();
   INSERT INTO issued_rewards(id,created_at,member_id,visit_id,reward,card,generation,expires_at)
     SELECT issued,s.created_at,s.member_id,s.visit_id,p.reward,c.seq,
       (SELECT count(*)+1 FROM issued_rewards WHERE member_id=s.member_id AND card=c.seq),
       extract(epoch FROM ((s.local_date+days)::timestamp AT TIME ZONE s.zone))*1000
     FROM reward_versions WHERE id=p.reward;
   IF NOT FOUND THEN RAISE EXCEPTION 'completion terms not configured'; END IF;
 END IF;
 -- Capture the supporting event before inserting one or more higher ranks.
 SELECT coalesce(h.position_rank,0),h.qualification,coalesce(h.earned_bps,0)
 INTO STRICT previous,outgoing,earned_bps FROM club_settings settings
 LEFT JOIN LATERAL held_level(s.member_id,settings.policy) h ON true;
 INSERT INTO tier_events(id,created_at,member_id,entry,tier,schedule_revision)
   SELECT gen_random_uuid(),s.created_at,s.member_id,credit,id,(SELECT revision FROM club_settings) FROM tier_versions
   WHERE policy=(SELECT policy FROM club_settings) AND NOT archived AND rank>previous AND threshold<=balance;
 IF FOUND THEN
   upgraded:=credit;
   -- Base benefits have no prerequisite. Never transfer another event's effective rate.
   INSERT INTO level_grants(id,created_at,member_id,source,qualification)
   SELECT gen_random_uuid(),s.created_at,s.member_id,t.id,outgoing
   FROM tier_versions t JOIN club_settings settings ON t.policy=settings.policy
   WHERE t.rank=previous AND t.bps>earned_bps
   AND NOT EXISTS(SELECT FROM level_grants g JOIN tier_versions v ON v.id=g.source
   WHERE g.member_id=s.member_id AND g.qualification IS NOT DISTINCT FROM outgoing AND v.bps>=t.bps);
 END IF;
 INSERT INTO mail_jobs(id,created_at,member_id,purpose,language,status,attempts,updated_at)
   SELECT job, s.created_at,m.id,kind,m.language,'queued',0,s.created_at
   FROM members m CROSS JOIN (VALUES ('tier',upgraded),('stamp',issued)) j(kind,job)
   WHERE m.id=s.member_id AND job IS NOT NULL;
 RETURN NULL;
END $$;

--> statement-breakpoint
-- A publication qualification references a supporting credit but owns its own mail job.
CREATE OR REPLACE FUNCTION compensate_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 s visit_settlements%ROWTYPE; e loyalty_entries%ROWTYPE; r issued_rewards%ROWTYPE;
 correction text:=gen_random_uuid(); balance numeric; adjustment text;
BEGIN
 SELECT * INTO s FROM visit_settlements WHERE payment_id=NEW.payment_id;
 IF s.member_id IS NULL THEN RETURN NULL; END IF;
 PERFORM id FROM members WHERE id=s.member_id FOR NO KEY UPDATE;
 -- Match earn_visit's member-then-settings order. First-prize publication
 -- must see this reversal or finish granting before we inspect the card.
 PERFORM id FROM club_settings WHERE id=1 FOR SHARE;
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
 UPDATE mail_jobs SET status='failed',failure='interrupted',attempts=greatest(attempts,1),updated_at=greatest(created_at,NEW.created_at)
   WHERE status='queued' AND purpose='tier' AND id IN
   (SELECT CASE WHEN q.id LIKE 'publication:%' THEN q.id ELSE q.entry END FROM tier_events x JOIN tier_events q ON q.id=x.revoked WHERE x.entry=correction);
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
