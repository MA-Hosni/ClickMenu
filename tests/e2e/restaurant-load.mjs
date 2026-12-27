import { createServer } from "node:https"
import { cpus, freemem } from "node:os"
import { request } from "node:http"
import { randomBytes, randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { constants } from "node:fs"
import { access, readFile } from "node:fs/promises"
import { delimiter, isAbsolute, join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import assert from "node:assert/strict"
import {
  distribution,
  validateRun,
  seedMembers,
  memberService,
  auditMembers,
} from "./operations.mjs"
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

  let epoch = 0,
    races = 0
  const minutes = []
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
        const phase = epoch
        counts.set(endpoint, (counts.get(endpoint) ?? 0) + 1)
        peaks.set(
          endpoint,
          Math.max(peaks.get(endpoint) ?? 0, counts.get(endpoint))
        )
        if (
          phase &&
          endpoint === "POST /api/admin/settlement" &&
          counts.get(endpoint) === 2
        )
          races++
        peak = Math.max(peak, ++active)
        res.once("close", () => {
          active--
          counts.set(endpoint, counts.get(endpoint) - 1)
          if (epoch !== phase) return
          if (phase) {
            const minute = Math.floor((performance.now() - phase) / 60000)
            minutes[minute] = (minutes[minute] ?? 0) + 1
          }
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
    begin() {
      console.log(
        "SETUP",
        JSON.stringify(
          Object.fromEntries(
            [...samples].map(([op, t]) => [op, distribution(t)])
          )
        )
      )
      samples.clear()
      peaks.clear()
      peak = 0
      epoch = performance.now()
    },
    snapshot() {
      return {
        seconds: (performance.now() - epoch) / 1000,
        overlap: peaks.get("POST /api/dine-in/orders"),
        races,
        peak,
        minutes,
        endpoints: Object.fromEntries(
          [...samples].map(([op, t]) => [op, distribution(t)])
        ),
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
  recovery,
  container,
  restart,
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
      headers: {
        origin: baseURL,
        "idempotency-key": secret(),
        ...(path.startsWith("admin/club/analytics") && {
          "x-clickmenu-report": "1",
        }),
      },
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
  let measured,
    peakWait = 0,
    sampleErrors = 0
  const resources = []
  const cpu = () =>
    cpus().reduce(
      ([idle, total], c) => [
        idle + c.times.idle,
        total + Object.values(c.times).reduce((a, b) => a + b, 0),
      ],
      [0, 0]
    )
  let previous = cpu()
  const sample = async () => {
    const {
      rows: [r],
    } = await pool.query(
      "select count(*)::int as connections,count(*) filter(where wait_event_type='Lock')::int as locks from pg_stat_activity where datname=current_database()"
    )
    peakConnections = Math.max(peakConnections, r.connections)
    locks = Math.max(locks, r.locks)
    peakWait = Math.max(peakWait, r.locks)
    if (measured && Date.now() - measured >= resources.length * 10000) {
      const [idle, total] = cpu()
      resources.push({
        s: Math.round((Date.now() - measured) / 1000),
        connections: r.connections,
        lockPeak: peakWait,
        freeMiB: Math.round(freemem() / 1048576),
        runnerMiB: Math.round(process.memoryUsage.rss() / 1048576),
        busy: Math.round(
          100 * (1 - (idle - previous[0]) / Math.max(1, total - previous[1]))
        ),
      })
      previous = [idle, total]
      peakWait = 0
    }
  }
  let sampling = false
  const monitor = setInterval(async () => {
    if (sampling) return
    sampling = true
    try {
      await sample()
    } catch {
      sampleErrors++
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
    for (const batch of recovery ? [2, 5] : range(8)) {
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
    await seedMembers(pool, guests, baseURL)
    const mixed = () =>
      memberService({
        pool,
        guests,
        staff,
        ids,
        tables,
        send,
        scan,
        transition,
      })
    async function browse() {
      const cart = guests[59]
      await go(cart, "/t/" + tables[29])
      await cart
        .locator("#menu article")
        .filter({ hasText: "Shakshuka" })
        .first()
        .getByRole("button")
        .last()
        .click()
      await cart.getByRole("checkbox", { name: /Olives/ }).check()
      const t = performance.now()
      await cart
        .getByRole("button", { name: /Add to order/ })
        .last()
        .click()
      await cart.getByRole("button", { name: /View order/ }).click()
      await cart
        .getByRole("dialog")
        .last()
        .filter({ hasText: "Olives" })
        .waitFor()
      console.log(
        "cart add to visible basket ms",
        Math.round(performance.now() - t)
      )
      await cart.keyboard.press("Escape")
      await send(staff[2], "admin/operations", {
        product: "test-dish",
        available: false,
        expectedRevision: "1",
      })
      await send(staff[3], "admin/operations", {
        product: "test-dish",
        available: true,
        expectedRevision: "2",
      })
      for (const p of recovery ? [guests[58]] : guests.slice(70)) {
        const search = p.locator('input[type="search"]').first()
        await search.fill("Mint")
        await p
          .locator("#menu article")
          .filter({ hasText: "Mint tea" })
          .first()
          .waitFor()
        await search.clear()
      }
    }
    if (recovery) {
      clearInterval(monitor)
      await mixed()
      await browse()
      const { rehearse } = await import("./rehearsal.mjs")
      return await rehearse({
        pool,
        container,
        restart,
        staff,
        guests,
        tables,
        send,
        scan,
        baseURL,
      })
    }
    assert.equal(browser.contexts().length, 85)
    ingress.begin()
    peakConnections = locks = peakWait = 0
    previous = cpu()
    const start = (measured = Date.now())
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
    console.log("20 submitted, overlap", ingress.snapshot().overlap)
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
    const memberIds = await mixed()
    await browse()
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
    const successor = []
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
      const [next] = await place([i], { [i]: guests[30 + i] })
      successor.push(next.orderId)
      assert.equal((await scan(guests[30 + i], i)).state, "owner")
      assert.equal((await scan(guests[i], i)).state, "other")
      await send(staff[i % 5], "admin/settlement?visitId=" + visitId)
    }
    console.log("10 races and turnover", ingress.snapshot().races)
    await at(660)
    await activity()
    await at(901)
    const run = {
      ...ingress.snapshot(),
      staff: staff.filter((p) => !p.isClosed()).length,
      customers: guests.filter((p) => !p.isClosed()).length,
      tables: ids.length,
      peakConnections,
      locks,
      resources,
    }
    console.log("CAPACITY", JSON.stringify(run))
    assert.equal(sampleErrors, 0)
    await auditMembers(pool)
    const expected = [
      ...first.map((o) => o.orderId),
      ...second.map((o) => o.orderId),
      ...memberIds,
      ...successor,
    ]
    const actual = await pool.query("select id,table_id from dine_in_orders")
    assert.deepEqual(actual.rows.map((r) => r.id).sort(), [...expected].sort())
    for (const [i, id] of expected.entries()) {
      const tableIndex = i < 20 ? i : i < 25 ? i - 20 : i < 35 ? i - 5 : i - 35
      assert.equal(
        actual.rows.find((r) => r.id === id).table_id,
        ids[tableIndex].id
      )
    }
    const check = await pool.query(`select
      (select count(*) from visit_tables where released_at is null) active,
      (select count(*) from visit_settlements) receipts,
      (select sum(discount) from visit_settlements) discounts,
      (select sum(unresolved) from visit_settlements) unpaid,
      (select count(*) from pg_stat_activity where datname=current_database() and state like 'idle in transaction%') stranded,
      (select count(*) from visit_members) links,
      (select count(*) from table_visits where state='open') open,
      (select count(*) from visit_settlements s where s.gross<>(select sum(line_subtotal_millimes) from dine_in_order_items i where i.visit_id=s.visit_id)
       or s.tender<>coalesce((select sum(amount_millimes) from payments p where p.visit_id=s.visit_id),0)) mismatches`)
    assert.deepEqual(
      Object.values(check.rows[0]).map(Number),
      [20, 20, 10400, 8400, 0, 10, 20, 0]
    )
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
    assert.equal(collected.rows[0].amount, 86200)
    console.log("collected millimes", collected.rows[0].amount)
    const ledger = (
      await pool.query(
        "select count(*) orders,count(distinct visit_id) visits,count(*) filter(where status='completed') done,sum(total_millimes) total,(select count(distinct visit_id) from payments) paid,(select count(*) from payments) payments from dine_in_orders"
      )
    ).rows[0]
    console.log(ledger)
    assert.deepEqual(
      Object.values(ledger).map(Number),
      [45, 40, 35, 189000, 16, 16]
    )
    validateRun(run)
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
