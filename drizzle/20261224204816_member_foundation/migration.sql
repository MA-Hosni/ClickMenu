CREATE TABLE "mail_jobs" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"member_id" text,
	"challenge_id" text UNIQUE,
	"purpose" text NOT NULL,
	"language" text NOT NULL,
	"status" text NOT NULL,
	"attempts" integer NOT NULL,
	"updated_at" bigint NOT NULL,
	"failure" text,
	CONSTRAINT "mail_recipient" CHECK ((purpose = 'welcome' AND member_id IS NOT NULL AND challenge_id IS NULL) OR (purpose IN ('register','login') AND challenge_id IS NOT NULL AND status <> 'queued')),
	CONSTRAINT "mail_delivery" CHECK (language IN ('en','fr','ar') AND updated_at >= created_at AND ((status = 'queued' AND attempts = 0) OR (status IN ('sending','sent','failed') AND attempts > 0)) AND (status = 'failed') = (failure IS NOT NULL) AND (failure IS NULL OR failure IN ('delivery','interrupted')))
);
--> statement-breakpoint
CREATE TABLE "member_challenges" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"purpose" text NOT NULL,
	"language" text NOT NULL,
	"state" text DEFAULT 'open' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" bigint NOT NULL,
	"closed_at" bigint,
	"code_digest" text,
	"email" text,
	"email_key" text,
	"full_name" text,
	"phone" text,
	"birthday" date,
	CONSTRAINT "member_challenge_valid" CHECK (purpose IN ('register','login') AND language IN ('en','fr','ar') AND attempts BETWEEN 0 AND 5 AND expires_at > created_at),
	CONSTRAINT "member_challenge_payload" CHECK ((state = 'open' AND closed_at IS NULL AND attempts < 5 AND code_digest IS NOT NULL AND code_digest ~ '^[0-9a-f]{64}$' AND email IS NOT NULL AND email_key IS NOT NULL AND length(email) BETWEEN 3 AND 254 AND email !~ '[[:space:]]' AND email_key = lower(email COLLATE "C") AND ((purpose = 'register' AND num_nonnulls(full_name,phone,birthday) = 3 AND length(btrim(full_name)) BETWEEN 1 AND 120 AND length(btrim(phone)) BETWEEN 1 AND 32 AND birthday BETWEEN DATE '0001-01-01' AND DATE '9999-12-31') OR (purpose = 'login' AND num_nonnulls(full_name,phone,birthday) = 0))) OR (state IN ('consumed','superseded','expired','failed') AND closed_at IS NOT NULL AND closed_at >= created_at AND num_nonnulls(code_digest,email,email_key,full_name,phone,birthday) = 0))
);
--> statement-breakpoint
CREATE TABLE "member_sessions" (
	"token_digest" text PRIMARY KEY,
	"member_id" text NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint,
	CONSTRAINT "member_session_valid" CHECK (token_digest ~ '^[0-9a-f]{64}$' AND expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at))
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" text PRIMARY KEY,
	"created_at" bigint NOT NULL,
	"email" text NOT NULL,
	"email_key" text NOT NULL UNIQUE,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"birthday" date NOT NULL,
	"language" text NOT NULL,
	"code" text NOT NULL UNIQUE,
	"updated_at" bigint NOT NULL,
	"revision" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "member_identity" CHECK (length(email) BETWEEN 3 AND 254 AND email !~ '[[:space:]]' AND email_key = lower(email COLLATE "C") AND length(btrim(full_name)) BETWEEN 1 AND 120 AND length(btrim(phone)) BETWEEN 1 AND 32 AND birthday BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'),
	CONSTRAINT "member_valid" CHECK (language IN ('en','fr','ar') AND code ~ '^[A-HJKMNP-Z2-9]{8}$' AND revision > 0 AND created_at >= 0 AND updated_at >= created_at)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "mail_welcome_once" ON "mail_jobs" ("member_id") WHERE "purpose" = 'welcome';--> statement-breakpoint
CREATE INDEX "mail_member_history" ON "mail_jobs" ("member_id","created_at");--> statement-breakpoint
CREATE INDEX "mail_sending" ON "mail_jobs" ("updated_at") WHERE "status" = 'sending';--> statement-breakpoint
CREATE UNIQUE INDEX "member_challenge_current" ON "member_challenges" ("email_key","purpose") WHERE "state" = 'open';--> statement-breakpoint
CREATE INDEX "member_challenge_expiry" ON "member_challenges" ("expires_at") WHERE "state" = 'open';--> statement-breakpoint
CREATE INDEX "member_sessions_member" ON "member_sessions" ("member_id");--> statement-breakpoint
CREATE INDEX "member_sessions_expiry" ON "member_sessions" ("expires_at");--> statement-breakpoint
CREATE INDEX "members_joined" ON "members" ("created_at","id");--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD CONSTRAINT "mail_jobs_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");--> statement-breakpoint
ALTER TABLE "mail_jobs" ADD CONSTRAINT "mail_jobs_challenge_id_member_challenges_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "member_challenges"("id");--> statement-breakpoint
ALTER TABLE "member_sessions" ADD CONSTRAINT "member_sessions_member_id_members_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id");