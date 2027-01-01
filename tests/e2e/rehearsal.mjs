import { plans, lab } from "./diagnostics.mjs"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { command } from "./lifecycle.mjs"
import { auditMembers } from "./operations.mjs"
import { readMigrationFiles } from "drizzle-orm/migrator"

const elapsed = (start) => Math.round(performance.now() - start)

export async function rehearse({
  pool,
  container,
  restart,
  waitIdle,
  staff,
  guests,
  tables,
  scan,
  baseURL,
}) {
  assert.match(container, /^clickmenu-visit-[a-f0-9-]{36}$/)
  assert.equal(new URL(baseURL).hostname, "127.0.0.1")
  const exec = (...args) =>
    command("docker", ["exec", container, ...args], 60000)
  assert.equal(
    await command(
      "docker",
      [
        "inspect",
        "--format",
        '{{index .Config.Labels "clickmenu.visit"}}',
        container,
      ],
      10000
    ),
    container
  )
  const sql = (db, statement) =>
    exec(
      "psql",
      "-XAt",
      "-U",
      "postgres",
      "-d",
      db,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      statement
    )
  assert.equal(
    await sql(
      "postgres",
      "select current_setting('server_version_num')::int/10000"
    ),
    "17"
  )
  const p = guests[50]
  const { claim } = await scan(p, 20)
  assert.ok(claim)
  const headers = {
    origin: baseURL,
    "idempotency-key": randomBytes(32).toString("base64url"),
  }
  const submit = (quantity) =>
    p.request.post("/api/dine-in/orders", {
      headers:
        quantity === 2
          ? { ...headers, "x-rehearsal-probe": "changed" }
          : headers,
      data: {
        claim,
        tableToken: tables[20],
        items: [{ productId: "second-test-dish", optionIds: [], quantity }],
      },
    })
  const first = await submit(1)
  assert.equal(first.status(), 201)
  const receipt = await first.json()
  const cancellations = await lab({ guests, staff, baseURL, tables, receipt })
  // Keep cookies and API clients but stop background polls before fault injection.
  await waitIdle()
  await Promise.all(
    [...guests, ...staff]
      .filter(Boolean)
      .map((page) => page.goto("about:blank"))
  )
  await waitIdle()
  await pool.query(`insert into campaigns(id,created_at,revision,name,content,state,zone,due,cutoff)
    values('restore',1,1,'Test','{}','published','Africa/Tunis',1,1);
    insert into mail_jobs(id,member_id,created_at,updated_at,purpose,language,status,attempts,campaign)
    values('restore','diner20',1,2,'campaign','en','sent',1,'restore')`)
  await plans(pool)
  const client = await pool.connect()
  try {
    await client.query("begin")
    const { rows } = await client.query("select pg_backend_pid() pid")
    await client.query(
      "insert into campaigns(id,created_at,revision,name,content,state,zone) values ('abort',1,1,'Rollback','{}','draft','Africa/Tunis')"
    )
    await pool.query("select pg_terminate_backend($1,3000)", [rows[0].pid])
    await assert.rejects(client.query("select 1"))
  } finally {
    client.release(true)
  }
  assert.equal(
    (await pool.query("select id from campaigns where id='abort'")).rowCount,
    0
  )
  const t = performance.now()
  await restart()
  const replay = await submit(1)
  assert.equal(replay.status(), 200)
  const repeated = await replay.json()
  assert.ok(
    receipt.orderId === repeated.orderId &&
      receipt.trackingToken === repeated.trackingToken
  )
  assert.equal((await submit(2)).status(), 409)
  assert.equal((await scan(p, 20)).state, "owner")
  console.log("RESTART to replay and changed payload refusal ms", elapsed(t))
  const read = () =>
    p.request.post("/api/dine-in/context", {
      headers: { origin: baseURL, "x-rehearsal-probe": "outage" },
      data: { tableToken: tables[20] },
    })
  // Disable new connections only inside this runner's throwaway PG17 container.
  try {
    await sql("template1", "alter database postgres allow_connections false")
    await sql(
      "template1",
      "select pg_terminate_backend(pid) from pg_stat_activity where datname='postgres'"
    )
    const unavailable = await read()
    assert.equal(unavailable.status(), 503)
    assert.doesNotMatch(
      await unavailable.text(),
      /postgres|password|select |token|claim/i
    )
    console.log("DB outage", unavailable.status())
  } finally {
    await sql("template1", "alter database postgres allow_connections true")
  }
  assert.equal((await scan(p, 20)).state, "owner")
  await auditMembers(pool)
  await Promise.all(
    [...guests, ...staff].filter(Boolean).map((page) => page.context().close())
  )
  const relations = [
    "__drizzle_migrations",
    "restaurant_catalogs",
    "restaurant_settings",
    "restaurant_tables",
    "table_visits",
    "visit_tables",
    "dine_in_orders",
    "dine_in_order_items",
    "payments",
    "payment_items",
    "visit_settlements",
    "settlement_lines",
    "members",
    "visit_members",
    "loyalty_entries",
    "issued_rewards",
    "reward_events",
    "campaigns",
    "mail_jobs",
    "command_receipts",
  ]
  const inventory = (db) =>
    sql(
      db,
      relations
        .map(
          (name) =>
            "select '" +
            name +
            "',count(*),md5(string_agg(to_jsonb(t)::text,',' order by to_jsonb(t)::text)) from " +
            name +
            " t"
        )
        .join(" union all ") + " order by 1"
    )
  const before = await inventory("postgres")
  const dump = performance.now()
  await exec(
    "pg_dump",
    "-U",
    "postgres",
    "-Fc",
    "-f",
    "/tmp/local.dump",
    "postgres"
  )
  const restore = performance.now()
  await exec("createdb", "-U", "postgres", "restored")
  await exec(
    "pg_restore",
    "-U",
    "postgres",
    "-e",
    "-d",
    "restored",
    "/tmp/local.dump"
  )
  const done = performance.now()
  assert.ok(before === (await inventory("restored")))
  assert.deepEqual(
    (await sql("restored", "select name,hash from __drizzle_migrations order by id"))
      .trim().split(/\r?\n/),
    readMigrationFiles({ migrationsFolder: "./drizzle" })
      .map(({ name, hash }) => name + "|" + hash)
  )
  assert.equal(
    await sql("restored", "select sum(amount_millimes) from payments"),
    "23200"
  )
  assert.equal(
    await sql(
      "restored",
      "select count(*) from table_visits where state='open'"
    ),
    "1"
  )
  console.log(
    "RESTORE",
    JSON.stringify({
      dumpMs: Math.round(restore - dump),
      restoreMs: Math.round(done - restore),
      checkMs: elapsed(done),
      rows: Object.fromEntries(
        before.split(/\r?\n/).map((line) => line.split("|").slice(0, 2))
      ),
    })
  )
  return cancellations
}
