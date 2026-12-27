import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import { expect } from "@playwright/test"
import { sale } from "../integration/loyalty.mjs"

export async function explore({ browser, staff, pool, base, id }) {
  const dir = process.env.M08_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const q = (query, args) => pool.query(query, args)
  const now = Date.now()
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
    insert into tier_versions(id,policy,rank,threshold,bps) select 'winter'||rank,'winter',rank,threshold,bps from tier_versions where policy='initial';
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
    await p.goto(base + "/admin/club")
    await p.getByRole("button", { name: "Overview", exact: true }).click()
    await expect(p.locator("[data-report]")).toBeVisible({ timeout: 25000 })
    return { p, done }
  }
  const { p, done } = await open(1440, 900, "owner")
  const report = p.locator("[data-report]")
  const endpoint = base + "/api/admin/club/analytics"
  const response = await p.request.get(endpoint + "?period=month")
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
  const cash = (n) => (n / 1000).toLocaleString("en-TN", { minimumFractionDigits: 3 }) + " TND"
  await expect(report).toContainText(cash(expected))
  await shot("01-overview")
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
  await select("today")
  await expect(report).toContainText("8.200 TND")
  await shot("12-today")
  const history = await (await p.request.get(base + "/api/admin/history?period=today")).json()
  assert.equal(
    history.sessions.reduce((v, r) => v + r.collected, 0),
    8200
  )
  await p.goto(base + "/admin/history")
  await expect(p.locator("[data-visit]").first()).toBeVisible({ timeout: 20000 })
  await shot("12-history")
  await p.goto(base + "/admin/club")
  await p.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(filter).toHaveValue("today")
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
  await select("month")
  unblock()
  await expect(report).toContainText(cash(expected))
  await p.locator("header select").selectOption("fr")
  await expect(report).toContainText("Encaissements membres")
  await shot("15-french")
  await p.locator("header select").selectOption("ar")
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl")
  await shot("16-arabic")
  await p.emulateMedia({ colorScheme: "dark" })
  await expect(p.locator("html")).toHaveClass(/dark/)
  await shot("17-dark")
  await p.locator("header select").selectOption("en")
  await filter.focus()
  await p.keyboard.press("Tab")
  await shot("19-keyboard")
  await p.locator("html").evaluate((el) => (el.style.fontSize = "200%"))
  await shot("19-zoom")
  await p.locator("html").evaluate((el) => (el.style.fontSize = ""))
  await p.emulateMedia({ colorScheme: "light" })
  await p.reload()
  await p.getByRole("button", { name: "Overview", exact: true }).click()
  await expect(filter).toHaveValue("month")
  await expect(report).toContainText(cash(expected))
  await p.setViewportSize({ width: 320, height: 844 })
  await shot("18-en-320")
  await p.locator("header select").selectOption("fr")
  await expect(report).toContainText("Encaissements membres")
  await shot("18-fr-320")
  await p.locator("header select").selectOption("en")
  await done()
  const mobile = await open(390, 844, "mobile")
  await mobile.p.locator("header select").selectOption("ar")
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
    await shot("18-ar-" + width, mobile.p)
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
