import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import { expect } from "@playwright/test"
import { sale } from "../integration/loyalty.mjs"

export async function explore({ browser, staff, pool, base, id }) {
  const dir = process.env.M08_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const q = (query, args) => pool.query(query, args)
  const {
    rows: [clock],
  } = await q("select floor(extract(epoch from statement_timestamp())*1000)::bigint as ms")
  const now = Number(clock.ms)
  const civil = (i) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Tunis" }).format(now - i * 86400000)
  const pinned = "period=custom&from=" + civil(29) + "&to=" + civil(0)
  const day = 86400000
  const at = (i) => new Date(now - i * day).toISOString()
  const {
    rows: [gift],
  } = await q(
    "select a.id,v.value from issued_rewards a join reward_versions v on a.reward=v.id where a.member_id=$1 and v.kind='fixed' and a.origin='campaign'",
    [id]
  )
  assert.equal(Number(gift.value), 15000)
  await q(sale("campaign-lunch", 23200, at(0), { member: id, award: gift.id, discount: 15000 }))
  await q(
    `insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    select 'sample'||i,$1::bigint-(i%120)*86400000::bigint,'sample'||i||'@example.org','sample'||i||'@example.org','Guest','123456','2000-02-29','ar','QQQ'||translate(lpad(i::text,5,'0'),'01','AB'),$1 from generate_series(1,1200)i`,
    [now]
  )
  await q(`insert into loyalty_policies(id,reward,goal) select 'winter',id,3 from reward_versions where kind='fixed' limit 1;
    insert into tier_versions(id,policy,rank,threshold,bps,presentation)
    select 'winter'||rank,'winter',rank,threshold,bps,
      case when rank=1 then '{"names":{"en":"Olive Silver","fr":"Argent Olive","ar":"الزيتون الفضي"},"benefits":{"en":"","fr":"","ar":""},"material":"silver"}'::jsonb end
    from tier_versions where policy='initial';
    update club_settings set policy='winter',revision=revision+1`)
  let expected = 8200
  for (let i = 1; i <= 28; i++) {
    const amount = 12000 + ((i * 7541) % 46000)
    expected += amount
    await q(sale("service" + i, amount, at(29 - i), { member: "sample" + (84 + (i % 5)) }))
  }
  await q(sale("past", 23000, at(48), { member: "sample110" }))
  console.log("M08 expected month", expected)
  async function open(width, height, name) {
    const viewport = { width, height }
    const context = await browser.newContext({
      viewport,
      timezoneId: "America/Los_Angeles",
      reducedMotion: "reduce",
      hasTouch: true,
      recordVideo: dir ? { dir, size: viewport } : undefined,
    })
    await context.addCookies(staff)
    const p = await context.newPage()
    const done = async () => {
      const video = p.video()
      await context.close()
      if (video) {
        await video.saveAs(dir + "/" + name + ".webm")
        await video.delete()
      }
    }
    await p.addInitScript((value) => {
      if (!sessionStorage.getItem("club-report-period"))
        sessionStorage.setItem("club-report-period", value)
    }, pinned)
    await p.goto(base + "/admin/club")
    await p.getByRole("button", { name: "Overview", exact: true }).click()
    await expect(p.locator("[data-report]")).toBeVisible({ timeout: 25000 })
    return { p, done }
  }
  const { p, done } = await open(1440, 900, "owner")
  const report = p.locator("[data-report]")
  const endpoint = base + "/api/admin/club/analytics"
  const charges = async () =>
    (await q("select key,count from rate_limits where key like 'report-%' order by key")).rows
  const prior = await charges()
  for (const headers of [
    {
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
    },
    { "sec-fetch-site": "cross-site", "x-clickmenu-report": "1" },
    {
      "sec-fetch-site": "same-origin",
      origin: "https://outside.invalid",
      "x-clickmenu-report": "1",
    },
    { "sec-fetch-mode": "navigate", "x-clickmenu-report": "1" },
    {},
  ]) {
    const denied = await p.request.get(endpoint + "?" + pinned, { headers })
    console.log("report context status", denied.status())
    assert.equal(denied.status(), 403)
    assert.match(denied.headers()["cache-control"], /private.*no-store/)
    assert.deepEqual(await denied.json(), { error: "forbidden" })
  }
  assert.deepEqual(await charges(), prior)
  const headers = { "X-ClickMenu-Report": "1" }
  const response = await p.request.get(endpoint + "?" + pinned, { headers })
  assert.match(response.headers()["cache-control"], /private.*no-store/)
  const { data } = await response.json()
  assert.ok(!JSON.stringify(data).includes("@example.org"))
  console.log("M08 data", JSON.stringify(data.money), data.people, data.stamps)
  assert.equal(data.money.linked, expected)
  assert.equal(data.money.qualifying, expected)
  assert.equal(data.money.paid, 29)
  assert.equal(data.people.payers, 6)
  assert.equal(data.people.repeat, 5)
  assert.equal(data.money.frequency, 483)
  const retry = data.campaigns.find((c) => c.name === "Olive • dish")
  assert.deepEqual([retry.audience, retry.attempts, retry.issued], [1, 2, 1])
  const winter = data.campaigns.find((c) => c.name === "Winter gathering")
  assert.equal(winter.audience, 25)
  console.log("Winter outcomes", winter)
  assert.equal(winter.skipped, 24)
  assert.equal(winter.accepted + winter.failed + winter.uncertain, 1)
  assert.equal(winter.pending + winter.sending, 0)
  assert.equal(data.campaigns.find((c) => c.name === "Club lunch").cost, 15000)
  assert.equal(data.awards.find((a) => a.origin === "campaign").redeemed, 1)
  // 28 visits across five cards: 6,6,6,5,5. Three complete twice.
  assert.equal(data.stamps.cycles, 8)
  const shot = async (label, page = p) => {
    console.log("M08", label)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      label
    )
    if (dir) {
      await page.screenshot({ path: dir + "/" + label + ".png", animations: "disabled" })
      // Give the owner reading time in the optional video, outside test synchronization.
      await new Promise((resolve) => setTimeout(resolve, 2400))
    }
  }
  const see = async (locator) => locator.evaluate((el) => el.scrollIntoView({ block: "start" }))
  const filter = p.locator("label select").filter({ has: p.locator("option[value=month]") })
  const select = async (value) => {
    const ready = p.waitForResponse((r) => r.url().includes("analytics?period=" + value))
    await filter.selectOption(value)
    await ready
    await expect(report).toBeVisible()
  }
  const title = (name) => report.getByRole("heading", { name }).first()
  const summary = (name) => report.locator("summary").filter({ hasText: name }).first()
  const cash = (n) => (n / 1000).toLocaleString("en-TN", { minimumFractionDigits: n % 1000 ? 3 : 0 }) + " TND"
  await expect(report).toContainText(cash(expected))
  await expect(report).toContainText("+990.846 TND")
  await expect(report).toContainText("+1")
  await shot("01-overview")
  const custom = async (i, j = i) => {
    await filter.selectOption("custom")
    const inputs = p.locator("input[type=date]")
    await inputs.first().fill(civil(i))
    await inputs.last().fill(civil(j))
    await p.getByRole("button", { name: "Apply", exact: true }).click()
    await expect(report).toBeVisible()
  }
  await shot("02-positive")
  await custom(4)
  await expect(report).toContainText("−38.459 TND")
  await expect(report).toContainText("Change · 0")
  await shot("03-negative-zero")
  await custom(28)
  await expect(report).toContainText("+19.541 TND")
  await shot("04-from-zero")
  await expect(report).toContainText("reflect today")
  await shot("05-historical")
  await see(title("Member activity"))
  await shot("06-current")
  await custom(62, 0)
  await see(title("Over time"))
  const slider = report.locator("input[type=range]")
  const checkPoint = async () => {
    const label = await slider.getAttribute("aria-valuetext")
    await expect(report.locator("output")).toContainText(label)
    const i = Number(await slider.inputValue())
    assert.equal(await report.locator("tbody th").nth(i).textContent(), label.split(" · ")[0])
  }
  await slider.press("ArrowLeft")
  await checkPoint()
  await shot("07-revenue")
  await report.getByRole("button", { name: "New members" }).click()
  await report.locator("[data-selected]").nth(5).tap()
  await expect(slider).toHaveValue("5")
  await checkPoint()
  await shot("08-registrations")
  await custom(61, 0)
  await see(title("Over time"))
  await expect(report).toContainText("Selected days · 2")
  await checkPoint()
  await shot("09-partial")
  await summary(/View figures/).click()
  await see(summary(/View figures/))
  await shot("10-table")
  await custom(29, 0)
  await see(title("Over time"))
  await report.locator("[type=range]").press("ArrowLeft")
  await shot("01-trend")
  await summary(/View figures/).click()
  await shot("01-table")
  await summary(/View figures/).click()
  await report.getByRole("button", { name: "New members" }).click()
  await shot("02-growth")
  await see(title("Restaurant finances"))
  await shot("03-finances")
  await see(title("Member activity"))
  await shot("04-retention")
  await see(title("Tiers today"))
  await shot("05-ranks")
  await expect(report.getByRole("meter", { name: "Olive Silver" })).toBeVisible()
  await expect(report.getByRole("meter", { name: "Rank 0" })).toBeVisible()
  await see(title("Stamp cards"))
  await shot("06-stamps")
  await summary(/^Stamp/).click()
  await see(title("Rewards"))
  await shot("07-rewards")
  await see(title("Effective discounts"))
  await shot("08-discounts")
  await summary(/^Stamp/).click()
  await summary(/^Birthday/).click()
  await see(summary(/^Birthday/))
  await shot("09-birthday")
  await summary(/Club lunch/).click()
  await see(title("Campaign results"))
  await shot("10-attribution")
  await select("week")
  await shot("11-comparison")
  for (const relative of ["today", "yesterday"]) {
    const { data: r } = await (
      await p.request.get(endpoint + "?period=" + relative, { headers })
    ).json()
    const d = r.from === civil(0) ? 8200 : r.from === civil(1) ? 39148 : 0
    assert.equal(r.money.linked, d)
  }
  await custom(0)
  await expect(report).toContainText("8.200 TND")
  await shot("18-midnight-pinned")
  await shot("12-today")
  const history = await (
    await p.request.get(base + "/api/admin/history?from=" + civil(0) + "&to=" + civil(0))
  ).json()
  assert.equal(
    history.sessions.reduce((v, r) => v + r.collected, 0),
    8200
  )
  await p.goto(base + "/admin/history")
  await p.getByRole("button", { name: "Date range", exact: true }).click()
  for (const input of await p.locator("input[type=date]").all()) await input.fill(civil(0))
  await p.getByRole("button", { name: "Apply dates" }).click()
  await expect(p.locator("[data-visit]").first()).toBeVisible({ timeout: 20000 })
  await shot("19-history")
  await p.goto(base + "/admin/club")
  await p.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(filter).toHaveValue("custom")
  // The restored controls can precede the report. Verify the pinned amount
  // before submitting another range against the single report slot.
  await expect(report).toContainText("8.200 TND")
  await filter.selectOption("custom")
  for (const locator of await p.locator("input[type=date]").all()) await locator.fill("1900-01-01")
  await p.getByRole("button", { name: "Apply", exact: true }).click()
  await expect(report.getByText("Unavailable").first()).toBeVisible()
  await shot("13-empty")
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  await p.route(
    endpoint + "**",
    async (route) => {
      await gate
      await route.fulfill({ status: 503 })
    },
    { times: 1 }
  )
  await filter.selectOption("yesterday")
  await expect(p.getByText("Preparing report…")).toBeVisible()
  await shot("14-loading")
  release()
  await expect(p.getByText(/Report unavailable/)).toBeVisible()
  await shot("14-unavailable")
  await p.getByRole("button", { name: "Refresh", exact: true }).click()
  await expect(report).toBeVisible()
  await shot("14-restored")
  // Hold a cross-instance slot and exercise a second tab using the same session.
  const lock = await pool.connect()
  const other = await p.context().newPage()
  try {
    await lock.query("begin;select pg_advisory_xact_lock(808,14)")
    await other.goto(base + "/admin/club")
    await other.getByRole("button", { name: "Overview", exact: true }).click()
    await expect(other.getByText(/Report busy/)).toBeVisible()
    await lock.query("rollback")
    await other.getByRole("button", { name: "Refresh", exact: true }).click()
    await expect(other.locator("[data-report]")).toBeVisible()
  } finally {
    await lock.query("rollback")
    lock.release()
    await other.close()
  }
  // Preserve a newer window through a minute rollover at the request boundary.
  await q(
    "update rate_limits set count=30,window_start=(floor(extract(epoch from statement_timestamp())/60)::bigint+1)*60000 where key like 'report-device:%'"
  )
  const denied = p.waitForResponse((r) => r.url().includes("/analytics?") && r.status() === 429)
  await filter.selectOption("today")
  const throttled = await denied
  assert.match(throttled.headers()["cache-control"], /private.*no-store/)
  assert.ok(Number(throttled.headers()["retry-after"]) > 0)
  await expect(p.getByText(/Report busy/)).toBeVisible()
  await expect(p.getByRole("button", { name: "Refresh", exact: true })).toBeDisabled()
  await shot("17-throttled")
  await q("delete from rate_limits where key like 'report-device:%'")
  await p.reload()
  await p.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(report).toBeVisible()
  await shot("17-recovery")
  let reads = 0
  const count = (r) => {
    if (r.url().includes("/analytics?")) reads++
  }
  p.on("request", count)
  const fresh = p.waitForResponse((r) => r.url().includes("/analytics?period=today"))
  await p.evaluate(() => {
    const refresh = Array.from(document.querySelectorAll("button")).find(
      (el) => el.textContent === "Refresh"
    )
    for (let i = 0; i < 6; i++) refresh.click()
    document.dispatchEvent(new Event("visibilitychange"))
    window.dispatchEvent(new Event("pageshow"))
  })
  await fresh
  await expect(report).toBeVisible()
  p.off("request", count)
  assert.equal(reads, 1)
  // A restore signal racing a 429 must not bypass the coordinated cooldown.
  await p.evaluate(() => {
    const original = window.fetch
    window.fetch = async (...args) => {
      if (!String(args[0]).includes("/analytics?")) return original(...args)
      window.fetch = original
      window.dispatchEvent(new Event("pageshow"))
      return new Response(null, { status: 429, headers: { "Retry-After": "1" } })
    }
  })
  await p.getByRole("button", { name: "Refresh", exact: true }).click()
  await expect(p.getByText(/Report busy/)).toBeVisible()
  await expect(report).toBeVisible()
  await expect(filter).toBeDisabled()
  await expect(filter).toBeEnabled()
  const replaced = p.waitForResponse((r) => r.url().includes("/analytics?") && r.ok())
  await p.getByRole("button", { name: "Refresh", exact: true }).click()
  await replaced
  await expect(report).toBeVisible()
  await expect(filter).toBeEnabled()
  await expect(p.getByRole("button", { name: "Refresh", exact: true })).toBeEnabled()
  let unblock, arrived
  const hold = new Promise((resolve) => {
    unblock = resolve
  })
  const started = new Promise((resolve) => {
    arrived = resolve
  })
  await p.route(
    endpoint + "?period=week",
    async (route) => {
      const delayed = await route.fetch()
      arrived()
      await hold
      await route.fulfill({ response: delayed }).catch(() => {})
    },
    { times: 1 }
  )
  await filter.selectOption("week")
  await started
  await custom(29, 0)
  unblock()
  await expect(report).toContainText(cash(expected))
  await p.locator("header select").selectOption("fr")
  await expect(report).toContainText("Encaissements membres")
  await expect(report.getByRole("meter", { name: "Argent Olive" })).toBeVisible()
  await shot("15-french")
  await p.locator("header select").selectOption("ar")
  await expect(report.getByRole("meter", { name: "الزيتون الفضي" })).toBeVisible()
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl")
  await shot("16-arabic")
  await p.emulateMedia({ colorScheme: "dark" })
  await expect(p.locator("html")).toHaveClass(/dark/)
  await shot("15-dark")
  await p.locator("header select").selectOption("en")
  await filter.focus()
  await p.keyboard.press("Tab")
  await shot("19-keyboard")
  await p.locator("html").evaluate((el) => (el.style.fontSize = "200%"))
  await shot("16-zoom")
  await p.locator("html").evaluate((el) => (el.style.fontSize = ""))
  await p.emulateMedia({ colorScheme: "light" })
  await p.reload()
  await p.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(filter).toHaveValue("custom")
  await expect(report).toContainText(cash(expected))
  await p.setViewportSize({ width: 320, height: 844 })
  await shot("11-en-320")
  await p.locator("header select").selectOption("fr")
  await expect(report).toContainText("Encaissements membres")
  await shot("12-fr-320")
  await p.locator("header select").selectOption("en")
  await done()
  const mobile = await open(390, 844, "mobile")
  for (const lang of ["en", "fr", "ar"]) {
    await mobile.p.locator("header select").selectOption(lang)
    await mobile.p.setViewportSize({ width: 320, height: 844 })
    const nav = mobile.p
      .locator("nav")
      .filter({ has: mobile.p.locator("button[aria-current=page]") })
      .last()
    await expect(nav.locator("button")).toHaveCount(6)
    for (const [width, height] of [
      [360, 800],
      [375, 844],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1024, 768],
      [1440, 900],
      [844, 390],
      [320, 844],
    ]) {
      await mobile.p.setViewportSize({ width, height })
      assert.ok(
        await mobile.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        lang + " " + width
      )
    }
    assert.ok(
      await nav
        .locator("button")
        .evaluateAll((nodes) =>
          nodes.every((el) => el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight >= 44)
        )
    )
    await shot("14-navigation-" + lang, mobile.p)
    const jumps = mobile.p.locator("[data-report] nav")
    await see(jumps)
    await shot("14-links-" + lang, mobile.p)
    await see(nav)
  }
  await expect(mobile.p.locator("html")).toHaveAttribute("dir", "rtl")
  for (const [width, height] of [
    [320, 844],
    [360, 800],
    [375, 844],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [844, 390],
  ]) {
    await mobile.p.setViewportSize({ width, height })
    await shot("13-ar-" + width, mobile.p)
  }
  await mobile.p.setViewportSize({ width: 390, height: 844 })
  await mobile.p
    .locator("select")
    .filter({ has: mobile.p.locator("option[value=month]") })
    .selectOption("all")
  await expect(mobile.p.locator("[data-report]")).toBeVisible()
  await shot("20-all-time", mobile.p)
  await see(mobile.p.locator("[data-report] h2").first())
  await shot("20-mobile-chart", mobile.p)
  await mobile.p.locator("[data-selected]").nth(3).tap()
  await expect(mobile.p.locator("input[type=range]")).toHaveValue("3")
  await shot("20-touch", mobile.p)
  const jump = mobile.p.locator("[data-report] nav button").last()
  await jump.tap()
  await expect(mobile.p.locator("#report-campaigns")).toBeFocused()
  await shot("20-campaign-jump", mobile.p)
  await mobile.p.context().clearCookies()
  await mobile.p
    .locator("select")
    .filter({ has: mobile.p.locator("option[value=month]") })
    .selectOption("today")
  await expect(mobile.p.getByRole("button", { name: "إعادة التحميل" })).toBeVisible()
  await expect(mobile.p.locator("[data-report]")).toHaveCount(0)
  await mobile.done()
  console.log("PASS M08 dashboard")
}
