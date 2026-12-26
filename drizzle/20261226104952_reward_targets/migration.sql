CREATE TABLE "reward_targets" (
	"reward" text PRIMARY KEY,
	"name" jsonb NOT NULL,
	"retired" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reward_targets" ADD CONSTRAINT "reward_targets_reward_reward_versions_id_fkey" FOREIGN KEY ("reward") REFERENCES "reward_versions"("id");
--> statement-breakpoint
-- Legacy grants lack proof of catalog identity. Do not bind them to a current lookalike.
CREATE FUNCTION pin_reward_target() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE catalog jsonb; label jsonb;
BEGIN
 SELECT payload::jsonb INTO STRICT catalog FROM restaurant_catalogs WHERE id=1 FOR SHARE;
 SELECT entry->'name' INTO label FROM jsonb_array_elements(
   catalog->(CASE WHEN NEW.kind='dish' THEN 'items' ELSE 'categories' END)) entry WHERE entry->>'id'=NEW.target;
 IF label IS NULL THEN RAISE EXCEPTION 'missing reward target' USING ERRCODE='23514'; END IF;
 INSERT INTO reward_targets(reward,name) VALUES(NEW.id,label);
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER pin_target AFTER INSERT ON reward_versions FOR EACH ROW
 WHEN (NEW.target IS NOT NULL) EXECUTE FUNCTION pin_reward_target();
--> statement-breakpoint
CREATE FUNCTION retire_reward_target() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM reward_targets WHERE NOT retired) THEN RETURN NULL; END IF;
 UPDATE reward_targets x SET retired=true FROM reward_versions v WHERE x.reward=v.id AND NOT x.retired
 AND NOT EXISTS (SELECT FROM jsonb_array_elements(NEW.payload::jsonb->(
   CASE WHEN v.kind='dish' THEN 'items' ELSE 'categories' END)) entry WHERE entry->>'id'=v.target);
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER retire_target AFTER UPDATE OF payload ON restaurant_catalogs FOR EACH ROW
 WHEN (NEW.payload IS DISTINCT FROM OLD.payload) EXECUTE FUNCTION retire_reward_target();
--> statement-breakpoint
CREATE TRIGGER frozen_target BEFORE UPDATE ON reward_targets FOR EACH ROW
 WHEN (OLD.retired OR NOT NEW.retired OR OLD.name IS DISTINCT FROM NEW.name OR OLD.reward<>NEW.reward)
 EXECUTE FUNCTION preserve_history();
--> statement-breakpoint
CREATE TRIGGER keep_target BEFORE DELETE ON reward_targets FOR EACH ROW EXECUTE FUNCTION preserve_history();
