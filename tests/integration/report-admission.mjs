import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import assert from "node:assert/strict"
import { sale } from "./loyalty.mjs"
const load = createRequire(import.meta.url)

export async function pressure(pool, config) {
  assert.equal(config.host, "127.0.0.1")
  assert.equal(config.database, "reporting_test")
  const env = { ...process.env }
  Object.assign(process.env, {
    DATABASE_DRIVER: "postgres",
    DATABASE_URL_POOLED: "",
    DATABASE_URL: `postgresql://postgres:${config.password}@127.0.0.1:${config.port}/reporting_test`,
  })
  const { withDatabaseTransaction: tx, closePostgresTransactionPool } =
    load("../../db/transaction.ts")
  const { sessionCookie, sha256 } = load("../../features/admin/auth/session.ts")
  const { readReport } = load("../../features/admin/operations/report-admission.ts")
  const { sql } = load("drizzle-orm")
  const block = await pool.connect()
  const q = (s, a) => pool.query(s, a)
  try {
    // Only the test function suspends lock_timeout. The caller retains both
    // production deadlines, including the lock limit on report_barrier.
    await q(`alter table campaigns rename to published_campaigns;
 create table report_barrier (id int);
 create function await_report_key() returns boolean language plpgsql volatile
 set lock_timeout = '0' as $$
 begin
 perform pg_advisory_xact_lock(808,15);
 return false;
 end $$;
 create view campaigns as select c.* from published_campaigns c left join report_barrier on true
 union all select (null::published_campaigns).* where await_report_key()`)
    await q("insert into admin_credentials(id,password_hash) values(1,'fixture')")
    async function login(id) {
      const token = randomBytes(32).toString("hex")
      await q(
        "insert into sessions(token_hash,device_id,credential_version,created_at,expires_at) values($1,$2,1,$3,$4)",
        [await sha256(token), id, Date.now(), Date.now() + 120000]
      )
      return sessionCookie(token, true)
    }
    const a = await login("a"),
      b = await login("b")
    const { isolation } = await import("./report-isolation.mjs")
    await isolation({
      readReport,
      q,
      block,
      login,
      a,
      b,
      sessionCookie,
      sha256,
      tx,
    })
    const read = (cookie = b, signal = new AbortController().signal) =>
      readReport(cookie, "127.0.0.1", new URLSearchParams("period=all"), signal)
    const freeze = () => block.query("begin;select pg_advisory_xact_lock(808,15)")
    const release = () => block.query("rollback")
    const observe = async () => {
      const stop = performance.now() + 3000
      do {
        if (
          (
            await q(
              "select from pg_locks where locktype='advisory' and classid=808 and objid=15 and not granted"
            )
          ).rowCount
        )
          return
      } while (performance.now() < stop)
      assert.fail("expected a blocked report")
    }
    await assert.rejects(read(null), { status: 401 })
    const invalid = sessionCookie(randomBytes(32).toString("hex"), true)
    await assert.rejects(read(invalid), { status: 401 })
    await q(
      "update rate_limits set window_start=window_start+120000,count=90 where key like 'report-%'"
    )
    await assert.rejects(read(invalid), { status: 429 })
    await read(b)
    await q(
      "update rate_limits set window_start=window_start+120000,count=90 where key like 'report-ip:%'"
    )
    await assert.rejects(read(a), { status: 429 })
    await q("delete from rate_limits where key like 'report-ip:%'")
    await freeze()
    const first = assert.rejects(read(a), { status: 401 })
    first.catch(() => {})
    await observe()
    // Simulate settlement scheduling that outlasts the production lock deadline.
    await q("select pg_sleep(0.85)")
    const burst = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => read(i % 2 ? a : b)))
    assert.ok(burst.every((v) => v.status === "rejected" && v.reason.status === 429))
    const start = performance.now()
    let acquired
    await tx(async (t) => {
      acquired = performance.now()
      await t.execute(sql.raw(sale("pressure", 23200, "2026-01-01T10:00Z")))
    })
    const paid = performance.now()
    await q(
      "begin;select from admin_credentials for update nowait;delete from sessions where device_id='a';commit"
    )
    console.log(
      "M08 acquisition, settlement, revocation ms",
      acquired - start,
      paid - acquired,
      performance.now() - paid
    )
    await release()
    await first
    assert.equal((await q("select from payments where id='pressure'")).rowCount, 1)
    const keys = [
      "report-device:" + (await sha256("b")),
      "report-ip:" + (await sha256("127.0.0.1")),
    ]
    await q("update rate_limits set window_start=window_start+120000,count=0 where key=any($1)", [
      keys,
    ])
    const charged = async (expected) => {
      const { rows } = await q("select count from rate_limits where key=any($1)", [keys])
      assert.deepEqual(
        rows.map((row) => row.count),
        [expected, expected]
      )
    }
    await freeze()
    const ctrl = new AbortController()
    const aborted = assert.rejects(read(b, ctrl.signal))
    await observe()
    ctrl.abort()
    await assert.rejects(read(), { status: 429 })
    await charged(1)
    await release()
    await aborted
    await charged(1)
    await block.query("begin;lock table report_barrier in access exclusive mode")
    await assert.rejects(read(), (e) => e.cause?.code === "55P03" || e.code === "55P03")
    await charged(2)
    await release()
    await read()
    await freeze()
    const before = performance.now()
    await assert.rejects(read(), (e) => e.cause?.code === "57014")
    await charged(4)
    console.log("M08 statement deadline ms", performance.now() - before)
    await release()
    await read()
    await block.query("begin;select pg_advisory_xact_lock(808,14)")
    await assert.rejects(read(), { status: 429 })
    await charged(6)
    await release()
    await q("alter view campaigns rename to interrupted_campaigns")
    await assert.rejects(read(), (e) => e.cause?.code === "42P01")
    await charged(7)
    await q("alter view interrupted_campaigns rename to campaigns")
    await read()
    // Occupy every local checkout, then release only after the admission deadline.
    const arrived = Promise.withResolvers(),
      resume = Promise.withResolvers()
    let n = 0
    const holders = Array.from({ length: 5 }, () =>
      tx(async () => {
        if (++n === 5) arrived.resolve()
        await resume.promise
      })
    )
    try {
      await arrived.promise
      const began = performance.now()
      const checkouts = [read(), read()].map((request) => assert.rejects(request, { status: 503 }))
      await assert.rejects(read(), { status: 429 })
      await Promise.all(checkouts)
      console.log("M08 checkout deadline ms", performance.now() - began)
      assert.equal(globalThis.__clickMenuReportBusy, false)
      assert.equal(globalThis.__clickMenuReportChecks, 2)
      await assert.rejects(read(), { status: 429 })
    } finally {
      resume.resolve()
      await Promise.all(holders)
    }
    const stop = performance.now() + 3000
    while (globalThis.__clickMenuReportChecks && performance.now() < stop)
      await new Promise((resolve) => setImmediate(resolve))
    assert.equal(globalThis.__clickMenuReportChecks, 0)
    await charged(8)
    await read()
    await q(
      "update rate_limits set window_start=window_start+120000,count=999 where key like 'report-device:%'"
    )
    await assert.rejects(read(), (e) => e.status === 429 && e.retryAfterSeconds > 0)
    const c = await login("c")
    await read(c)
    await freeze()
    const changed = assert.rejects(read(c), { status: 401 })
    await observe()
    await q("update admin_credentials set credential_version=2")
    await release()
    await changed
    console.log(
      "PASS reporting admission, eight rejected, other device, settlement, revoke, credential, abort, timeout and recovery"
    )
  } finally {
    await block.query("rollback")
    block.release()
    await closePostgresTransactionPool()
    for (const key of ["DATABASE_DRIVER", "DATABASE_URL", "DATABASE_URL_POOLED"])
      if (env[key] === undefined) delete process.env[key]
      else process.env[key] = env[key]
  }
}
