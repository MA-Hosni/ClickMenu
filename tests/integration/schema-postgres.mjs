import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomInt, randomBytes, createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { cpSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { once } from "node:events";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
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
    if (database === "upgrade") {
      const previous = join(root, "previous");
      const history = directories.slice(0, directories.indexOf("20261210210856_image_lifecycle") + 1);
      assert.equal(history.length, 3);
      for (const name of history) {
        cpSync(join(config.migrationsFolder, name), join(previous, name), { recursive: true });
      }
      await migrate(db, { ...config, migrationsFolder: previous });
      assert.equal(await scalar("SELECT count(*)::int AS value FROM __drizzle_migrations"), 3);
      // The image lifecycle migration seeds the singleton even on an empty database.
      await query("DELETE FROM restaurant_catalogs");
      assert.equal(await scalar("SELECT to_regclass('table_visits') AS value"), null);
    }
    if (database === "first_run") {
      // Exercise the same config and ledger as the operator command.
      execFileSync(process.execPath, [process.env.npm_execpath, "run", "db:migrate"], {
        env: {
          ...process.env,
          DATABASE_DRIVER: "postgres",
          DATABASE_URL_POOLED: "",
          DATABASE_URL: `postgresql://postgres:${password}@127.0.0.1:${port}/${database}`,
        },
        stdio: "inherit",
      });
    } else {
      await migrate(db, config);
    }
    await migrate(db, config);
    assert.equal(
      await scalar(
        "SELECT count(*)::int AS value FROM __drizzle_migrations"
      ),
      directories.length
    );
    assert.equal(
      await scalar(
        "SELECT count(*)::int AS value FROM pg_tables WHERE schemaname='public'"
      ),
      30
    );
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
    for (const database of ["first_run", "second_run", "upgrade"]) {
      await admin.query("CREATE DATABASE " + database + " TEMPLATE template0");
      await rehearse(database);
    }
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
  await reject(line);
  assert.equal(await scalar("SELECT count(*)::int AS value FROM dine_in_order_items WHERE id='l'"), 0);
  await query(
    line +
      `; INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) VALUES ('one',3,'l',2,'confirmed',3)`
  );
  await reject("UPDATE order_item_fulfillments SET quantity=1");
  await query(`UPDATE order_item_fulfillments SET quantity=1,revision=2;
 INSERT INTO order_item_fulfillments(id,created_at,line_id,quantity,state,changed_at) VALUES ('two',4,'l',1,'ready',4)`);
  const hold =
    "INSERT INTO cancellation_requests(id,created_at,fulfillment_id,requester_id,quantity,status) VALUES ('hold',4,'one','g',1,'pending')";
  await reject(hold.replace("'g',1", "'g',2"));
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
  await reject(payment("wrong", 1, 1));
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
  await query(turnover);
  assert.equal(
    await scalar(
      "SELECT visit_id AS value FROM visit_tables WHERE released_at IS NULL"
    ),
    "next"
  );
}
