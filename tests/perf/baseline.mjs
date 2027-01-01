import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { randomBytes, randomUUID } from "node:crypto"
import { mkdir, mkdtemp, writeFile, readFile } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { seedMembers } from "../e2e/operations.mjs"
import { ledger, summarize } from "./metrics.mjs"
import { install, checkout, club, delivery } from "./browser.mjs"

const flag = (name) => process.argv.includes("--" + name)
function integer(name, fallback, min, max) {
  const n = Number(
    process.argv.find((a) => a.startsWith("--" + name + "="))?.split("=")[1] ??
      fallback
  )
  assert.ok(Number.isInteger(n) && n >= min && n <= max, name)
  return n
}

export async function configure(root) {
  const parent = join(root, "test-results")
  await mkdir(parent, { recursive: true })
  const dir = await mkdtemp(join(parent, "perf-"))
  console.log("Performance output", dir)
  const delayFile = join(dir, "delay")
  await writeFile(delayFile, "0")
  const matrix = flag("matrix"),
    probe = flag("probe") || matrix
  const count = integer("iterations", matrix ? 1 : 30, 1, matrix ? 10 : 100)
  const warmup = integer("warmup", 2, 0, 10)
  const cycles = integer("cycles", 5, 0, 50)
  const concurrency = integer("concurrency", 1, 1, 5)
  const idle = integer("idle", 0, 0, 600)
  const member = flag("member")
  const record = [],
    log = ledger()
  const lag = integer("lag", 0, 0, 1000),
    fail = flag("failure"),
    suppress = flag("suppress")
  const config = {
    count,
    warmup,
    cycles,
    concurrency,
    idle,
    member,
    probe,
    matrix,
    dev: flag("development"),
    realtime: flag("realtime"),
    lag,
    fail,
    suppress,
  }
  assert.ok(!(lag || fail || suppress) || config.realtime)
  assert.ok(!(suppress && fail))
  assert.ok(!config.realtime || config.dev)
  assert.ok(!member || (!config.dev && concurrency === 1))
  const mark = (action, sockets) =>
    record.push({ action, sockets, at: performance.now() })
  return {
    dir,
    probe,
    experiment: { mark, lag, fail, suppress },
    async run({
      browser,
      baseURL,
      pool,
      password,
      signal,
      hashTableToken,
      realtime,
    }) {
      const begin = performance.now()
      const drain = async () => {
        await expect
          .poll(() => log.rows.every((r) => r.status !== undefined))
          .toBe(true)
      }
      let phase = "setup",
        passed = false
      const result = {
        config,
        browser: browser.version(),
        pg: (await pool.query("show server_version")).rows[0].server_version,
        requests: log.rows,
        record,
      }
      const watch = async (staff = false) => {
        const page = await browser.newPage({
          baseURL,
          ignoreHTTPSErrors: true,
          viewport: staff
            ? { width: 1440, height: 900 }
            : { width: 390, height: 844 },
          ...(flag("video") && {
            recordVideo: {
              dir,
              size: staff
                ? { width: 1440, height: 900 }
                : { width: 390, height: 844 },
            },
          }),
        })
        await page.addInitScript(install)
        if (staff) {
          await page.exposeFunction("markStaff", (action) => {
            if (["event", "read", "ticket"].includes(action)) mark(action)
          })
          await page.addInitScript(() => {
            window.addEventListener("staff-trace", (e) => {
              if (e.detail.startsWith("staff:event:"))
                void window.markStaff("event")
              if (e.detail === "staff:read") void window.markStaff("read")
            })
            let seen = 0
            new MutationObserver(() => {
              const tickets = [...document.querySelectorAll("button")].filter(
                (b) =>
                  b.textContent.includes("Confirm order") &&
                  b.getClientRects().length
              ).length
              if (tickets > seen) void window.markStaff("ticket")
              seen = tickets
            }).observe(document, { childList: true, subtree: true })
          })
        }
        if (staff && realtime) await realtime.monitor(page)
        const api = (req) => new URL(req.url()).pathname.startsWith("/api/")
        page.on("request", (r) => {
          if (api(r)) log.start(r, phase)
        })
        page.on("response", (r) => {
          if (new URL(r.url()).pathname === "/api/dine-in/orders")
            mark("orderResponse")
        })
        page.on("requestfinished", async (r) => {
          if (api(r)) log.end(r, (await r.response()).status())
        })
        page.on("requestfailed", (r) => {
          if (api(r))
            log.end(
              r,
              /TIMED_OUT/.test(r.failure()?.errorText)
                ? "timeout"
                : r.failure()?.errorText === "net::ERR_ABORTED"
                  ? "cancel"
                  : "transport"
            )
        })
        return page
      }
      try {
        const staff = await watch(true)
        const guests = []
        if (!config.dev)
          for (let i = 20; i < 30; i++) guests[i] = await browser.newPage()
        await seedMembers(pool, config.dev ? undefined : guests, baseURL)
        const cookies = await guests[20]?.context().cookies()
        for (const g of guests.filter(Boolean)) await g.context().close()
        await staff.goto("/admin/login")
        await staff.locator("input[type=password]").fill(password)
        await staff.getByRole("button", { name: "Sign in" }).click()
        await staff.locator("[data-service-table]").first().waitFor()
        await drain()
        if (flag("overview")) {
          assert.ok(!config.dev && !config.realtime && !matrix && !member)
          const cookies = await staff.context().cookies()
          await staff.context().close()
          const { verifyOverview } = await import("./overview.mjs")
          await verifyOverview({ browser, baseURL, cookies, pool, dir, record, password })
          passed = true
          return
        }
        record.push({
          action: "tables",
          delivery: await staff.evaluate(delivery),
        })
        await staff.goto("/admin/orders")
        await staff.locator("#admin-nav").waitFor()
        if (realtime) await staff.getByText("Session connected").waitFor()
        if (idle) {
          phase = "idle"
          await wait(idle * 1000, undefined, { signal })
        }
        let table = 5
        async function one(label) {
          const token = randomBytes(32).toString("base64url")
          await pool.query(
            "insert into restaurant_tables(id,label,qr_token_hash,qr_status,created_at,updated_at) values ($1,$2,$3,'active',$4,$4)",
            [randomUUID(), String(++table), hashTableToken(token), Date.now()]
          )
          const page = await watch()
          if (member) await page.context().addCookies(cookies)
          await checkout({
            page,
            signal,
            baseURL,
            token,
            phase: label,
            record,
            drain,
            member,
          })
        }
        phase = "first"
        await one(phase)
        await staff
          .getByRole("button", { name: "Confirm order" })
          .first()
          .waitFor()
        record.push({
          action: "orders",
          delivery: await staff.evaluate(delivery),
        })
        phase = "warmup"
        for (let i = 0; i < warmup; i++) await one(phase)
        for (const delay of matrix ? [0, 5, 15, 30, 50, 100] : [0]) {
          await writeFile(delayFile, String(delay))
          phase = "warm-" + delay
          for (let i = 0; i < count; i += concurrency) {
            const batch = await Promise.allSettled(
              Array.from({ length: Math.min(concurrency, count - i) }, () =>
                one(phase)
              )
            )
            for (const outcome of batch)
              if (outcome.status === "rejected") throw outcome.reason
          }
          const samples = record.filter((r) => r.phase === phase)
          console.log(
            phase,
            JSON.stringify(summarize(samples.map((r) => r.visible)))
          )
        }
        await writeFile(delayFile, "0")
        const expected = record.filter((r) => r.action === "checkout").length
        if (realtime && !fail) {
          await expect
            .poll(() => record.filter((r) => r.action === "event").length)
            .toBe(expected)
          await drain()
        }
        phase = "club"
        await drain()
        if (cycles) await club(staff, cycles, record, signal)
        phase = "drain"
        const {
          rows: [totals],
        } = await pool.query(
          "select count(*)::int n,count(distinct visit_id)::int visits,sum(total_millimes)::int gross from dine_in_orders"
        )
        assert.deepEqual(totals, {
          n: expected,
          visits: expected,
          gross: 19000 * expected,
        })
        result.totals = totals
        const links = await pool.query(
          "select count(*)::int n from visit_members where member_id='diner20'"
        )
        assert.equal(links.rows[0].n, member ? expected : 0)
        await drain()
        // Unload before Playwright tears down its socket routes. Otherwise the
        // SDK observes a disconnect and starts a session read during close.
        await staff.goto("about:blank")
        await drain()
        await staff.context().close()
        log.check([
          "/api/dine-in/orders",
          "/api/auth/login",
          ...(cycles ? ["/api/admin/club/analytics", "/api/admin/club"] : []),
        ])
        if (probe) {
          const traces = (await readFile(join(dir, "server.ndjson"), "utf8"))
            .trim()
            .split("\n")
            .map((s) => JSON.parse(s))
          const orders = traces.filter((t) => t.path === "/api/dine-in/orders")
          assert.equal(orders.length, expected)
          assert.ok(
            orders.every((t) => t.queries.some((q) => q.op === "commit"))
          )
        }
        passed = true
      } catch (error) {
        console.error(
          "Baseline stopped",
          phase,
          error.name,
          error.stack?.match(/(?:browser|baseline|metrics)\.mjs:\d+/)?.[0]
        )
        throw error
      } finally {
        await writeFile(
          join(dir, "baseline.json"),
          JSON.stringify(
            { ...result, passed, ms: performance.now() - begin },
            null,
            2
          )
        )
      }
    },
  }
}
