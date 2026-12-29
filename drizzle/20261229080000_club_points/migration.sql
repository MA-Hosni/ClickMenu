ALTER TABLE "loyalty_policies" DROP CONSTRAINT "stamp_terms", ADD CONSTRAINT "stamp_terms" CHECK (daily>0 AND minimum>=0 AND (goal IS NOT NULL OR reward IS NULL) AND (goal IS NULL OR goal>0));
--> statement-breakpoint
ALTER TABLE "issued_rewards" DROP CONSTRAINT "grant_origin", ADD CONSTRAINT "grant_origin" CHECK ((origin='stamp' AND num_nonnulls(visit_id,card,generation)=3 AND num_nonnulls(source,starts,zone,birthday_year)=0) OR (origin IN ('manual','campaign','birthday','points') AND num_nonnulls(visit_id,card,generation)=0 AND num_nonnulls(source,starts,zone)=3 AND length(source)>0 AND starts<expires_at AND (origin='birthday')=(birthday_year IS NOT NULL)));
--> statement-breakpoint
INSERT INTO reward_versions(id,definition,version,kind,value,days,labels) VALUES
 ('points:500','points:500',1,'fixed',5000,30,'{"en":"500 points","fr":"500 points","ar":"500 نقطة"}'),
 ('points:1000','points:1000',1,'fixed',10000,30,'{"en":"1,000 points","fr":"1 000 points","ar":"1000 نقطة"}');
--> statement-breakpoint
-- Welcome credit is intrinsic to membership. Sum before division to preserve fractional earning.
CREATE FUNCTION club_points(who text) RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT 250 + floor(coalesce(sum(spend),0)/200)::bigint FROM loyalty_entries WHERE member_id=who
$$;
--> statement-breakpoint
CREATE FUNCTION points_grants(who text, instant timestamptz, tz text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE balance bigint:=club_points(who); moment bigint:=floor(extract(epoch FROM instant)*1000);
BEGIN
 IF balance<500 THEN RETURN; END IF;
 INSERT INTO issued_rewards(id,member_id,reward,origin,source,created_at,starts,zone,expires_at)
 SELECT gen_random_uuid(),who,v.id,'points',v.id,moment,moment,tz,
   extract(epoch FROM (((instant AT TIME ZONE tz)::date+v.days)::timestamp AT TIME ZONE tz))*1000
 FROM reward_versions v WHERE v.id='points:500' OR (v.id='points:1000' AND balance>=1000)
 ON CONFLICT (member_id,origin,source) DO NOTHING;
END $$;
--> statement-breakpoint
-- A reversed threshold suspends an unused voucher. Requalification reuses its original expiry.
CREATE OR REPLACE FUNCTION live_award(grant_id text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE
   WHEN bool_or(action='void') THEN 'void'
   WHEN bool_or(action='expired') THEN 'expired'
   WHEN count(*) FILTER(WHERE action='redeem')>count(*) FILTER(WHERE action='restore') THEN 'spent'
   WHEN EXISTS (SELECT FROM issued_rewards r WHERE r.id=grant_id AND r.origin='points'
     AND club_points(r.member_id)<CASE r.source WHEN 'points:500' THEN 500 ELSE 1000 END) THEN 'void'
   ELSE 'available' END FROM reward_events WHERE award=grant_id
$$;
--> statement-breakpoint
CREATE FUNCTION reconcile_points() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 -- earn_visit and compensate_payment already serialize this member's ledger.
 IF NEW.original IS NULL THEN
   PERFORM points_grants(NEW.member_id,to_timestamp(NEW.created_at/1000.0),s.zone)
     FROM visit_settlements s WHERE s.visit_id=NEW.visit_id;
 ELSE
   DELETE FROM reward_holds h USING issued_rewards a
    WHERE h.award=a.id AND a.member_id=NEW.member_id AND a.origin='points' AND live_award(a.id)='void';
 END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER points_credit AFTER INSERT ON loyalty_entries FOR EACH ROW EXECUTE FUNCTION reconcile_points();
--> statement-breakpoint
SELECT points_grants(m.id,statement_timestamp(),coalesce((SELECT timezone FROM restaurant_settings WHERE id=1),'Africa/Tunis'))
 FROM members m WHERE club_points(m.id)>=500;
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
-- A promise row binds a previously unspecified prize exactly once, without mutating card history.
CREATE FUNCTION fulfill_stamp_promises() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE terms text; tz text; instant timestamptz:=clock_timestamp(); moment bigint:=floor(extract(epoch FROM instant)*1000);
BEGIN
 SELECT reward INTO terms FROM loyalty_policies WHERE id=NEW.policy;
 IF terms IS NULL THEN RETURN NULL; END IF;
 SELECT coalesce((SELECT timezone FROM restaurant_settings WHERE id=1),'Africa/Tunis') INTO tz;
 WITH bound AS (
   INSERT INTO loyalty_policies(id,goal,daily,minimum,reward)
   SELECT 'promise:'||p.id,p.goal,p.daily,p.minimum,terms
   FROM loyalty_policies p WHERE p.goal IS NOT NULL AND p.reward IS NULL
   ON CONFLICT (id) DO NOTHING RETURNING id,goal
 ), completed AS (
   SELECT l.member_id,l.card,(array_agg(l.visit_id ORDER BY l.created_at DESC,l.id)
     FILTER (WHERE l.original IS NULL AND NOT EXISTS (SELECT FROM loyalty_entries x WHERE x.original=l.id)))[1] AS visit
   FROM loyalty_entries l JOIN bound b ON b.id='promise:'||l.policy
   WHERE l.card IS NOT NULL GROUP BY l.member_id,l.card,b.goal HAVING sum(l.stamps)>=b.goal
 ), grants AS (
   INSERT INTO issued_rewards(id,member_id,visit_id,created_at,card,generation,reward,expires_at)
   SELECT gen_random_uuid(),c.member_id,c.visit,moment,c.card,1,v.id,
     extract(epoch FROM (((instant AT TIME ZONE tz)::date+v.days)::timestamp AT TIME ZONE tz))*1000
   FROM completed c JOIN reward_versions v ON v.id=terms RETURNING id,member_id
 )
 INSERT INTO mail_jobs(id,created_at,member_id,purpose,language,status,attempts,updated_at)
 SELECT g.id,moment,g.member_id,'stamp',m.language,'queued',0,moment FROM grants g JOIN members m ON m.id=g.member_id;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER complete_promises AFTER UPDATE OF policy ON club_settings FOR EACH ROW
 WHEN (OLD.policy IS DISTINCT FROM NEW.policy) EXECUTE FUNCTION fulfill_stamp_promises();
--> statement-breakpoint
-- Preserve published custom rules and explicit opt-outs, including subsequent tier-only edits.
DO $$
DECLARE current_id text;
BEGIN
 SELECT policy INTO current_id FROM club_settings WHERE id=1 FOR UPDATE;
 IF EXISTS (SELECT FROM loyalty_policies WHERE id=current_id AND goal IS NULL)
    AND NOT EXISTS (SELECT FROM activity_events WHERE action='club.stamps' AND outcome='success') THEN
   INSERT INTO loyalty_policies(id,goal) VALUES ('club:starter',10);
   INSERT INTO tier_versions(id,policy,rank,threshold,bps,presentation)
   SELECT gen_random_uuid(),'club:starter',rank,threshold,bps,presentation FROM tier_versions WHERE policy=current_id;
   UPDATE club_settings SET revision=revision+1,policy='club:starter' WHERE id=1;
 END IF;
END $$;
