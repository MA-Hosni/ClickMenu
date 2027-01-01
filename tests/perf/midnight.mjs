import assert from "node:assert/strict"
import { expect, firefox, webkit } from "@playwright/test"
import { join } from "node:path"

// Use actual aggregates from two synthetic settled sales. Control only the
// business clock, delivery and explicitly tested expiry or throttle signals.
async function reports(session, pool) {
  const { sale } = await import("../integration/loyalty.mjs")
  async function day(id, date, amount) {
    await pool.query(sale(id, amount, date + "T12:00:00Z", { member: "diner20" }))
    const response = await session.request.get("/api/admin/club/analytics", {
      params: { period: "custom", from: date, to: date },
      headers: { "X-ClickMenu-Report": "1" },
    })
    assert.equal(response.status(), 200)
    const result = await response.json()
    assert.equal(result.data.zone, "Africa/Tunis")
    assert.equal(result.data.money.linked, amount)
    assert.equal(result.data.people.payers, 1)
    result.data.today = date
    result.data.midnight = Date.parse(date + "T23:00:00Z")
    return result
  }
  return {
    before: await day("prior", "2025-12-31", 4250),
    after: await day("next", "2026-01-01", 8250),
  }
}

async function scenario(ctx, base, mode, engine, dir, record) {
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    sessionStorage.setItem("club-report-period", "period=today")
    window.decoded = 0
    const decode = Response.prototype.json
    Response.prototype.json = async function () {
      const value = await decode.call(this)
      if (this.url.includes("/club/analytics?")) window.decoded++
      return value
    }
  })
  const timeline = []
  const release = Promise.withResolvers()
  const exhausted = [Promise.withResolvers(), Promise.withResolvers()]
  const data = page.locator("[data-report]")
  const click = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .first()
      .evaluate((el) => el.click())
  const shot = async (label) => {
    if (engine === "chromium") await page.screenshot({ path: join(dir, label + ".png") })
  }
  const advance = (ms) => page.clock.runFor(ms)
  const decoded = (n) => expect.poll(() => page.evaluate(() => window.decoded)).toBe(n)
  // Freeze only after workspace initialization, which also uses browser timers.
  await page.clock.install()
  await page.goto("/admin/club?section=customers")
  await expect(page.locator("[data-customer]").first()).toBeVisible()
  const start = Date.now() + 5000
  await page.clock.pauseAt(start)
  await page.route("**/api/admin/club/analytics?*", async (route) => {
    const n = timeline.length + 1
    const row = { request: n, at: (await page.evaluate(() => Date.now())) - start }
    timeline.push(row)
    if (n === 2) await release.promise
    if (mode === "exhaust" && (n === 3 || n === 4)) await exhausted[n - 3].promise
    row.delivered = (await page.evaluate(() => Date.now())) - start
    if (n === 3 && mode === "limited")
      return route.fulfill({ status: 429, headers: { "Retry-After": "2" } })
    const next = n >= 3 && (mode !== "exhaust" || n >= 5)
    const json = structuredClone(next ? base.after : base.before)
    json.data.at = json.data.midnight - (next ? 86_399_000 : n === 1 ? 1000 : 100)
    if (mode === "expiry") json.expiresAt = start + 1400
    await route.fulfill({ json })
  })
  console.log("Midnight", engine, mode)
  await click("Overview")
  await expect(data.locator("dd bdi").first()).toHaveText("4.250 TND")
  await expect(data.locator("bdi").first()).toContainText("2025")
  if (mode === "primary") await shot("before")
  await advance(1000)
  await expect.poll(() => timeline.length).toBe(2)
  await expect(data).toHaveCount(0)
  await page.evaluate(() => {
    window.oldFrames = 0
    new MutationObserver(() => {
      // The previous-period comparison legitimately repeats yesterday’s total.
      if (
        document.querySelector("[data-report] dd bdi")?.textContent === "4.250 TND" ||
        document.querySelector("[data-report] bdi")?.textContent.includes("2025")
      )
        window.oldFrames++
    }).observe(document.querySelector("#admin-content"), {
      subtree: true,
      childList: true,
      characterData: true,
    })
  })
  await advance(101)
  release.resolve()
  await decoded(2)
  await expect(data).toHaveCount(0)
  await expect(page.getByText(/Report unavailable/)).toHaveCount(0)
  if (mode === "primary") await shot("rejected")
  if (mode === "leave") await click("Customers")
  if (mode === "logout")
    await page.evaluate(() => window.dispatchEvent(new Event("clickmenu:admin-session-change")))
  if (mode === "manual") await click("Refresh")
  if (mode === "leave" || mode === "logout" || mode === "expiry") {
    await advance(3000)
    if (mode !== "leave") await expect(page.getByText(/Session expired/)).toBeVisible()
    assert.equal(timeline.length, 2)
    await expect(data).toHaveCount(0)
  } else {
    if (mode !== "manual") {
      await advance(499)
      assert.equal(timeline.length, 2)
      await advance(1)
    }
    await expect.poll(() => timeline.length).toBe(3)
    if (mode === "exhaust") {
      await advance(101)
      exhausted[0].resolve()
      await decoded(3)
      await advance(1000)
      await expect.poll(() => timeline.length).toBe(4)
      await advance(101)
      exhausted[1].resolve()
      await expect(page.getByText(/Report unavailable/)).toBeVisible()
      await advance(3000)
      assert.equal(timeline.length, 4)
      await shot("terminal")
      await click("Refresh")
    } else if (mode === "limited") {
      await expect(page.getByText(/Report busy/)).toBeVisible()
      await advance(1999)
      await click("Refresh")
      assert.equal(timeline.length, 3)
      await advance(1)
      await expect(page.getByRole("button", { name: "Refresh", exact: true })).toBeEnabled()
      await click("Refresh")
    }
    await expect(data.locator("dd bdi").first()).toHaveText("8.250 TND")
    await expect(data).toContainText("Previous period · 4.250 TND")
    await expect(data.locator("bdi").first()).toContainText("2026")
    await expect(page.getByText(/Report unavailable|Preparing report|Report busy/)).toHaveCount(0)
    await expect(page.locator('[aria-busy="true"]').filter({ has: data })).toHaveCount(0)
    await advance(5000)
    assert.equal(timeline.length, mode === "exhaust" ? 5 : mode === "limited" ? 4 : 3)
    if (mode === "primary") await shot("automatic")
    if (mode === "exhaust") await shot("manual")
  }
  assert.equal(await page.evaluate(() => window.oldFrames), 0)
  record.push({ action: "midnight", engine, mode, timeline })
  if (mode === "primary" && engine === "chromium") {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await page.locator("header select").selectOption("ar")
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
    await expect(data).toBeVisible()
    await shot("arabic")
  }
}

export async function midnight({ browser, options, cookies, dir, record, pool }) {
  const session = await browser.newContext(options)
  await session.addCookies(cookies)
  const base = await reports(session, pool)
  await session.close()
  for (const engine of [null, firefox, webkit]) {
    const instance = engine ? await engine.launch() : browser
    try {
      for (const mode of engine
        ? ["primary"]
        : ["primary", "leave", "manual", "logout", "expiry", "exhaust", "limited"]) {
        const ctx = await instance.newContext(options)
        try {
          await ctx.addCookies(cookies)
          await scenario(ctx, base, mode, engine?.name() ?? "chromium", dir, record)
        } finally {
          await ctx.close()
        }
      }
    } finally {
      if (engine) await instance.close()
    }
  }
}
