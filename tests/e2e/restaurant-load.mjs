import { createServer } from "node:https"
import { request } from "node:http"
import { randomBytes, randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { constants } from "node:fs"
import { access, readFile } from "node:fs/promises"
import { delimiter, isAbsolute, join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import assert from "node:assert/strict"
import { command } from "./lifecycle.mjs"

const { hashTableToken } = createRequire(import.meta.url)(
  "../../features/tables/table-operations.ts"
)
const secret = () => randomBytes(32).toString("base64url")
const range = (n) => Array.from({ length: n }, (_, i) => i)

async function openssl() {
  const windows = process.platform === "win32"
  const candidates = (process.env.PATH ?? "")
    .split(delimiter)
    .map((entry) => entry.replace(/^"|"$/g, ""))
    .filter(isAbsolute)
    .map((dir) => join(dir, windows ? "openssl.exe" : "openssl"))
  if (windows) candidates.push("C:/Program Files/Git/usr/bin/openssl.exe")
  for (const file of candidates) {
    try {
      await access(file, constants.X_OK)
      return file
    } catch {
      // Continue through absolute PATH entries only.
    }
  }
  console.error(
    "OpenSSL unavailable. Put its executable directory on PATH" +
      (windows ? " or install Git for Windows at C:/Program Files/Git." : ".")
  )
  throw Error("Missing OpenSSL")
}

// Terminate TLS locally for production secure cookies and overwrite the identity
// at a single trusted boundary. Never record request bodies, query strings or IDs.
export async function localIngress(work, port) {
  const key = join(work, "key.pem"),
    cert = join(work, "cert.pem")
  await command(
    await openssl(),
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
    ],
    15000
  )
  const samples = new Map(),
    peaks = new Map(),
    counts = new Map()

  let active = 0,
    peak = 0
  const server = createServer(
    { key: await readFile(key), cert: await readFile(cert) },
    (req, res) => {
      const path = req.url.split("?")[0]
      const started = performance.now()
      if (path.startsWith("/api/")) {
        const endpoint =
          req.method + " " + path.replace(/orders\/[^/]+\/tracking/, "tracking")
        counts.set(endpoint, (counts.get(endpoint) ?? 0) + 1)
        peaks.set(
          endpoint,
          Math.max(peaks.get(endpoint) ?? 0, counts.get(endpoint))
        )
        peak = Math.max(peak, ++active)
        res.once("close", () => {
          active--
          counts.set(endpoint, counts.get(endpoint) - 1)
          const op =
            endpoint + " " + (res.writableFinished ? res.statusCode : "aborted")
          if (!samples.has(op)) samples.set(op, [])
          samples.get(op).push(Math.ceil(performance.now() - started))
        })
      }
      const upstream = request(
        {
          host: "127.0.0.1",
          port,
          path: req.url,
          method: req.method,
          headers: {
            ...req.headers,
            "x-forwarded-proto": "https",
            "x-real-ip": "192.0.2.42",
          },
        },
        (reply) => {
          res.writeHead(reply.statusCode, reply.headers)
          reply.pipe(res)
        }
      )
      upstream.on("error", () => res.destroy())
      req.pipe(upstream)
    }
  )
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve)
  )
  return {
    origin: "https://127.0.0.1:" + server.address().port,
    close() {
      server.close()
      server.closeAllConnections()
    },
    verify() {
      for (const [op, times] of samples) {
        if (op === "POST /api/admin/settlement 409") continue
        assert.ok(/ 20[01]$/.test(op), "Unexpected response " + op)
        const warm = times.slice(1).sort((a, b) => a - b)
        const read =
          op.startsWith("GET ") || op.startsWith("POST /api/dine-in/context ")
        if (warm.length)
          assert.ok(
            warm[Math.ceil(0.95 * warm.length) - 1] < (read ? 500 : 1000),
            "Warm p95 " + op
          )
      }
    },
    report() {
      console.log("Peak API requests", peak, Object.fromEntries(peaks))
      for (const [op, times] of samples) {
        const sorted = times.slice(1).sort((a, b) => a - b)
        console.log(
          op,
          "n/first/subsequent p50,p95,max",
          times.length,
          times[0],
          ...[0.5, 0.95, 1].map(
            (p) => sorted[Math.ceil(sorted.length * p) - 1] ?? "-"
          )
        )
      }
    },
  }
}

export async function restaurantLoad({
  browser,
  baseURL,
  pool,
  table,
  password,
  signal,
  ingress,
}) {
  const tables = [table, ...range(29).map(secret)]
  for (const [i, token] of tables.entries()) {
    if (i === 0) continue
    await pool.query(
      "INSERT INTO restaurant_tables (id,label,qr_token_hash,qr_status,created_at,updated_at) VALUES ($1,$2,$3,'active',$4,$4)",
      [randomUUID(), String(i + 5), hashTableToken(token), Date.now()]
    )
  }
  const ids = (
    await pool.query("select id from restaurant_tables order by label::int")
  ).rows
  async function open() {
    const context = await browser.newContext({
      baseURL,
      ignoreHTTPSErrors: true,
      serviceWorkers: "block",
      viewport: { width: 390, height: 844 },
    })
    await context.route("**/*", (r) =>
      new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort()
    )
    return context.newPage()
  }
  async function send(page, path, data, expected = [200]) {
    const r = await page.request.fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { origin: baseURL, "idempotency-key": secret() },
      data,
      maxRedirects: 0,
    })
    if (!expected.includes(r.status())) {
      console.error("Unexpected", path.split("?")[0], r.status())
      throw Error("API")
    }
    if (expected.length > 1) return r.status()
    return r.json()
  }
  const scan = (p, i) => send(p, "dine-in/context", { tableToken: tables[i] })
  const go = (p, path) => p.goto(path, { waitUntil: "domcontentloaded" })
  const staff = [],
    guests = []
  const gaps = { context: [], tracking: [] }
  let violations = 0
  let peakConnections = 0,
    locks = 0
  const sample = async () => {
    const {
      rows: [r],
    } = await pool.query(
      "select count(*)::int as connections,count(*) filter(where wait_event_type='Lock')::int as locks from pg_stat_activity where datname=current_database()"
    )
    peakConnections = Math.max(peakConnections, r.connections)
    locks = Math.max(locks, r.locks)
  }
  let sampling = false
  const monitor = setInterval(async () => {
    if (sampling) return
    sampling = true
    try {
      await sample()
    } catch {
      console.error("sample failed")
    } finally {
      sampling = false
    }
  }, 250)
  try {
    for (const i of range(5)) {
      const p = await open()
      await send(p, "auth/login", { password, deviceLabel: "Station " + i })
      await go(p, "/admin/orders")
      await p.waitForURL("**/admin/orders")
      staff.push(p)
    }
    console.log("staff ready")
    for (const batch of range(8)) {
      await Promise.all(
        range(10).map(async (j) => {
          const i = batch * 10 + j
          const p = (guests[i] = await open())
          const last = {}
          p.on("response", async (response) => {
            const type = new URL(response.url()).pathname.split("/").at(-1)
            if (!["context", "tracking"].includes(type) || !response.ok())
              return
            const now = Date.now()
            if (last[type]) gaps[type].push(now - last[type])
            last[type] = now
            if (type === "context" && i >= 40) {
              try {
                const body = await response.json()
                if (
                  body.state === "other" &&
                  (body.claim ||
                    /private-fixture|trackingToken|customerName/.test(
                      JSON.stringify(body)
                    ))
                )
                  violations++
              } catch {
                violations++
              }
            }
          })
          await go(p, i >= 70 ? "/menu" : "/t/" + tables[i % 30])
          await p.locator("#menu").waitFor({ timeout: 60000 })
        })
      )
      console.log("customers", guests.length)
    }
    const start = Date.now()
    async function at(seconds) {
      await wait(Math.max(0, start + seconds * 1000 - Date.now()), undefined, {
        signal,
      })
      console.log("elapsed s", Math.round((Date.now() - start) / 1000))
    }
    async function place(indices, pages) {
      const payloads = await Promise.all(
        indices.map(async (i) => {
          const { claim } = await scan(pages[i], i)
          assert.ok(claim)
          return {
            tableToken: tables[i],
            claim,
            notes: "private-fixture",
            items: [
              { productId: "second-test-dish", quantity: 1, optionIds: [] },
            ],
          }
        })
      )
      return Promise.all(
        indices.map((i, j) =>
          send(pages[i], "dine-in/orders", payloads[j], [201])
        )
      )
    }
    const first = await place(range(20), guests)
    console.log("20 submitted")
    for (const i of range(10)) {
      const view = await scan(guests[30 + i], i)
      assert.ok(
        view.state === "other" &&
          !view.claim &&
          !/private-fixture|trackingToken|customerName/.test(
            JSON.stringify(view)
          )
      )
    }
    const track = async (i) =>
      go(
        guests[30 + i],
        "/track/" + first[i].orderId + "#" + first[i].trackingToken
      )
    await Promise.all(range(10).map(track))
    await guests[30].locator('[aria-current="step"]').waitFor()
    async function transition(tickets, status, revision) {
      for (const i of range(tickets.length))
        await send(staff[i % 5], "admin/operations", {
          ticket: tickets[i].orderId,
          status,
          expectedRevision: String(revision),
        })
    }
    await at(45)
    const changed = Date.now()
    await transition(first, "confirmed", 1)
    await guests[30]
      .locator('li:nth-child(2)[aria-current="step"]')
      .waitFor({ timeout: 30000 })
    console.log("confirmed observed ms", Date.now() - changed)
    await at(120)
    await transition(first, "preparing", 2)
    await Promise.all(
      guests
        .slice(30, 40)
        .map((p) => p.locator("section button").last().click())
    )
    await at(180)
    const second = await place(range(5), guests)
    await transition(second, "confirmed", 1)
    await transition(second, "preparing", 2)
    await at(240)
    async function activity() {
      await Promise.all(guests.map((p) => p.keyboard.press("Shift")))
    }
    await activity()
    // Interrupt between observations. Check each browser's visible offline
    // state and the first successful private read after reconnect.
    await Promise.all(
      guests.slice(30, 35).map(async (p) => {
        const observed = () =>
          p.waitForResponse(
            (r) => new URL(r.url()).pathname.endsWith("/tracking") && r.ok()
          )
        await (await observed()).finished()
        await p.context().setOffline(true)
        await p
          .locator("[data-tracking-warning]")
          .filter({ hasText: "offline" })
          .waitFor()
        const resumed = observed()
        await p.context().setOffline(false)
        await (await resumed).finished()
        await p.locator("[data-tracking-warning]").waitFor({ state: "hidden" })
      })
    )
    console.log("5 tracking pages reconnected")
    await at(360)
    await transition([...first, ...second], "completed", 3)
    await at(420)
    for (const i of range(10)) {
      const { state, claim } = await scan(guests[i], i)
      assert.equal(state, "owner")
      await send(guests[i], "dine-in/session", {
        tableToken: tables[i],
        claim,
        action: "request",
      })
    }
    await activity()
    await go(guests[0], "/t/" + tables[0])
    await guests[0].getByRole("button", { name: "Bill", exact: true }).click()
    await guests[0]
      .getByRole("dialog")
      .last()
      .filter({ hasText: "Bill requested" })
      .waitFor()
    await at(540)
    for (const i of range(10)) {
      const tableId = ids[i].id
      const {
        visitId,
        generation,
        expectedRevision,
        billRevision,
        outstanding,
      } = await send(staff[0], "admin/settlement?tableId=" + tableId)
      assert.equal(Number(outstanding), i < 5 ? 8400 : 4200)
      const command = {
        tableId,
        visitId,
        generation,
        expectedRevision,
        billRevision,
        amount: outstanding,
        confirmed: true,
        outcome: "paid",
        method: "cash",
      }
      assert.deepEqual(
        (
          await Promise.all(
            staff
              .slice(0, 2)
              .map((p) => send(p, "admin/settlement", command, [200, 409]))
          )
        ).sort(),
        [200, 409]
      )
      const fresh = await scan(guests[30 + i], i)
      assert.ok(fresh.state === "available" && !fresh.session)
      await place([i], { [i]: guests[30 + i] })
    }
    console.log("10 races and turnover")
    await at(660)
    await activity()
    await at(900)
    console.log(
      (
        await pool.query(
          "select xact_commit,xact_rollback,deadlocks,blks_read,blks_hit from pg_stat_database where datname=current_database()"
        )
      ).rows
    )
    for (const [type, values] of Object.entries(gaps)) {
      values.sort((a, b) => a - b)
      console.log(
        type,
        "gap ms p50/p95/max",
        ...[0.5, 0.95, 1].map((p) => values[Math.ceil(p * values.length) - 1])
      )
    }
    console.log("viewer violations or unreadable responses", violations)
    assert.equal(violations, 0)
    const collected = await pool.query(
      "select sum(amount_millimes)::int as amount from payments"
    )
    assert.equal(collected.rows[0].amount, 63000)
    console.log("collected millimes", collected.rows[0].amount)
    const ledger = (
      await pool.query(
        "select count(*) orders,count(distinct visit_id) visits,count(*) filter(where status='completed') done,sum(total_millimes) total,(select count(distinct visit_id) from payments) paid,(select count(*) from payments) payments from dine_in_orders"
      )
    ).rows[0]
    console.log(ledger)
    assert.deepEqual(
      Object.values(ledger).map(Number),
      [35, 30, 25, 147000, 10, 10]
    )
    ingress.verify()
  } finally {
    clearInterval(monitor)
    ingress.report()
    console.log(
      { peakConnections, locks },
      (
        await pool.query(
          "select n_tup_ins,n_tup_upd from pg_stat_user_tables where relname='rate_limits'"
        )
      ).rows
    )
  }
}
