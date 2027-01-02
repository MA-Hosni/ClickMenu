import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { setTimeout as delay } from "node:timers/promises"
import { bounded } from "./directory-corrective.mjs"
import { holdDecoded } from "./customer-reads.mjs"

export async function profiles(p, shot, base, pool, password) {
  p.setDefaultTimeout(8000)
  const btn = (name) => p.getByRole("button", { name, exact: true }).first()
  const click = (name) => btn(name).click()
  const rows = p.locator("[data-customer]")
  const header = p.locator("[data-profile]")
  const reads = []
  p.on("request", (r) => {
    if (!r.url().endsWith("/api/admin/club")) return
    const q = r.postDataJSON()
    if (q.member && q.action === "read") reads.push(q.section)
  })
  const now = Date.now()
  await p.clock.setFixedTime(new Date(now))
  await click("Customers")
  await rows.first().click()
  await expect(header).toHaveText("Amal 26")
  const original = await header.elementHandle()
  const tabs = ["Summary", "Visits", "Reward history", "Email history"]
  async function stable() {
    assert.equal(await header.count(), 1, "profile header disappeared")
    assert.ok(await header.evaluate((a, b) => a === b, original))
    await expect(header).toHaveText("Amal 26")
    for (const name of tabs) await expect(btn(name)).toBeEnabled()
  }
  await shot("01-summary")
  async function hold(section, action, inspect, ms = 0) {
    const gate = await holdDecoded(p, section)
    await action()
    await bounded(p, gate.started(), section)
    await Promise.all([delay(ms), inspect()])
    await bounded(
      p,
      gate.finish(section === "visits" && ms === 3000),
      "release"
    )
  }
  await hold(
    "visits",
    () => click("Visits"),
    async () => {
      await stable()
      await shot("02-visits")
      await click("Reward history")
      await expect(p.getByText("No results", { exact: true })).toBeVisible()
    },
    3000
  )
  await expect(btn("Reward history")).toHaveAttribute("aria-current", "page")
  await click("Visits")
  const empty = p.getByText("No results", { exact: true })
  await expect(empty).toBeVisible()
  await hold(
    "mail",
    () => click("Email history"),
    async () => {
      await stable()
      await shot("03-mail")
    }
  )
  await expect(p.getByText("No emails recorded")).toBeVisible()
  assert.deepEqual(reads, ["summary", "visits", "history", "visits", "mail"])
  for (const tab of tabs) {
    await click(tab)
    await stable()
    if (tab === "Summary") await shot("04-return")
    else
      await expect(
        tab === "Email history" ? p.getByText("No emails recorded") : empty
      ).toBeVisible()
  }
  await shot("05-empty")
  assert.equal(reads.length, 5)
  console.log("PASS profile reuse and delayed cancellation")
  await click("Reward history")
  const filter = p.locator("select:has(option[value=expired])")
  await hold(
    "history",
    () => filter.selectOption("spent"),
    async () => {
      await stable()
      await shot("06-history")
    }
  )
  await expect(empty).toBeVisible()
  await filter.selectOption("")
  await expect(empty).toBeVisible()
  await filter.selectOption("spent")
  await expect(empty).toBeVisible()
  assert.equal(reads.length, 6)
  await shot("07-filter")
  await click("Summary")
  await p.clock.setFixedTime(new Date(now + 16000))
  await hold(
    "summary",
    () => p.evaluate(() => window.dispatchEvent(new Event("focus"))),
    async () => {
      await stable()
      await expect(p.getByText("Contact details")).toBeVisible()
      await shot("08-refresh")
    },
    600
  )
  assert.equal(reads.length, 7)
  const back = () => click("Back to customers")
  await back()
  await rows.nth(1).click()
  await expect(header).toHaveText("Amal 25")
  await shot("09-other")
  await back()
  await rows.first().click()
  await stableAfterReturn()
  async function stableAfterReturn() {
    await expect(header).toHaveText("Amal 26")
    assert.equal(reads.length, 8)
  }
  for (const section of ["Overview", "Loyalty"]) {
    await click(section)
    await click("Customers")
    await rows.first().click()
    await stableAfterReturn()
  }
  const nav = async (section) => {
    await p
      .locator('#admin-nav a[href$="/' + section + '"]')
      .first()
      .click()
    await p.waitForURL("**/admin/" + section)
  }
  for (const section of ["tables", "orders", "menu", "history", "restaurant"]) {
    await nav(section)
    if (section === "tables") await expect(p.locator("[data-service-table]").first()).toBeVisible()
    await nav("club")
    await expect(p.locator("[name=brand]")).toBeVisible()
    await click("Customers")
    await rows.first().click()
    await stableAfterReturn()
  }
  console.log("PASS route reuse")
  await click("Birthday")
  await click("Correct birthday")
  await p.locator("[name=birthday]").fill("2000-02-28")
  await p.locator("[name=reason]").fill("Verified date")
  const confirm = async (review, action) => {
    await click(review)
    await p
      .getByRole("dialog")
      .getByRole("button", { name: action, exact: true })
      .click()
  }
  await confirm("Review correction", "Correct birthday")
  await expect(p.getByText("Recent corrections")).toBeVisible()
  await shot("10-correction")
  await click("Summary")
  await expect(header).toHaveText("Amal 26")
  await expect(
    p.getByText(/February 28, 2000|28 February 2000/).first()
  ).toBeVisible()
  await click("Reward history")
  await expect(empty).toBeVisible()
  await click("Give reward")
  await click("Choose reward")
  await p
    .getByRole("dialog")
    .getByRole("button", { name: /Olive credit/ })
    .click()
  const attempts = []
  await p.route("**/api/admin/club", async (route) => {
    if (route.request().postDataJSON().action !== "gift")
      return route.continue()
    attempts.push([
      route.request().headers()["idempotency-key"],
      route.request().postData(),
    ])
    if (attempts.length === 1) {
      const result = await route.fetch({ timeout: 8000 })
      if (result.ok()) return route.abort()
      return route.fulfill({ response: result })
    }
    return route.continue()
  })
  await confirm("Review gift", "Add to wallet")
  await click("Retry original request")
  await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
  assert.equal(attempts.length, 2)
  assert.ok(
    attempts[0][0] &&
      attempts[0][0] === attempts[1][0] &&
      attempts[0][1] === attempts[1][1]
  )
  await click("Reward history")
  await expect(
    p.locator("article").filter({ hasText: "Olive credit" })
  ).toHaveCount(1)
  await shot("11-issued")
  await click("Summary")
  await expect(
    p.getByText("Olive credit", { exact: false }).first()
  ).toBeVisible()
  const result = await pool.query(
    "select count(*)::int n from issued_rewards where member_id='page26' and origin='manual'"
  )
  assert.equal(result.rows[0].n, 1)
  console.log("PASS correction and exact gift recovery")
  await pool.query(
    "select issue_gift('page25','fixture','manual','sample-'||i,clock_timestamp(),'Africa/Tunis') from generate_series(1,21)i"
  )
  await back()
  await rows.nth(1).click()
  await expect(header).toHaveText("Amal 25")
  await click("Reward history")
  await click("Next")
  await expect(btn("Previous")).toBeEnabled()
  const count = reads.length
  await click("Previous")
  await click("Next")
  await expect(btn("Previous")).toBeEnabled()
  assert.equal(reads.length, count)
  await shot("12-page")
  await click("Summary")
  await p.setViewportSize({ width: 390, height: 844 })
  await shot("13-mobile")
  await p.locator("header select").first().selectOption("ar")
  await expect(p.locator("[data-admin-root]")).toHaveAttribute("dir", "rtl")
  await shot("14-rtl")
  await p.locator("header select").first().selectOption("en")
  await p.setViewportSize({ width: 1440, height: 960 })
  for (const i of [2, 3, 4, 5, 0]) {
    await back()
    await rows.nth(i).click()
    await expect(header).toHaveText("Amal " + (26 - i))
  }
  assert.equal(reads.length, count + 5)
  const peer = await p.context().newPage()
  await peer.goto(base + "/admin/club")
  await peer.getByRole("button", { name: "Account", exact: true }).click()
  const late = await holdDecoded(p, "visits")
  await click("Visits")
  await bounded(p, late.started(), "peer logout")
  await peer.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(btn("Reload")).toBeVisible()
  await bounded(p, late.finish(), "decoded logout")
  await expect(header).toHaveCount(0)
  await shot("15-expired")
  await expect(peer.locator("input[type=password]")).toBeVisible()
  await peer.close()
  await Promise.all([p.waitForEvent("domcontentloaded"), click("Reload")])
  await p.locator("input[type=password]").fill(password)
  await click("Sign in")
  await expect(p.locator("[data-service-table]").first()).toBeVisible()
  await p.goto(base + "/admin/club?section=customers")
  await rows.first().click()
  await expect(header).toHaveText("Amal 26")
  assert.equal(reads.length, count + 7)
  console.log("PASS profiles pagination, eviction and peer logout")
}
