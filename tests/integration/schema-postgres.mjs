import "../support/disable-realtime.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomInt, randomBytes, createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { appendFileSync, cpSync, readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { once } from "node:events";
import pg from "pg";
import { reconcileOutbox } from "../../scripts/reconcile-outbox.mjs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { createTestCatalog } from "../support/catalog-fixture.mjs";

// Never consume application connection strings. Only a private test cluster on loopback.
const bin = process.env.PG_BIN;
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();
let container;
const root = mkdtempSync(join(tmpdir(), "clickmenu-schema-"));
const data = join(root, "data");
const ctl = (...args) =>
  execFileSync(join(bin, "pg_ctl"), ["-D", data, "-w", ...args]);
let port;
const password = randomBytes(32).toString("hex");
const connection = (database) => ({
  host: "127.0.0.1",
  port,
  password,
  user: "postgres",
  database,
  ssl: false,
});
const digest = () => createHash("sha256").update(randomBytes(32)).digest("hex");

async function bootstrap(database) {
  const secret = randomBytes(30).toString("base64url");
  const cli = spawn(
    "script",
    ["-qec", "node scripts/admin-password.mjs", "/dev/null"],
    {
      timeout: 30000,
      env: {
        PATH: process.env.PATH,
        DATABASE_DRIVER: "postgres",
        DATABASE_URL_POOLED: "",
        DATABASE_URL:
          "postgresql://postgres:" +
          password +
          "@127.0.0.1:" +
          port +
          "/" +
          database,
      },
    }
  );
  let buffer = "";
  const prompts = [
    "New administrator password: ",
    "Repeat administrator password: ",
  ];
  cli.stdout.on("data", (chunk) => {
    buffer += chunk;
    if (prompts.length && buffer.includes(prompts[0])) {
      prompts.shift();
      buffer = "";
      cli.stdin.write(secret + "\r");
    }
  });
  const [code] = await once(cli, "close");
  assert.equal(code, 0, "Administrator CLI failed");
  assert.equal(prompts.length, 0);
}

async function rehearse(database) {
  const client = new pg.Client(connection(database));
  await client.connect();
  const query = (sql, params) => client.query(sql, params);
  const scalar = async (sql) => (await query(sql)).rows[0].value;
  const reject = async (sql, code = "23514") =>
    assert.rejects(query(sql), { code });
  try {
    assert.equal(
      await scalar(
        "SELECT count(*)::int AS value FROM pg_tables WHERE schemaname='public'"
      ),
      0
    );
    const db = drizzle({ client });
    const config = {
      migrationsFolder: "./drizzle",
      migrationsSchema: "public",
      migrationsTable: "__drizzle_migrations",
    };
    const directories = readdirSync(config.migrationsFolder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name).sort();
    assert.match(directories[4] ?? "", /^\d{14}_rewards$/);
    assert.equal(directories[5],"20261226104952_reward_targets");
    assert.equal(directories[6],"20261226153705_club_administration");
    assert.equal(directories[7],"20261226210212_communications");
    assert.equal(directories[8],"20261229080000_club_points");
    assert.equal(directories[9],"20261229205943_points_program");
    assert.equal(directories[10],"20261230124101_membership_levels");
    assert.equal(directories.length,11);
    assert.deepEqual(directories.slice(0,4), ["20261218191950_commercial_baseline", "20261224204816_member_foundation", "20261225092600_visit_members", "20261225184611_settlement_loyalty"]);
    assert.match(directories[3], /^\d{14}_settlement_loyalty$/);
    if (database === "incompatible") {
      await query("CREATE TABLE unrelated(id integer); INSERT INTO unrelated VALUES (7)");
      assert.throws(() => cli(database), /target refused/);
      assert.equal(await scalar("SELECT to_regclass('__drizzle_migrations') AS value"), null);
      await query("CREATE TABLE __drizzle_migrations(id serial, name text, hash text, created_at bigint)");
      await query("INSERT INTO __drizzle_migrations(name,hash,created_at) VALUES ('prelaunch','unknown',9999999999999)");
      assert.throws(() => cli(database), /target refused/);
      assert.equal(await scalar("SELECT id AS value FROM unrelated"), 7);
      assert.equal(await scalar("SELECT to_regclass('sessions') AS value"), null);
      console.log("PASS unrelated schema and incompatible ledger refused without changes");
      return;
    }
    if (database === "upgrade") {
      // Install only the original bytes, then populate real V2 fixtures below.
      const folder = join(root, "v2");
      cpSync(join("drizzle", directories[0]), join(folder, directories[0]), { recursive: true });
      await migrate(db, { ...config, migrationsFolder: folder });
    } else if (database === "first_run") {
      cli(database);
      cli(database);
      const original = await scalar("select pg_get_functiondef('level_schedule_changed(text,jsonb)'::regprocedure) as value")
      await query("create or replace function level_schedule_changed(previous text,proposed jsonb) returns boolean language sql stable as 'select false'")
      assert.throws(() => cli(database), /target refused/)
      await query(original)
      const held = await scalar("select pg_get_functiondef('held_level(text,text,bigint)'::regprocedure) as value")
      await query(held.replace("LIMIT 1", "LIMIT 0"))
      assert.throws(() => cli(database), /target refused/)
      await query(held)
      await query("ALTER TABLE table_visits DISABLE TRIGGER opening_policy");
      assert.throws(() => cli(database), /target refused/);
      await query("ALTER TABLE table_visits ENABLE TRIGGER opening_policy");
      const drop = "DROP TRIGGER opening_policy ON table_visits";
      const bind = "CREATE TRIGGER opening_policy AFTER INSERT ON table_visits FOR EACH ROW EXECUTE FUNCTION pin_visit_policy()";
      await query(drop);
      assert.throws(() => cli(database), /opening_policy/);
      for (const broken of [
        bind.replace("table_visits", "restaurant_tables"),
        bind.replace("pin_visit_policy", "preserve_history"),
        bind.replace("AFTER", "BEFORE"),
        bind.replace("INSERT", "UPDATE"),
        bind.replace("EXECUTE", "WHEN (false) EXECUTE"),
      ]) {
        await query(broken);
        assert.throws(() => cli(database), /opening_policy/);
        await query(drop.replace("table_visits", broken.includes("restaurant_tables") ? "restaurant_tables" : "table_visits"));
      }
      await query(bind);
      for (const trigger of ["earn","settlement_proof"]) {
        await query("ALTER TABLE visit_settlements DISABLE TRIGGER "+trigger);
        assert.throws(() => cli(database), /target refused/);
        await query("ALTER TABLE visit_settlements ENABLE TRIGGER "+trigger);
      }
      cli(database);
      await query("BEGIN");
      await query("INSERT INTO table_visits(id,created_at,last_activity_at) VALUES ('pin',1,1)");
      assert.equal(await scalar("SELECT count(*)::int AS value FROM visit_policies WHERE visit_id='pin' AND policy='club:starter'"),1);
      await query("ROLLBACK");
      console.log("PASS opening_policy binding, timing, event, scope and snapshot");
    } else {
      await migrate(db, config);
    }
    if (database !== "upgrade") await migrate(db, config);
    assert.equal(
      await scalar(
        "SELECT count(*)::int AS value FROM __drizzle_migrations"
      ),
      database === "upgrade" ? 1 : directories.length
    );
    assert.equal(
      await scalar(
        "SELECT count(*)::int AS value FROM pg_tables WHERE schemaname='public'"
      ),
      database === "upgrade" ? 28 : 59
    );
    const bindings = (await query(`SELECT proname, count(*)::int AS n, bool_and(tgenabled='O') enabled,
      bool_and(tgdeferrable AND tginitdeferred) deferred FROM pg_trigger JOIN pg_proc ON pg_proc.oid=tgfoid
      WHERE NOT tgisinternal AND pronamespace='public'::regnamespace GROUP BY proname ORDER BY proname`)).rows;
    assert.deepEqual(bindings, [
      ...(database === "upgrade" ? [{ proname:"preserve_history", n:10, enabled:true, deferred:false }] : [
        { proname:"assign_level", n:1, enabled:true, deferred:false },
        { proname:"check_grant", n:1, enabled:true, deferred:false },
        { proname:"compensate_payment", n:1, enabled:true, deferred:false },
        { proname:"earn_visit", n:1, enabled:true, deferred:false },
        { proname:"fulfill_stamp_promises", n:1, enabled:true, deferred:false },
        { proname:"guard_close", n:7, enabled:true, deferred:false },
        { proname:"hold_transition", n:1, enabled:true, deferred:false },
        { proname:"pin_level_rate", n:1, enabled:true, deferred:false },
        { proname:"pin_reward_target", n:1, enabled:true, deferred:false },
        { proname:"pin_visit_policy", n:1, enabled:true, deferred:false },
        { proname:"preserve_history", n:38, enabled:true, deferred:false },
        { proname:"protect_campaign", n:1, enabled:true, deferred:false },
        { proname:"prove_settlement", n:2, enabled:true, deferred:true },
        { proname:"publish_levels", n:1, enabled:true, deferred:false },
        { proname:"queue_club_mail", n:2, enabled:true, deferred:false },
        { proname:"reconcile_points", n:1, enabled:true, deferred:false },
        { proname:"register_points", n:1, enabled:true, deferred:false },
        { proname:"release_reward", n:3, enabled:true, deferred:false },
        { proname:"retire_reward_target", n:1, enabled:true, deferred:false },
        { proname:"validate_schedule", n:1, enabled:true, deferred:false },
      ]),
      { proname: "verify_hold", n: 2, enabled: true, deferred: true },
      { proname: "verify_line", n: 3, enabled: true, deferred: true },
      { proname: "verify_receipt", n: 2, enabled: true, deferred: true },
    ]);
    assert.equal(await scalar("SELECT count(*)::int AS value FROM restaurant_catalogs WHERE id=1 AND revision=0 AND price_reviewed_at IS NULL"), 1);
    for (const table of ["restaurant_settings", "image_upload_capacity", "menu_images"])
      assert.equal(await scalar("SELECT count(*)::int AS value FROM " + table), 0);
    for (const name of ["orders", "legacy_orders_archive"])
      assert.equal(await scalar("SELECT to_regclass('" + name + "') AS value"), null);
    if (process.platform === "linux") {
      await bootstrap(database);
      assert.equal(
        await scalar(
          "SELECT credential_version AS value FROM admin_credentials WHERE id=1"
        ),
        1
      );
    } else {
      console.log("Skipping interactive admin CLI (requires Linux util-linux script)");
    }
    await reject("INSERT INTO sessions(token_hash,credential_version,expires_at,created_at) VALUES ('test',1,2,1)");
    await query("INSERT INTO sessions(device_id,token_hash,credential_version,expires_at,created_at) VALUES ('device','test',1,2,1)");
    const catalog = createTestCatalog();
    await query(
      "INSERT INTO restaurant_catalogs(payload,revision,price_reviewed_revision,price_reviewed_at,updated_at) VALUES ($1,1,1,1,1) ON CONFLICT (id) DO UPDATE SET payload=$1, revision=1, price_reviewed_revision=1, price_reviewed_at=1",
      [JSON.stringify(catalog)]
    );
    assert.deepEqual(
      JSON.parse(
        await scalar(
          "SELECT payload AS value FROM restaurant_catalogs WHERE revision=price_reviewed_revision"
        )
      ),
      catalog
    );
    const qr = digest();
    await query(
      "INSERT INTO restaurant_tables(id,label,qr_token_hash,created_at,updated_at) VALUES ('a','A',$1,1,1),('b','B',$2,1,1)",
      [qr, digest()]
    );
    assert.equal(
      (
        await query(
          "SELECT id FROM restaurant_tables WHERE qr_token_hash=$1 AND qr_status='active'",
          [qr]
        )
      ).rows[0].id,
      "a"
    );
    await query(
      "INSERT INTO preparation_stations(id,name,created_at) VALUES ('hot','Hot',1),('cold','Cold',1)"
    );
    await query("INSERT INTO rate_limits VALUES ('test',1,1)");
    await reject("INSERT INTO rate_limits VALUES ('test',1,1)", "23505");
    await query(`
      INSERT INTO dine_in_orders(id,tracking_token_hash,idempotency_key_hash,request_hash,table_id,table_label_snapshot,subtotal_millimes,total_millimes,created_at,updated_at)
      VALUES ('current',repeat('1',64),repeat('2',64),repeat('3',64),'b','B',100,100,1,1);
      INSERT INTO dine_in_order_items(id,order_id,line_number,product_name_snapshot,quantity,unit_price_millimes,line_subtotal_millimes,option_snapshots)
      VALUES ('current-line','current',1,'Dish',1,100,100,'[]')`);
    await reject("INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) VALUES ('invalid',1,'current-line',1,'confirmed',1)");
    const receipt = `INSERT INTO command_receipts(id,created_at,actor_scope,operation,key_digest,request_digest,resource_id,result_revision,response_code)
      VALUES ('cmd',1,'actor','submit',repeat('1',64),repeat('2',64),'current',1,201)`;
    await query(receipt);
    await reject(receipt.replace("'cmd'", "'retry'"), "23505");
    await reject("UPDATE command_receipts SET result_revision=2");
    await scenario(database, query, scalar, reject);
    await checkRetirement(client);
    if (database === "upgrade") {
      const snapshot = async () => (await query(`SELECT
        (SELECT jsonb_agg(v ORDER BY id) FROM table_visits v) visits,
        (SELECT jsonb_agg(o ORDER BY id) FROM dine_in_orders o) orders,
        (SELECT jsonb_agg(l ORDER BY id) FROM dine_in_order_items l) lines,
        (SELECT jsonb_agg(p ORDER BY id) FROM payments p) payments,
        (SELECT jsonb_agg(i ORDER BY id) FROM payment_items i) items,
        (SELECT jsonb_agg(r ORDER BY id) FROM payment_reversals r) reversals`)).rows[0];
      const before = await snapshot();
      assert.equal(before.payments.length, 2);
      await query("CREATE TABLE members(id integer)");
      assert.throws(() => cli(database), /migrate failed/);
      assert.equal(await scalar("SELECT to_regclass('mail_jobs') AS value"), null);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"), 1);
      await query("ALTER TABLE members RENAME TO collision_fixture");
      cpSync(join("drizzle", directories[1]), join(join(root, "v2"), directories[1]), { recursive: true });
      await migrate(db, { ...config, migrationsFolder: join(root, "v2") });
      await query(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
        VALUES ('prior',1,'a@example.test','a@example.test','Fixture','123','2000-01-01','en','ABCDEFGH',1)`);
      await query("CREATE TABLE visit_member_history(id integer)");
      assert.throws(() => cli(database), /migrate failed/);
      assert.equal(await scalar("SELECT to_regclass('visit_members') AS value"), null);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"), 2);
      await query("ALTER TABLE visit_member_history RENAME TO failed_increment");
      cpSync(join("drizzle", directories[2]), join(root, "v2", directories[2]), { recursive: true });
      await migrate(db, { ...config, migrationsFolder: join(root, "v2") });
      await query("INSERT INTO visit_members(visit_id,member_id,source,linked_at,order_id) VALUES ('v','prior','automatic',3,'ticket')");
      await query("CREATE TABLE settlement_lines(id integer)");
      assert.throws(() => cli(database), /migrate failed/);
      assert.equal(await scalar("SELECT to_regclass('visit_settlements') AS value"), null);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"), 3);
      await query("ALTER TABLE settlement_lines RENAME TO failed_accounting");
      cpSync(join("drizzle",directories[3]),join(root,"v2",directories[3]),{recursive:true});
      await migrate(db,{...config,migrationsFolder:join(root,"v2")});
      assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"),4);
      await query("CREATE TABLE reward_holds(id integer)");
      assert.throws(()=>cli(database),/migrate failed/);
      assert.equal(await scalar("SELECT to_regclass('birthday_notices') AS value"),null);
      await query("ALTER TABLE reward_holds RENAME TO failed_hold");
      for (const name of directories.slice(4,6))
        cpSync(join("drizzle",name),join(root,"v2",name),{recursive:true});
      await migrate(db,{...config,migrationsFolder:join(root,"v2")});
      assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"),6);
      await query("ALTER TABLE tier_versions ADD COLUMN presentation text");
      assert.throws(()=>cli(database),/migrate failed/);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM information_schema.columns WHERE table_name='club_settings' AND column_name='brand'"),0);
      await query("ALTER TABLE tier_versions RENAME COLUMN presentation TO failed_presentation");
      cpSync(join("drizzle",directories[6]),join(root,"v2",directories[6]),{recursive:true});
      await migrate(db,{...config,migrationsFolder:join(root,"v2")});
      await query("INSERT INTO mail_jobs(id,member_id,purpose,language,status,attempts,created_at,updated_at) VALUES('upgrade-pending','prior','welcome','en','queued',0,1,1) ON CONFLICT DO NOTHING");
      const pending = await scalar("SELECT count(*)::int AS value FROM mail_jobs WHERE status='queued'");
      assert.ok(pending>0);
      await query("ALTER TABLE mail_jobs ADD COLUMN lease text");
      assert.throws(()=>cli(database),/migrate failed/);
      assert.equal(await scalar("SELECT to_regclass('campaigns') AS value"),null);
      await query("ALTER TABLE mail_jobs RENAME COLUMN lease TO failed_lease");
      for (const dir of directories.slice(7,9))
        cpSync(join("drizzle",dir),join(root,"v2",dir),{recursive:true});
      await migrate(db,{...config,migrationsFolder:join(root,"v2")});
      const previousPoints = await scalar("select club_points('prior') as value");
      await query("CREATE TABLE points_steps(collision int)");
      assert.throws(()=>cli(database),/migrate failed/);
      assert.equal(await scalar("select to_regclass('points_programs') as value"),null);
      await query("ALTER TABLE points_steps RENAME TO collision_probe");
      cli(database);
      assert.equal(await scalar("select club_points('prior') as value"),previousPoints);
      cli(database);
      cli(database);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM mail_jobs WHERE status='queued'"),pending);
      await query("ALTER TABLE issued_rewards DISABLE TRIGGER notify_gift");
      assert.throws(()=>cli(database),/target refused/);
      await query("ALTER TABLE issued_rewards ENABLE TRIGGER notify_gift");
      assert.deepEqual(await snapshot(), before);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM members WHERE id='prior'"), 1);
      assert.equal(await scalar("SELECT count(*)::int AS value FROM visit_members"), 1);
      assert.equal(await scalar("SELECT member_id AS value FROM visit_members WHERE visit_id='v' AND order_id='ticket'"),"prior");
      await query("ALTER TABLE visit_members DISABLE TRIGGER immutable_visit_member");
      assert.throws(() => cli(database), /target refused/);
      await query("ALTER TABLE visit_members ENABLE TRIGGER immutable_visit_member");
      await query("ALTER TABLE payment_reversals DISABLE TRIGGER compensate");
      assert.throws(() => cli(database), /target refused/);
      await query("ALTER TABLE payment_reversals ENABLE TRIGGER compensate");
      for(const [table,trigger] of [["reward_holds","hold_transition"],["reward_versions","pin_target"],["restaurant_catalogs","retire_target"]]) {
        await query("ALTER TABLE "+table+" DISABLE TRIGGER "+trigger);
        assert.throws(()=>cli(database),/target refused/);
        await query("ALTER TABLE "+table+" ENABLE TRIGGER "+trigger);
      }
      cli(database);
      console.log("PASS populated V2 upgrade, failure rollback, repeat and financial preservation");
    } else if (database === "first_run") {
      const { testMembers } = await import("./members.mjs");
      await testMembers(connection(database));
      await futureMigration(database, query, scalar);
    } else {
      await query("UPDATE __drizzle_migrations SET hash='mismatch' WHERE id=1");
      assert.throws(() => cli(database), /target refused/);
      await query("UPDATE __drizzle_migrations SET hash=$1 WHERE id=1", [readMigrationFiles(config)[0].hash]);
      cli(database);
      await query("ALTER INDEX member_challenge_current RENAME TO missing_index");
      assert.throws(() => cli(database), /target refused/);
      await query("ALTER INDEX missing_index RENAME TO member_challenge_current");
      await query("ALTER TABLE restaurant_tables RENAME COLUMN label TO missing_label");
      assert.throws(() => cli(database), /target refused/);
    }
    console.log(database, "passed");
  } finally {
    await client.end();
  }
}

let started = false;
try {
  if (bin) {
    const version = execFileSync(join(bin, "postgres"), ["--version"], {
      encoding: "utf8",
    });
    assert.match(version, /PostgreSQL\) 17\./);
    port = randomInt(30000, 55000);
    writeFileSync(join(root, "pw"), password + "\n", { mode: 0o600 });
    execFileSync(join(bin, "initdb"), [
      "--pwfile=" + join(root, "pw"),
      "--no-sync",
      "-D",
      data,
      "-A",
      "scram-sha-256",
      "--no-locale",
      "-E",
      "UTF8",
      "-U",
      "postgres",
    ]);
    ctl(
      "-l",
      join(root, "log"),
      "-o",
      "-p " + port + " -h 127.0.0.1 -k ''",
      "start"
    );
    started = true;
  } else {
    const envFile = join(root, "postgres.env");
    writeFileSync(envFile, "POSTGRES_PASSWORD=" + password + "\n", {
      mode: 0o600,
    });
    container = docker(
      "run",
      "--detach",
      "--rm",
      "--publish",
      "127.0.0.1::5432",
      "--env-file",
      envFile,
      "postgres:17"
    );
    const mapping = docker("port", container, "5432/tcp");
    assert.match(mapping, /^127\.0\.0\.1:\d+$/);
    port = Number(mapping.split(":")[1]);
    docker(
      "exec",
      container,
      "sh",
      "-ec",
      "for i in $(seq 1 60); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 1; done; exit 1"
    );
  }
  const admin = new pg.Client(connection("postgres"));
  await admin.connect();
  try {
    await admin.query("CREATE DATABASE loyalty_test TEMPLATE template0");
    const { checkLoyalty } = await import("./loyalty.mjs");
    await admin.query("CREATE DATABASE optional_test TEMPLATE template0");
    await admin.query("CREATE DATABASE legacy_test TEMPLATE template0");
    const prefix=join(root,"before-rewards");
    for(const name of readdirSync("drizzle").sort().slice(0,4)) {
      cpSync(join("drizzle",name),join(prefix,name),{recursive:true});
    }
    await checkLoyalty(connection("legacy_test"),prefix);
    const ten=join(root,"before-levels")
    for(const name of readdirSync("drizzle").sort().slice(0,10))
      cpSync(join("drizzle",name),join(ten,name),{recursive:true})
    await admin.query("CREATE DATABASE levels_test TEMPLATE template0")
    const {checkLevels}=await import("./levels.mjs")
    await checkLevels(connection("levels_test"),ten)
    await admin.query("CREATE DATABASE outgoing_test TEMPLATE template0")
    const {checkOutgoing}=await import("./outgoing-levels.mjs")
    await checkOutgoing(connection("outgoing_test"),ten)
    const nine=join(root,"before-designer");
    for (const name of readdirSync("drizzle").sort().slice(0,9))
      cpSync(join("drizzle",name),join(nine,name),{recursive:true});
    const { checkPointsUpgrade } = await import("./loyalty.mjs")
    for(const mode of ["custom","paused"]){
      await admin.query("CREATE DATABASE "+mode+"_upgrade TEMPLATE template0")
      await checkPointsUpgrade(connection(mode+"_upgrade"),nine,mode)
    }
    await admin.query("CREATE DATABASE birthday_test TEMPLATE template0");
    await checkLoyalty(connection("birthday_test"));
    await checkLoyalty(connection("optional_test"));
    await admin.query("CREATE DATABASE publish_first TEMPLATE template0");
    await checkLoyalty(connection("publish_first"));
    await admin.query("CREATE DATABASE reverse_first TEMPLATE template0");
    await checkLoyalty(connection("reverse_first"));
    await checkLoyalty(connection("loyalty_test"));
    for (const database of ["first_run", "second_run", "incompatible", "upgrade"]) {
      await admin.query("CREATE DATABASE " + database + " TEMPLATE template0");
      await rehearse(database);
    }
    await admin.query("CREATE DATABASE reporting_test TEMPLATE template0");
    const { checkReport } = await import("./report-postgres.mjs");
    await checkReport(connection("reporting_test"));
    await admin.query("CREATE DATABASE admin_test TEMPLATE template0");
    const { testAdmin } = await import("./admin-foundations.mjs");
    await testAdmin(connection("admin_test"), join(root, "chrome"));
  } finally {
    await admin.end();
  }
} finally {
  if (container) docker("rm", "--force", container);
  if (started) ctl("-m", "fast", "stop");
  rmSync(root, { recursive: true, force: true });
}

function cli(database, args = ["migrate"], cwd = process.cwd()) {
  const kit = join(process.cwd(), "node_modules/drizzle-kit/bin.js");
  const npm = args[0] === "migrate" && cwd === process.cwd();
  const result = spawnSync(process.execPath, npm ? [process.env.npm_execpath, "run", "db:migrate"] : [kit, ...args], {
    cwd, timeout: 60000, encoding: "utf8",
    env: {
      ...process.env, DATABASE_DRIVER: "postgres", DATABASE_URL_POOLED: "",
      DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:${port}/${database}`,
    },
  });
  if (result.status !== 0) {
    if ((result.stdout + result.stderr).includes("table_visits.opening_policy")) throw Error("target refused opening_policy");
    if ((result.stdout + result.stderr).includes("Migration target unverified")) throw Error("target refused");
    throw Error("Drizzle " + args[0] + " failed");
  }
}

async function checkRetirement(client) {
  const audience = "clickmenu:production:clickmenu-production:staff";
  const current = "clickmenu:restaurant:test:staff";
  const options = { audience, before: new Date(100).toISOString() };
  const query = (sql, params) => client.query(sql, params);
  const payments = async () => (await query("SELECT * FROM payments ORDER BY id")).rows;
  const before = await payments();
  await query(`INSERT INTO realtime_outbox
    (id,created_at,event_type,aggregate_id,version,audience,next_attempt_at,lease_until,delivered_at) VALUES
    ('retire-session',1,'sessions.changed','sessions',2,$1,1,NULL,NULL),
    ('retire-visit',1,'operations.changed','v',1,$1,1,1,NULL),
    ('retire-independent',1,'operations.changed','catalog',1,'clickmenu:restaurant:independent:staff',1,NULL,NULL),
    ('retire-live',1,'operations.changed','catalog',1,$2,1,NULL,NULL),
    ('retire-lease',1,'operations.changed','ordering',1,$1,1,9000000000000,NULL),
    ('retire-retry',1,'operations.changed','ordering',1,$1,9000000000000,NULL,NULL),
    ('retire-unknown',1,'unsupported','sessions',1,$1,1,NULL,NULL),
    ('retire-invalid',1,'operations.changed','not-a-visit',1,$1,1,NULL,NULL),
    ('retire-delivered',1,'sessions.changed','sessions',2,$1,1,NULL,2),
    ('retire-new',100,'sessions.changed','sessions',2,$1,1,NULL,NULL)`,[audience,current]);
  const snapshot = async () => (await query("SELECT * FROM realtime_outbox ORDER BY id")).rows;
  const initial = await snapshot();
  const reviewed = ["retire-session", "retire-visit"];
  const plan = await reconcileOutbox(client, options);
  assert.equal(plan.eligible, reviewed.length);
  assert.equal(plan.retired, 0);
  assert.deepEqual(await snapshot(), initial);
  const refuse = async (changes, reason) => {
    const rows = await snapshot();
    await assert.rejects(reconcileOutbox(client, { ...options, ...changes }), reason);
    assert.deepEqual(await snapshot(), rows);
    assert.deepEqual(await payments(), before);
  };
  await refuse({ audience: current, retire: plan.digest }, /reviewed legacy audience/);
  await refuse({ before: "invalid", retire: plan.digest }, /past UTC ISO cutoff/);
  await refuse({ before: new Date(Date.now() + 86400000).toISOString(), retire: plan.digest }, /past UTC ISO cutoff/);
  await refuse({ retire: "" }, /Invalid batch digest/);
  await refuse({ retire: "0".repeat(64) }, /Batch changed/);

  const drift = async eligible => {
    const changed = await reconcileOutbox(client, options);
    assert.equal(changed.eligible, eligible);
    assert.notEqual(changed.digest, plan.digest);
    await refuse({ retire: plan.digest }, /Batch changed/);
  };
  await query(`INSERT INTO realtime_outbox
    (id,created_at,event_type,aggregate_id,version,audience,next_attempt_at)
    VALUES ('retire-added',99,'operations.changed','catalog',1,$1,1)`, [audience]);
  await drift(3);
  await query("DELETE FROM realtime_outbox WHERE id='retire-added'");
  // Same population and count, different reviewed retry metadata.
  await query("UPDATE realtime_outbox SET next_attempt_at=2 WHERE id='retire-session'");
  await drift(2);
  await query("UPDATE realtime_outbox SET next_attempt_at=1, lease_until=9000000000000 WHERE id='retire-session'");
  await drift(1);
  await query("UPDATE realtime_outbox SET lease_until=NULL WHERE id='retire-session'");
  assert.deepEqual(await snapshot(), initial);

  const fresh = await reconcileOutbox(client, options);
  assert.equal(fresh.digest, plan.digest);
  await query(`UPDATE realtime_outbox SET attempts=attempts+1 WHERE id IN
    ('retire-independent','retire-live','retire-new','retire-lease','retire-delivered','retire-retry')`);
  const protectedRows = (await snapshot()).filter(row => !reviewed.includes(row.id));
  assert.equal((await reconcileOutbox(client, options)).digest, fresh.digest);
  const apply = () => reconcileOutbox(client, { ...options, retire: fresh.digest });
  assert.equal((await apply()).retired, 2);
  assert.deepEqual(await snapshot(), protectedRows);
  assert.equal((await apply()).retired, 0);
  assert.deepEqual(await snapshot(), protectedRows);
  assert.deepEqual(await payments(), before);
  console.log("PASS outbox dry run, drift refusal, scoped retirement, lease safety and idempotence");
}

async function futureMigration(database, query, scalar) {
  // Nested temporary project resolves the locked tooling without copying credentials.
  const cwd = mkdtempSync(join(process.cwd(), ".schema-rehearsal-"));
  try {
    for (const path of ["drizzle", "db/schema.ts", "db/driver-config.ts", "drizzle.config.ts", "scripts/load-env.mjs", "scripts/check-migration-target.mjs"])
      cpSync(path, join(cwd, path), { recursive: true });
    const inventory = () => readdirSync(join(cwd, "drizzle")).sort();
    const original = inventory();
    cli(database, ["generate"], cwd);
    assert.deepEqual(inventory(), original);
    appendFileSync(join(cwd, "db/schema.ts"),
      '\nexport const probe = pgTable("increment_probe", { id: integer("id").primaryKey() });\n');
    cli(database, ["generate", "--name", "increment_probe"], cwd);
    const next = inventory();
    assert.deepEqual(next.slice(0, -1), original);
    const sql = readFileSync(join(cwd, "drizzle", next.at(-1), "migration.sql"), "utf8");
    assert.match(sql, /^CREATE TABLE "increment_probe"/);
    assert.doesNotMatch(sql, /DROP|ALTER|UPDATE|DELETE/i);
    const snapshot = async () => (await query(`
      SELECT (SELECT jsonb_agg(p ORDER BY id) FROM payments p) payments,
             (SELECT jsonb_agg(i ORDER BY id) FROM payment_items i) allocations,
             (SELECT jsonb_agg(pg_get_triggerdef(oid) ORDER BY oid) FROM pg_trigger WHERE NOT tgisinternal) bindings,
             (SELECT jsonb_agg(pg_get_constraintdef(oid) ORDER BY oid) FROM pg_constraint
              WHERE connamespace='public'::regnamespace AND conrelid <> coalesce(to_regclass('increment_probe'),0)) checks
    `)).rows[0];
    const before = await snapshot();
    assert.equal(before.payments.length, 2);
    cli(database, ["migrate"], cwd);
    await query("INSERT INTO increment_probe VALUES (1)");
    cli(database, ["migrate"], cwd);
    assert.equal(await scalar("SELECT id AS value FROM increment_probe"), 1);
    assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"), next.length);
    assert.deepEqual(await snapshot(), before);
    console.log("PASS no generation drift, populated increment and repeat, payments, allocations, constraints and triggers retained");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

async function scenario(database, query, scalar, reject) {
  await query(`
 INSERT INTO table_visits(id,created_at,last_activity_at) VALUES ('v',1,1),('next',1,1);
 INSERT INTO visit_tables(id,created_at,visit_id,table_id,generation,assigned_at) VALUES ('a1',1,'v','a',1,1);
 INSERT INTO visit_join_requests(id,created_at,table_id,qr_version,generation,device_digest,match_number,expires_at)
 VALUES ('join',1,'a',1,1,repeat('a',64),'0032',300001)`);
  const turnover =
    "INSERT INTO visit_tables(id,created_at,visit_id,table_id,generation,assigned_at) VALUES ('a2',9,'next','a',2,9)";
  await reject(turnover, "23505");
  await reject(
    "INSERT INTO visit_participants(id,created_at,visit_id,assignment_id,guest_number) VALUES ('x',2,'next','a1',1)",
    "23503"
  );
  await query(`
 INSERT INTO visit_participants(id,created_at,visit_id,assignment_id,guest_number) VALUES ('g',2,'v','a1',1);
 UPDATE visit_join_requests SET state='approved',participant_id='g',decided_at=2;
 INSERT INTO participant_credentials(id,created_at,participant_id,digest,issued_at) VALUES ('c',2,'g',repeat('c',64),2);
 INSERT INTO dine_in_orders(id,visit_id,assignment_id,participant_id,origin,tracking_token_hash,idempotency_key_hash,request_hash,table_id,table_label_snapshot,subtotal_millimes,total_millimes,created_at,updated_at)
 VALUES ('ticket','v','a1','g','guest',repeat('b',64),repeat('c',64),repeat('d',64),'a','A',14600,14600,3,3)`);
  assert.equal(
    await scalar(
      "SELECT visit_id AS value FROM dine_in_orders WHERE tracking_token_hash=repeat('b',64)"
    ),
    "v"
  );
  await reject(
    "INSERT INTO participant_credentials(id,created_at,participant_id,digest,issued_at) VALUES ('dup',3,'g',repeat('d',64),3)",
    "23505"
  );
  await reject(`INSERT INTO dine_in_orders(id,visit_id,tracking_token_hash,idempotency_key_hash,request_hash,table_id,table_label_snapshot,subtotal_millimes,total_millimes,created_at,updated_at)
 VALUES ('partial','v',repeat('e',64),repeat('f',64),repeat('d',64),'a','A',0,0,3,3)`);
  const line = `INSERT INTO dine_in_order_items(id,order_id,visit_id,line_number,product_name_snapshot,quantity,unit_price_millimes,line_subtotal_millimes,option_snapshots)
 VALUES ('l','ticket','v',1,'Test dish',2,6800,13600,'[]')`;
  await reject(line.replace("'ticket','v'", "'ticket',NULL"));
  await reject(line.replace("'ticket','v'", "'ticket','next'"), "23503");
  await query("BEGIN");
  await query(line);
  await reject("COMMIT");
  assert.equal(await scalar("SELECT count(*)::int AS value FROM dine_in_order_items WHERE id='l'"), 0);
  await query(
    line +
      `; INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) VALUES ('one',3,'l',2,'confirmed',3)`
  );
  await query("BEGIN");
  await query("UPDATE order_item_fulfillments SET quantity=1");
  await reject("COMMIT");
  assert.equal(await scalar("SELECT quantity AS value FROM order_item_fulfillments WHERE id='one'"), 2);
  await query(`UPDATE order_item_fulfillments SET quantity=1,revision=2;
 INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) VALUES ('two',4,'l',1,'ready',4)`);
  const hold =
    "INSERT INTO cancellation_requests(id,created_at,fulfillment_id,requester_id,quantity,status) VALUES ('hold',4,'one','g',1,'pending')";
  await reject(hold.replace("'g',1", "'g',2"));
  assert.equal(await scalar("SELECT count(*)::int AS value FROM cancellation_requests"), 0);
  await query(hold);
  await reject(
    "UPDATE order_item_fulfillments SET state='preparing' WHERE id='one'"
  );
  await query(
    "UPDATE cancellation_requests SET status='rejected',decided_at=5 WHERE id='hold'"
  );
  await reject(
    "UPDATE dine_in_orders SET subtotal_millimes=1,total_millimes=1"
  );
  await query(`
    INSERT INTO dine_in_order_items(id,order_id,visit_id,line_number,product_name_snapshot,quantity,unit_price_millimes,line_subtotal_millimes,option_snapshots)
    VALUES ('free','ticket','v',2,'Water',1,0,0,'[]'),
           ('extra','ticket','v',3,'Sauce',1,0,0,'[]'),
           ('side','ticket','v',4,'Bread',1,1000,1000,'[]');
    INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at)
    VALUES ('water',4,'free',1,'confirmed',4), ('sauce',4,'extra',1,'confirmed',4),
           ('bread',4,'side',1,'confirmed',4)`);
  const append = (id, lineId, price = 0) => `
    INSERT INTO payment_items(id,created_at,visit_id,payment_id,line_id,quantity,unit_millimes,total_millimes,snapshot)
    VALUES ('${id}-${lineId}',5,'v','${id}','${lineId}',1,${price},${price},'{}')`;
  const payment = (id, revision, total, itemCount = 1) => `
 INSERT INTO payments(id,created_at,amount_millimes,device_id,command_id,visit_id,bill_revision,item_count,method)
 VALUES ('${id}',5,${total},'pos','cmd-${id}','v',${revision},${itemCount},'cash');
 INSERT INTO payment_items(id,created_at,visit_id,payment_id,line_id,quantity,unit_millimes,total_millimes,snapshot)
 VALUES ('item-${id}',5,'v','${id}','l',2,6800,13600,'{"name":"Test dish"}')`;
  await query("BEGIN");
  await query(payment("wrong", 1, 1));
  await reject("COMMIT");
  await reject(payment("incomplete", 1, 13600, 2));
  assert.equal(await scalar("SELECT count(*)::int AS value FROM payments"), 0);
  assert.equal(await scalar("SELECT count(*)::int AS value FROM payment_items"), 0);
  await query(payment("paid", 1, 13600));
  await reject(append("paid", "free"));
  await reject(append("paid", "side", 1000));
  await reject("UPDATE payments SET item_count=2");
  await reject("UPDATE payment_items SET snapshot='{}'");
  await reject("DELETE FROM payments");
  await reject(payment("duplicate", 1, 13600), "23505");
  await reject(payment("again", 2, 13600));
  await reject("UPDATE payments SET amount_millimes=1");
  await reject("DELETE FROM payment_items");
  await reject(
    "UPDATE order_item_fulfillments SET state='cancelled' WHERE id='one'"
  );

  // Both sessions stage distinct valid free lines before either attempts to commit.
  const other = new pg.Client(connection(database));
  await other.connect();
  try {
    await query("BEGIN");
    await other.query("BEGIN");
    await query(append("paid", "extra"));
    await other.query(append("paid", "free"));
    await Promise.all([
      reject("COMMIT"),
      assert.rejects(other.query("COMMIT"), { code: "23514" }),
    ]);
  } finally {
    await other.end();
  }
  assert.equal(await scalar("SELECT count(*)::int AS value FROM payment_items"), 1);

  const reverse = `INSERT INTO payment_reversals(id,created_at,amount_millimes,device_id,command_id,payment_id,reason)
 VALUES ('r',6,13600,'pos','undo','paid','Correction')`;
  await reject(reverse.replace("13600", "6800"), "23503");
  await query(reverse);
  await reject(reverse.replace("'r',", "'r2',").replace("'undo'", "'undo2'"), "23505");
  await reject("DELETE FROM payment_reversals");
  await reject(append("paid", "free"));
  await reject(append("paid", "side", 1000));
  await query([
    payment("corrected", 2, 14600, 3),
    append("corrected", "free"),
    append("corrected", "side", 1000),
  ].join(";"));
  assert.equal(await scalar("SELECT count(*)::int AS value FROM payment_items WHERE payment_id='corrected'"), 3);
  await reject(append("corrected", "extra"));

  await query(`UPDATE order_item_fulfillments SET state='served',revision=revision+1,changed_at=7;
 UPDATE table_visits SET state='closed',closed_at=8,ordering_gate='locked' WHERE id='v';
 UPDATE visit_tables SET released_at=8;
 UPDATE restaurant_tables SET occupancy_generation=2 WHERE id='a';
 UPDATE participant_credentials SET revoked_at=8`);
  await reject(
    "UPDATE table_visits SET state='open',closed_at=NULL WHERE id='v'"
  );
  assert.equal(await scalar("SELECT state AS value FROM table_visits WHERE id='v'"), "closed");
  await query(turnover);
  assert.equal(
    await scalar(
      "SELECT visit_id AS value FROM visit_tables WHERE released_at IS NULL"
    ),
    "next"
  );
}
