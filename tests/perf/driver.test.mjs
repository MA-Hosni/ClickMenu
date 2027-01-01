import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { EventEmitter } from "node:events"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { setImmediate as tick, setTimeout as wait } from "node:timers/promises"
import { expect } from "@playwright/test"
import pg from "pg"
import { disposablePostgres } from "../e2e/lifecycle.mjs"

// Run directly with --postgres for the same barriers against PostgreSQL 17.
// Ordinary node:test uses the installed pool with a controlled client transport.
const real = process.argv.includes("--postgres")
const db = disposablePostgres("clickmenu-probe-" + randomUUID())
const dir = mkdtempSync(join(tmpdir(), "probe-"))
const delayFile = join(dir, "delay")
let pool
before(async () => {
  let url = "postgres://127.0.0.1:1/postgres"
  if (real) {
    const file = join(dir, "postgres.env")
    const password = randomUUID()
    writeFileSync(file, "POSTGRES_PASSWORD=" + password, { mode: 0o600 })
    const binding = await db.provision(file)
    assert.match(binding, /^127\.0\.0\.1:\d+$/)
    url = "postgres://postgres:" + password + "@" + binding + "/postgres"
  } else {
    // There is no connected socket to ref on controlled client reuse.
    pg.Client.prototype.ref = () => {}
    pg.Client.prototype.connect = function (callback) {
      queueMicrotask(callback)
    }
    pg.Client.prototype.end = function (callback) {
      queueMicrotask(callback)
    }
    pg.Client.prototype.query = function (sql, ...args) {
      const error = sql.includes("1/0") ? new Error("division by zero") : null
      const result = { rowCount: args[0]?.[0] ?? 1 }
      const cb = args.at(-1)
      if (typeof cb === "function")
        return queueMicrotask(() => cb(error, result))
      return error ? Promise.reject(error) : Promise.resolve(result)
    }
  }
  pool = new pg.Pool({ max: 1, connectionString: url })
  if (real)
    await expect
      .poll(
        async () => {
          const result = await pool
            .query("show server_version")
            .catch(() => null)
          return result?.rows[0].server_version
        },
        { timeout: 60000 }
      )
      .toMatch(/^17\./)
  Object.assign(process.env, {
    CM_PERF_DIR: dir,
    DATABASE_DRIVER: "postgres",
    DATABASE_URL: url,
    DATABASE_URL_POOLED: "",
  })
  await import("./driver.mjs")
})
after(async () => {
  try {
    await pool?.end()
  } finally {
    rmSync(dir, { recursive: true, force: true })
    await db.remove()
  }
})

// Emit real Server events without a network race. Closing serializes a snapshot.
function request(url, delay, run) {
  writeFileSync(delayFile, String(delay))
  const res = new EventEmitter()
  let value
  const server = new Server(() => {
    value = run()
  })
  server.emit("request", { url: url + "?private=hidden" }, res)
  return {
    value,
    close(finished = true) {
      res.writableFinished = finished
      res.statusCode = 200
      res.emit("close")
      const line = readFileSync(join(dir, "server.ndjson"), "utf8")
        .trim()
        .split("\n")
        .at(-1)
      assert.ok(!line.includes("hidden"))
      const trace = JSON.parse(line)
      assert.equal(trace.path, url)
      assert.equal(trace.status, finished ? 200 : "aborted")
      return trace
    },
  }
}

for (const [release, a, b] of [
  ["holder", 0, 15],
  ["none", 5, 15],
  ["other", 15, 0],
  ["holder", 5, 15],
]) {
  test(`queued checkout released by ${release} (${a}/${b})`, async (t) => {
    const gate = Promise.withResolvers()
    const held = Promise.withResolvers()
    const first = request("/api/me", a, async () => {
      const client = await pool.connect()
      held.resolve(client)
      await gate.promise
      if (release === "holder") client.release()
    })
    const client = await held.promise
    const delays = []
    const timer = globalThis.setTimeout
    t.mock.method(globalThis, "setTimeout", (fn, ms, ...args) => {
      if (ms === 5 || ms === 15) delays.push(ms)
      return timer(fn, ms, ...args)
    })
    const second = request(
      "/api/admin/club",
      b,
      () =>
        new Promise((resolve, reject) => {
          pool.connect((err, c, done) => {
            if (err) return reject(err)
            c.query("select 1", (error, result) => {
              done()
              if (error) reject(error)
              else resolve(result.rowCount)
            })
          })
        })
    )
    assert.equal(pool.waitingCount, 1)
    gate.resolve()
    let third
    if (release === "none") client.release()
    if (release === "other")
      third = request("/api/admin/history", a, () => client.release())
    await first.value
    assert.equal(await second.value, 1)
    const A = first.close(),
      B = second.close(),
      C = third?.close()
    assert.deepEqual(
      [A.queries.length, B.queries.length, C?.queries.length ?? 0, delays],
      [0, 1, 0, b ? [b] : []]
    )
    assert.equal(B.pool.length, 1)
    assert.equal(B.pool[0].saturated, true)
    assert.equal(A.pool[0].saturated, false)
    assert.equal(B.queries[0].rows, 1)
    assert.ok(B.queries[0].ms - B.queries[0].native >= b - 2)
    assert.equal(pool.idleCount, 1)
  })
}

test("interleaved pool query and transaction retain separate identities", async () => {
  const c = await pool.connect()
  const calls = [
    () => pool.query("select 1"),
    () =>
      new Promise((resolve, reject) =>
        pool.query("select 2", (err, r) => (err ? reject(err) : resolve(r)))
      ),
    async () => {
      const tx = await pool.connect()
      try {
        await tx.query("BEGIN")
        await tick()
        await tx.query("select 3")
        await wait(0)
        await tx.query("COMMIT")
      } finally {
        tx.release()
      }
    },
  ]
  const requests = ["/api/me", "/api/admin/history", "/api/club/session"].map(
    (path, i) => request(path, 0, calls[i])
  )
  assert.equal(pool.waitingCount, 3)
  c.release()
  await Promise.all(requests.map((r) => r.value))
  assert.deepEqual(
    requests.map((r) => r.close().queries.map((q) => q.op)),
    [["select"], ["select"], ["begin", "select", "commit"]]
  )
  assert.equal(pool.waitingCount, 0)
})

test("rejected query and callback error finish before release", async () => {
  const r = request("/api/me", 0, async () => {
    const c = await pool.connect()
    try {
      await assert.rejects(c.query("select 1/0"), /division by zero/)
      await new Promise((resolve) =>
        c.query("select 1/0", (err) => {
          assert.ok(err)
          resolve()
        })
      )
    } finally {
      c.release()
    }
  })
  await r.value
  assert.deepEqual(
    r.close().queries.map((q) => [q.failed, Number.isFinite(q.native)]),
    [
      [true, true],
      [true, true],
    ]
  )
})

test("cancelled response marks a pending checkout without borrowing later work", async () => {
  const c = await pool.connect()
  const r = request("/api/me", 0, () => pool.query("select 1"))
  const snapshot = r.close(false)
  c.release()
  await r.value
  assert.equal(snapshot.pool[0].pending, true)
  assert.equal(snapshot.queries.length, 0)
})

test("failed pool acquisition is recorded once", async () => {
  const ended = new pg.Pool({ max: 1 })
  await ended.end()
  const r = request("/api/me", 0, () => ended.connect())
  await assert.rejects(r.value, /end/)
  assert.deepEqual(
    r.close().pool.map((s) => s.failed),
    [true]
  )
})

test("24 queued callbacks reconcile by row count across client reuse", async () => {
  const holder = await pool.connect()
  const paths = ["/api/me", "/api/admin/history", "/api/admin/club"]
  const pending = Array.from({ length: 24 }, (_, i) =>
    request(paths[i % paths.length], 0, () =>
      pool.query("select generate_series(1,$1::int)", [i + 1])
    )
  )
  const waiting = pool.waitingCount
  holder.release()
  await Promise.all(pending.map((r) => r.value))
  assert.equal(waiting, pending.length)
  const traces = pending.map((r) => r.close())
  assert.deepEqual(
    traces.map((r) => r.queries.map((q) => q.rows)),
    pending.map((_, i) => [i + 1])
  )
  assert.ok(traces.every((r) => r.pool.length === 1 && r.pool[0].saturated))
  assert.equal(pool.waitingCount, 0)
  assert.equal(pool.idleCount, 1)
})

test("untraced waiter never inherits a holder's delay or trace", async () => {
  const gate = Promise.withResolvers()
  const held = Promise.withResolvers()
  const r = request("/api/me", 15, async () => {
    const client = await pool.connect()
    held.resolve()
    await gate.promise
    client.release()
  })
  await held.promise
  const waiter = pool.query("select 1")
  gate.resolve()
  await Promise.all([r.value, waiter])
  assert.deepEqual(r.close().queries, [])
})
