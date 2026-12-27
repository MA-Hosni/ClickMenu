CREATE TABLE "campaign_media" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"ready" boolean DEFAULT false NOT NULL,
	"retiring" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"revision" integer NOT NULL,
	"name" text NOT NULL,
	"content" jsonb NOT NULL,
	"artwork" text,
	"reward" text,
	"state" text NOT NULL,
	"zone" text NOT NULL,
	"due" bigint,
	"cutoff" bigint,
	CONSTRAINT "campaign_state" CHECK (revision>0 AND state IN ('draft','published','paused','canceled') AND ((state='draft' AND due IS NULL AND cutoff IS NULL) OR (state<>'draft' AND due IS NOT NULL AND cutoff IS NOT NULL AND due>=cutoff)))
);
--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD COLUMN "campaign" text;--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD COLUMN "due" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD COLUMN "lease" text;--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD COLUMN "priority" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD CONSTRAINT "campaign_member_once" UNIQUE("campaign","member_id");--> statement-breakpoint
CREATE INDEX "campaign_directory" ON "campaigns" ("created_at","id");--> statement-breakpoint
CREATE INDEX "mail_due" ON "mail_jobs" ("priority","due","id") WHERE "status" = 'queued';--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_artwork_campaign_media_id_fkey" FOREIGN KEY ("artwork") REFERENCES "campaign_media"("id");--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_reward_reward_versions_id_fkey" FOREIGN KEY ("reward") REFERENCES "reward_versions"("id");--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD CONSTRAINT "mail_jobs_campaign_campaigns_id_fkey" FOREIGN KEY ("campaign") REFERENCES "campaigns"("id");--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD CONSTRAINT "mail_campaign" CHECK ((purpose='campaign')=(campaign IS NOT NULL) AND attempts>=0 AND (lease IS NULL OR status='sending'));--> statement-breakpoint
ALTER TABLE "mail_jobs" DROP CONSTRAINT "mail_recipient", ADD CONSTRAINT "mail_recipient" CHECK ((purpose IN ('welcome','tier','stamp','gift','birthday','campaign') AND member_id IS NOT NULL AND challenge_id IS NULL) OR (purpose IN ('register','login') AND challenge_id IS NOT NULL AND status <> 'queued'));--> statement-breakpoint
ALTER TABLE "mail_jobs" DROP CONSTRAINT "mail_delivery", ADD CONSTRAINT "mail_delivery" CHECK (language IN ('en','fr','ar') AND updated_at >= created_at AND ((status = 'queued' AND (attempts = 0 OR (purpose IN ('campaign','tier','gift','stamp','birthday') AND attempts BETWEEN 1 AND 2))) OR (status IN ('sending','sent','failed') AND attempts > 0) OR (status IN ('canceled','skipped') AND purpose IN ('campaign','tier','stamp','gift','birthday'))) AND (status = 'failed') = (failure IS NOT NULL) AND (failure IS NULL OR failure IN ('delivery','interrupted')));
--> statement-breakpoint
CREATE FUNCTION queue_club_mail() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='issued_rewards' THEN
   INSERT INTO mail_jobs(id,created_at,updated_at,member_id,purpose,language,status,attempts,due)
   SELECT 'gift:'||NEW.id,NEW.created_at,NEW.created_at,m.id,'gift',m.language,'queued',0,NEW.created_at FROM members m WHERE m.id=NEW.member_id;
 ELSE
   INSERT INTO mail_jobs(id,created_at,updated_at,member_id,purpose,language,status,attempts,due,priority)
   SELECT 'birthday:'||NEW.id,NEW.created_at,NEW.created_at,a.member_id,'birthday',NEW.language,'queued',0,NEW.created_at,0 FROM issued_rewards a WHERE a.id=NEW.award;
 END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER notify_gift AFTER INSERT ON issued_rewards FOR EACH ROW WHEN (NEW.origin='manual') EXECUTE FUNCTION queue_club_mail();
--> statement-breakpoint
CREATE TRIGGER notify_birthday AFTER INSERT ON birthday_notices FOR EACH ROW EXECUTE FUNCTION queue_club_mail();
--> statement-breakpoint
CREATE FUNCTION protect_campaign() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.state='canceled' OR NEW.revision<>OLD.revision+1 OR
    (OLD.state<>'draft' AND (NEW.state='draft' OR
    (to_jsonb(NEW)-'state'-'revision') IS DISTINCT FROM (to_jsonb(OLD)-'state'-'revision'))) THEN
   RAISE EXCEPTION 'campaign frozen' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER freeze_campaign BEFORE UPDATE OR DELETE ON campaigns FOR EACH ROW EXECUTE FUNCTION protect_campaign();
