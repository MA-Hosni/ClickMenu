CREATE TABLE "points_credits" (
	"entry" text PRIMARY KEY,
	"program" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "points_programs" (
	"revision" bigint PRIMARY KEY,
	"active" boolean NOT NULL,
	"welcome" integer NOT NULL,
	"rate" integer NOT NULL,
	CONSTRAINT "point_rates" CHECK (rate BETWEEN 1 AND 1000 AND welcome>=0)
);
--> statement-breakpoint
CREATE TABLE "points_registrations" (
	"member_id" text PRIMARY KEY,
	"program" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "points_steps" (
	"program" bigint NOT NULL,
	"milestone" text NOT NULL,
	"threshold" integer NOT NULL,
	"reward" text NOT NULL,
	"active" boolean NOT NULL,
	CONSTRAINT "points_steps_program_milestone_unique" UNIQUE("program","milestone"),
	CONSTRAINT "positive_threshold" CHECK (threshold>0)
);
--> statement-breakpoint
CREATE TABLE "points_unlocks" (
	"award" text PRIMARY KEY,
	"program" bigint NOT NULL,
	"milestone" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "active_threshold" ON "points_steps" ("program","threshold") WHERE "active";--> statement-breakpoint
ALTER TABLE "points_credits" ADD CONSTRAINT "points_credits_entry_loyalty_entries_id_fkey" FOREIGN KEY ("entry") REFERENCES "loyalty_entries"("id");--> statement-breakpoint
ALTER TABLE "points_credits" ADD CONSTRAINT "points_credits_program_points_programs_revision_fkey" FOREIGN KEY ("program") REFERENCES "points_programs"("revision");--> statement-breakpoint
ALTER TABLE "points_registrations" ADD CONSTRAINT "points_registrations_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "points_registrations" ADD CONSTRAINT "points_registrations_program_points_programs_revision_fkey" FOREIGN KEY ("program") REFERENCES "points_programs"("revision");--> statement-breakpoint
ALTER TABLE "points_steps" ADD CONSTRAINT "points_steps_program_points_programs_revision_fkey" FOREIGN KEY ("program") REFERENCES "points_programs"("revision");--> statement-breakpoint
ALTER TABLE "points_steps" ADD CONSTRAINT "points_steps_reward_reward_versions_id_fkey" FOREIGN KEY ("reward") REFERENCES "reward_versions"("id");--> statement-breakpoint
ALTER TABLE "points_unlocks" ADD CONSTRAINT "points_unlocks_award_issued_rewards_id_fkey" FOREIGN KEY ("award") REFERENCES "issued_rewards"("id");--> statement-breakpoint
ALTER TABLE "points_unlocks" ADD CONSTRAINT "points_unlocks_program_points_programs_revision_fkey" FOREIGN KEY ("program") REFERENCES "points_programs"("revision");--> statement-breakpoint
ALTER TABLE "points_unlocks" ADD CONSTRAINT "points_unlocks_npgK2EX4J0Ef_fkey" FOREIGN KEY ("program","milestone") REFERENCES "points_steps"("program","milestone");
--> statement-breakpoint
-- Apply under the deployment writer fence. Freeze legacy grants without reissuing them.
LOCK TABLE members, loyalty_entries, issued_rewards, club_settings IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO points_programs VALUES (0,true,250,5);
INSERT INTO points_steps(program,milestone,threshold,reward,active)
 VALUES (0,'points:500',500,'points:500',true),(0,'points:1000',1000,'points:1000',true);
INSERT INTO points_registrations SELECT id,0 FROM members;
INSERT INTO points_credits SELECT id,0 FROM loyalty_entries;
INSERT INTO points_unlocks SELECT id,0,source FROM issued_rewards WHERE origin='points';
--> statement-breakpoint
CREATE TRIGGER freeze_program BEFORE UPDATE OR DELETE ON points_programs FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER freeze_steps BEFORE UPDATE OR DELETE ON points_steps FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER freeze_registration BEFORE UPDATE OR DELETE ON points_registrations FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER freeze_credit BEFORE UPDATE OR DELETE ON points_credits FOR EACH ROW EXECUTE FUNCTION preserve_history();
CREATE TRIGGER freeze_unlock BEFORE UPDATE OR DELETE ON points_unlocks FOR EACH ROW EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
-- One division after summing signed milli-points. Reversals reference the credit's snapshot.
CREATE OR REPLACE FUNCTION club_points(who text) RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN p.active THEN p.welcome ELSE 0 END + coalesce((
   SELECT floor(sum(e.spend::numeric*r.rate)/1000)::bigint
   FROM loyalty_entries e JOIN points_credits c ON c.entry=e.id
   JOIN points_programs r ON r.revision=c.program AND r.active WHERE e.member_id=who
 ),0) FROM points_registrations m JOIN points_programs p ON p.revision=m.program WHERE m.member_id=who
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION live_award(grant_id text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE
   WHEN bool_or(action='void') THEN 'void'
   WHEN bool_or(action='expired') THEN 'expired'
   WHEN count(*) FILTER(WHERE action='redeem')>count(*) FILTER(WHERE action='restore') THEN 'spent'
   WHEN EXISTS (SELECT FROM issued_rewards r JOIN points_unlocks u ON u.award=r.id
     JOIN points_steps s USING(program,milestone)
     WHERE r.id=grant_id AND club_points(r.member_id)<s.threshold) THEN 'void'
   ELSE 'available' END FROM reward_events WHERE award=grant_id
$$;
--> statement-breakpoint
CREATE FUNCTION points_offers() RETURNS SETOF points_steps LANGUAGE sql STABLE AS $$
 SELECT s.* FROM points_steps s JOIN reward_versions v ON v.id=s.reward
 LEFT JOIN reward_definitions d ON d.id=v.definition LEFT JOIN reward_targets x ON x.reward=v.id
 WHERE s.program=(SELECT max(revision) FROM points_programs) AND s.active
 AND d.enabled IS DISTINCT FROM false AND (v.target IS NULL OR x.retired=false)
$$;
--> statement-breakpoint
-- The same insertion path covers registration, settlement and explicit catch-up.
CREATE FUNCTION issue_steps(recipients jsonb, instant timestamptz, tz text) RETURNS void LANGUAGE sql AS $$
 WITH grants AS (
   INSERT INTO issued_rewards(id,member_id,reward,origin,source,created_at,starts,zone,expires_at)
   SELECT gen_random_uuid(),a.who,v.id,'points',s.milestone,t.ms,t.ms,tz,
    extract(epoch FROM (((instant AT TIME ZONE tz)::date+v.days)::timestamp AT TIME ZONE tz))*1000
   FROM jsonb_to_recordset(recipients) a(who text,step text)
   JOIN points_offers() s ON s.milestone=a.step JOIN reward_versions v ON v.id=s.reward
   CROSS JOIN (SELECT floor(extract(epoch FROM instant)*1000) ms) t
   ON CONFLICT(member_id,origin,source) DO NOTHING RETURNING id,source
 )
 INSERT INTO points_unlocks SELECT id,(SELECT max(revision) FROM points_programs),source FROM grants
$$;
--> statement-breakpoint
DROP FUNCTION points_grants(text,timestamptz,text);
CREATE FUNCTION points_grants(who text, instant timestamptz, tz text, previous bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE balance bigint:=club_points(who); recipients jsonb;
BEGIN
 IF balance<=previous THEN RETURN; END IF;
 SELECT jsonb_agg(jsonb_build_object('who',who,'step',s.milestone)) INTO recipients
 FROM points_offers() s JOIN points_programs p ON p.revision=s.program AND p.active
 WHERE previous<s.threshold AND s.threshold<=balance;
 IF recipients IS NOT NULL THEN PERFORM issue_steps(recipients,instant,tz); END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION register_points() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM id FROM club_settings WHERE id=1 FOR SHARE;
 INSERT INTO points_registrations VALUES(NEW.id,(SELECT max(revision) FROM points_programs));
 PERFORM points_grants(NEW.id,to_timestamp(NEW.created_at/1000.0),
   coalesce((SELECT timezone FROM restaurant_settings WHERE id=1),'Africa/Tunis'),0);
 RETURN NULL;
END $$;
CREATE TRIGGER welcome_points AFTER INSERT ON members FOR EACH ROW EXECUTE FUNCTION register_points();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION reconcile_points() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous bigint;
BEGIN
 PERFORM id FROM club_settings WHERE id=1 FOR SHARE;
 IF NEW.original IS NULL THEN
   previous:=club_points(NEW.member_id);
   INSERT INTO points_credits VALUES(NEW.id,(SELECT max(revision) FROM points_programs));
   PERFORM points_grants(NEW.member_id,to_timestamp(NEW.created_at/1000.0),s.zone,previous)
     FROM visit_settlements s WHERE s.visit_id=NEW.visit_id;
 ELSE
   INSERT INTO points_credits VALUES(NEW.id,(SELECT program FROM points_credits WHERE entry=NEW.original));
   DELETE FROM reward_holds h USING issued_rewards a
    WHERE h.award=a.id AND a.member_id=NEW.member_id AND a.origin='points' AND live_award(a.id)='void';
 END IF;
 RETURN NULL;
END $$;
