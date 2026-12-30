import "./load-env.mjs"
import { verifiedConnectionString } from "../db/driver-config.ts"
import { readFileSync } from "node:fs"
import { readMigrationFiles } from "drizzle-orm/migrator"
import pg from "pg"

// Drizzle RC6 skips by name alone. Never let it adopt an unknown ledger.
const baseline = "20261218191950_commercial_baseline"
const migrations = readMigrationFiles({ migrationsFolder: "./drizzle" })
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for migration checks.")
const client = new pg.Client({
  connectionString: verifiedConnectionString(process.env.DATABASE_URL),
  connectionTimeoutMillis: 10000,
  statement_timeout: 10000,
})

async function compatible() {
  if (migrations[0]?.name !== baseline) return false
  const rows = async sql => (await client.query(sql)).rows
  const [target] = await rows(`SELECT current_schema() AS schema,
    to_regclass('public.__drizzle_migrations') AS ledger`)
  if (target.schema !== "public") return false
  if (!target.ledger) {
    const objects = await rows(`SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace
      UNION ALL SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace
      UNION ALL SELECT 1 FROM pg_type WHERE typnamespace='public'::regnamespace LIMIT 1`)
    return objects.length === 0
  }

  const installed = await rows("SELECT name, hash, created_at FROM public.__drizzle_migrations ORDER BY id")
  if (!installed.length || installed.some((row, i) =>
    row.name !== migrations[i]?.name || row.hash !== migrations[i]?.hash ||
    Number(row.created_at) !== migrations[i]?.folderMillis
  )) return false

  // RC6 stores a full baseline and incremental deltas. Only installed
  // additions must already exist. A non-additive change needs explicit review.
  const { ddl } = JSON.parse(readFileSync(`drizzle/${baseline}/snapshot.json`, "utf8"))
  for (const { name } of installed.slice(1)) {
    const { deltas } = JSON.parse(readFileSync(`drizzle/${name}/snapshot.json`, "utf8"))
    for (const { op, row, key } of deltas) {
      if (name === "20261229080000_club_points" && op === "alter" &&
          ['checks\u0000["public","loyalty_policies","stamp_terms"]',
           'checks\u0000["public","issued_rewards","grant_origin"]'].includes(key)) continue
      if (name === "20261226210212_communications" && op === "alter" &&
          ["mail_recipient","mail_delivery"].some(check => key === "checks\u0000" + JSON.stringify(["public","mail_jobs",check]))) continue
      // M04 extends the existing named recipient check with two member-only intents.
      if (name === "20261225184611_settlement_loyalty" && op === "alter" &&
          key === 'checks\u0000["public","mail_jobs","mail_recipient"]') continue
      if (name === "20261226103822_rewards" && op === "alter" &&
          ["visit_id","card","generation"].some(column => key === "columns\u0000" + JSON.stringify(["public","issued_rewards",column]))) continue
      if(name==="20261230124101_membership_levels" && op==="drop" && key==='uniques\u0000["public","tier_versions","tier_versions_policy_threshold_unique"]'){
        const i=ddl.findIndex(r=>r.table==="tier_versions"&&r.name==="tier_versions_policy_threshold_unique")
        if(i<0)return false
        ddl.splice(i,1)
        continue
      }
      if (op !== "create") return false
      ddl.push(row)
    }
  }
  const objects = await rows(`
    SELECT 'tables' AS kind, relname::text AS name FROM pg_class
      WHERE relnamespace='public'::regnamespace AND relkind='r'
    UNION ALL SELECT 'columns', c.relname || '.' || a.attname FROM pg_attribute a
      JOIN pg_class c ON c.oid=a.attrelid WHERE c.relnamespace='public'::regnamespace
      AND a.attnum>0 AND NOT a.attisdropped
    UNION ALL SELECT 'indexes', tablename || '.' || indexname FROM pg_indexes WHERE schemaname='public'
    UNION ALL SELECT 'constraints', c.relname || '.' || conname FROM pg_constraint
      JOIN pg_class c ON c.oid=conrelid WHERE connamespace='public'::regnamespace`)
  const found = new Set(objects.map(row => row.kind + ":" + row.name))
  for (const { entityType, name, table } of ddl) {
    const kind = ["pks", "checks", "uniques", "fks"].includes(entityType) ? "constraints" : entityType
    if (!found.has(kind + ":" + (table ? table + "." : "") + name)) return false
  }
  const [state] = await rows(`SELECT EXISTS (SELECT 1 FROM public.restaurant_catalogs WHERE id=1) AS seeded,
        count(*) FILTER (WHERE proname='preserve_history' AND NOT tgdeferrable) >= 10 AS immutable,
        count(*) FILTER (WHERE proname='verify_line' AND tginitdeferred) >= 3 AS lines,
        count(*) FILTER (WHERE proname='verify_receipt' AND tginitdeferred) >= 2 AS receipts,
        count(*) FILTER (WHERE proname='verify_hold' AND tginitdeferred) >= 2 AS holds
      FROM pg_trigger JOIN pg_proc p ON tgfoid=p.oid JOIN pg_class c ON tgrelid=c.oid
      WHERE pronamespace='public'::regnamespace AND relnamespace='public'::regnamespace
        AND NOT tgisinternal AND tgenabled='O'`)
  if (installed.some(row => row.name === "20261225092600_visit_members")) {
    const [link] = await rows(`SELECT EXISTS (SELECT FROM pg_trigger
      WHERE tgrelid='public.visit_members'::regclass AND tgname='immutable_visit_member'
      AND tgfoid='public.preserve_history()'::regprocedure AND tgenabled='O' AND tgtype=27)
      AND EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.visit_members'::regclass
      AND confrelid='public.command_receipts'::regclass AND condeferred) AS intact`)
    if (!link.intact) return false
  }
  if (installed.some(row => row.name === "20261225184611_settlement_loyalty")) {
    // tgtype 5 is AFTER INSERT FOR EACH ROW. No predicate may skip a visit.
    const [opening] = await rows(`SELECT EXISTS (SELECT FROM pg_trigger
      WHERE tgrelid='public.table_visits'::regclass AND tgname='opening_policy'
        AND tgfoid=to_regprocedure('public.pin_visit_policy()') AND tgenabled='O'
        AND tgtype=5 AND tgqual IS NULL AND tgnargs=0 AND NOT tgdeferrable) AS intact`)
    if (!opening.intact) {
      process.exitCode = 2
      return false
    }
    const [proof] = await rows(`SELECT count(*)=3 AS intact FROM pg_trigger
      WHERE tgenabled='O' AND (
        (tgrelid='public.visit_settlements'::regclass AND tgname='settlement_proof' AND tginitdeferred AND tgfoid='public.prove_settlement()'::regprocedure)
        OR (tgrelid='public.visit_settlements'::regclass AND tgname='earn' AND tgfoid='public.earn_visit()'::regprocedure)
        OR (tgrelid='public.payment_reversals'::regclass AND tgname='compensate' AND tgfoid='public.compensate_payment()'::regprocedure))`)
    if (!proof.intact) return false
  }
  if (installed.some(row => row.name === "20261226103822_rewards")) {
    const [rewards] = await rows(`SELECT count(*)=5 AND to_regprocedure('public.stamp_offer(text,integer,text)') IS NOT NULL AND to_regprocedure('public.issue_gift(text,text,text,text,timestamptz,text)') IS NOT NULL AND to_regprocedure('public.prepare_birthday(text,timestamptz,text)') IS NOT NULL AS intact
      FROM pg_trigger WHERE tgenabled='O' AND (
        (tgrelid='public.reward_holds'::regclass AND tgname='hold_transition' AND tgtype=31 AND tgfoid='public.hold_transition()'::regprocedure)
        OR (tgrelid='public.issued_rewards'::regclass AND tgname='grant_enabled' AND tgtype=7 AND tgfoid='public.check_grant()'::regprocedure)
        OR (tgfoid='public.release_reward()'::regprocedure AND (
          (tgrelid='public.visit_settlements'::regclass AND tgname='release_visit' AND tgtype=5)
          OR (tgrelid='public.dine_in_orders'::regclass AND tgname='release_ticket' AND tgtype=17)
          OR (tgrelid='public.reward_events'::regclass AND tgname='release_void' AND tgtype=5))))`)
    if (!rewards.intact) return false
  }
  if (installed.some(row => row.name === "20261226104952_reward_targets")) {
    const [targets] = await rows(`SELECT count(*)=2 AS intact FROM pg_trigger WHERE tgenabled='O' AND (
      (tgrelid='public.reward_versions'::regclass AND tgname='pin_target' AND tgtype=5 AND tgfoid='public.pin_reward_target()'::regprocedure)
      OR (tgrelid='public.restaurant_catalogs'::regclass AND tgname='retire_target' AND tgtype=17 AND tgfoid='public.retire_reward_target()'::regprocedure))`)
    if (!targets.intact) return false
  }
  if (installed.some(row => row.name === "20261226153705_club_administration")) {
    const [club] = await rows(`SELECT count(*)=3 AS intact FROM information_schema.columns
      WHERE table_schema='public' AND (table_name,column_name,data_type) IN
      (('activity_events','club_change','jsonb'),('club_settings','brand','text'),('tier_versions','presentation','jsonb'))`)
    if (!club.intact) return false
  }
  if (installed.some(row => row.name === "20261226210212_communications")) {
    const [mail] = await rows(`SELECT count(*)=3 AS intact FROM pg_trigger
      WHERE tgenabled='O' AND NOT tgisinternal AND
      ((tgname='notify_gift' AND tgrelid='public.issued_rewards'::regclass AND tgfoid='public.queue_club_mail()'::regprocedure)
      OR (tgname='notify_birthday' AND tgrelid='public.birthday_notices'::regclass AND tgfoid='public.queue_club_mail()'::regprocedure)
      OR (tgname='freeze_campaign' AND tgrelid='public.campaigns'::regclass AND tgfoid='public.protect_campaign()'::regprocedure))`)
    if (!mail.intact) return false
  }
  if (installed.some(row => row.name === "20261229080000_club_points")) {
    const [points] = await rows(`SELECT count(*)=2 AND to_regprocedure('public.club_points(text)') IS NOT NULL AS intact
      FROM pg_trigger WHERE tgenabled='O' AND (
        (tgrelid='public.loyalty_entries'::regclass AND tgname='points_credit' AND tgtype=5 AND tgfoid='public.reconcile_points()'::regprocedure)
        OR (tgrelid='public.club_settings'::regclass AND tgname='complete_promises' AND tgtype=17 AND tgfoid='public.fulfill_stamp_promises()'::regprocedure))`)
    if (!points.intact) return false
    if (installed.some(row => row.name === "20261229205943_points_program")) {
      const [rules]=await rows(`SELECT count(*)=6 AS intact FROM pg_trigger WHERE tgenabled='O' AND (
        (tgrelid='members'::regclass AND tgname='welcome_points' AND tgtype=5 AND tgfoid='register_points()'::regprocedure)
        OR (tgrelid IN ('points_programs'::regclass,'points_steps'::regclass,'points_credits'::regclass,
          'points_registrations'::regclass,'points_unlocks'::regclass) AND tgtype=27 AND tgfoid='preserve_history()'::regprocedure))`)
      if (!rules.intact) return false
    }
  }
  if(installed.some(row=>row.name==="20261230124101_membership_levels")){
    const [levels]=await rows(`SELECT count(*)=5 AS intact FROM pg_trigger WHERE tgenabled='O' AND (
      (tgrelid='club_settings'::regclass AND tgname='promote_levels' AND tgtype=17 AND tgfoid='publish_levels()'::regprocedure)
      OR (tgrelid='visit_settlements'::regclass AND tgname='pin_level_rate' AND tgtype=7 AND tgfoid='pin_level_rate()'::regprocedure)
      OR (tgrelid='tier_versions'::regclass AND tgname='level_key' AND tgtype=7 AND tgfoid='assign_level()'::regprocedure)
      OR (tgrelid='level_grants'::regclass AND tgtype in (7,27) AND tgfoid='preserve_history()'::regprocedure))`)
    if(!levels.intact)return false
    const definitions = await rows(`select proname,prosrc from pg_proc
      where oid in ('public.level_schedule_changed(text,jsonb)'::regprocedure,
        'public.publish_levels()'::regprocedure,'public.compensate_payment()'::regprocedure,
        'public.earn_visit()'::regprocedure,'public.level_rank(text,text,bigint)'::regprocedure,
        'public.held_level(text,text,bigint)'::regprocedure,
        'public.level_rate(text,text,bigint)'::regprocedure)`)
    const source = readFileSync("drizzle/20261230124101_membership_levels/migration.sql","utf8")
    if (definitions.length !== 7 || definitions.some(({proname,prosrc}) =>
      source.split("FUNCTION " + proname + "(")[1]?.split("$$")[1] !== prosrc)) return false
  }
  return Object.values(state).every(value => value === true)
}

try {
  await client.connect()
  if (!(await compatible())) process.exitCode ??= 1
} catch {
  process.exitCode = 1
} finally {
  await client.end()
}
