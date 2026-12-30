import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { sale } from "../integration/loyalty.mjs"

async function seedOffers(pool) {
  const {
    rows: [{ payload }],
  } = await pool.query("select payload from restaurant_catalogs where id=1")
  const dish = JSON.parse(payload).items[0]
  for (const [kind, price, target, en, fr, ar] of [
    ["fixed", 5000, null, "House voucher", "Bon maison", "قسيمة المطعم"],
    ["percent", 1250, null, "Weekend treat", "Offre week-end", "عرض نهاية الأسبوع"],
    ["dish", null, dish.id, "Breakfast gift", "Petit-déjeuner offert", "هدية الإفطار"],
    ["category", null, dish.category, "Morning menu", "Menu du matin", "قائمة الصباح"],
    ["choice", null, null, "Chef’s invitation", "Invitation du chef", "دعوة الشيف"],
  ]) {
    await pool.query("insert into reward_definitions values($1,true)", [kind])
    await pool.query(
      "insert into reward_versions(id,definition,version,kind,value,target,labels,days,maximum) values($1,$1,1,$1,$2,$3,$4,30,case when $1='fixed' then null else 5000 end)",
      [kind, price, target, { en, fr, ar }]
    )
  }
}

export async function designer(browser, base, pool, staff, cookie) {
  const dir = process.env.LOYALTY_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const member = (await pool.query("select id from members where email='club@example.org'")).rows[0].id
  const settle = (id, price, days) =>
    pool.query(sale(id, price, new Date(Date.now() - days * 86400000).toISOString(), { member }))
  for (let i = 0; i < 14; i++) await settle("day" + i, 5000, 26 - i)
  const count = async (origin) =>
    Number(
      (
        await pool.query("select count(*) n from issued_rewards where member_id=$1 and origin=$2", [
          member,
          origin,
        ])
      ).rows[0].n
    )
  assert.equal(await count("stamp"), 0)
  assert.equal(await count("points"), 1)
  let p
  async function start(program, width = 1440, height = 1000, memberView = false) {
    const viewport = { width, height }
    const context = await browser.newContext({
      viewport,
      locale: "en",
      recordVideo: dir ? { dir, size: viewport } : undefined,
    })
    if (program) await context.addCookies(staff)
    if (memberView) await context.addCookies([cookie])
    p = await context.newPage()
    p.setDefaultTimeout(20000)
    p.on("pageerror", (e) => console.log("page", e.message.slice(0, 100)))
    await p.goto(base + (program ? "/admin/club?section=loyalty&program=" + program : "/club"))
    if (program) await field("sample").waitFor()
    else
      await p
        .locator(memberView ? "[data-club-profile]" : "main h1")
        .first()
        .waitFor()
  }
  async function end(name) {
    const video = p.video()
    await p.context().close()
    if (video) {
      await video.saveAs(dir + "/" + name + ".webm")
      await video.delete()
    }
  }
  const field = (name) => p.locator("[name=" + name + "]").first()
  const button = (name, root = p) => root.getByRole("button", { name, exact: true }).first()
  const click = async (name, root) => button(name, root).click()
  const dialog = () => p.getByRole("dialog")
  const shot = async (name, focus) => {
    if (focus) await focus.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
    await p.evaluate(() => document.fonts.ready)
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1)
    console.log("Designer", name)
    if (dir) {
      await p.waitForTimeout(300)
      await p.screenshot({ path: dir + "/" + name + ".png", fullPage: !focus, animations: "disabled" })
      await p.waitForTimeout(500)
    }
  }
  const publish = async () => {
    const request = p.waitForResponse(
      (r) => r.url().endsWith("/api/admin/club") && r.request().postDataJSON()?.action !== "read"
    )
    await dialog()
      .getByRole("button", { name: /Publish changes/ })
      .click()
    assert.equal((await request).status(), 200)
    await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
    await field("sample").waitFor()
  }
  const review = async () => {
    await click("Review changes")
    await dialog().waitFor()
  }
  const choose = async (name) => {
    await click((await button("Change reward").count()) ? "Change reward" : "Choose reward")
    await dialog().getByRole("button", { name }).click()
  }
  async function prepareReward() {
    await click("Add milestone")
    await field("threshold").fill("600")
    await shot("29-new")
    await click("Choose reward")
    await shot("30-picker", dialog())
    await click("Create new reward", dialog())
    const form = p.locator('[data-edit="reward"]')
    await field("kind").waitFor({ state: "attached" })
    await p.locator("[name=kind][value=fixed]").check()
    await field("value").fill("7")
    for (const [lang, label, name] of [
      ["en", /English/, "Club seven"],
      ["fr", /Français/, "Sept dinars"],
      ["ar", /العربية/, "سبعة دنانير"],
    ]) {
      await form.getByRole("button", { name: label }).click()
      await field("name" + lang).fill(name)
    }
    await shot("31-create")
    return form
  }
  if (process.argv.includes("--refresh-cases")) {
    for (const scenario of ["newer", "expired", "unmount"]) {
      await start("points")
      const form = await prepareReward()
      let writes = 0
      await p.route("**/api/admin/club", async (route) => {
        const action = route.request().postDataJSON().action
        if (action === "reward") writes++
        if (action !== "read") return route.continue()
        if (scenario === "expired") return route.fulfill({ status: 401 })
        if (scenario === "unmount") return
        await pool.query("update club_settings set revision=revision+1")
        return route.continue()
      })
      await form.locator("[type=submit]").click()
      if (scenario === "expired") {
        await expect(p.getByRole("alert").filter({ hasText: "Session expired" })).toBeVisible()
        await expect(field("threshold")).toHaveCount(0)
      } else if (scenario === "newer") {
        await expect(p.getByText(/Club changed/)).toBeVisible()
        await expect(field("threshold")).toHaveValue("600")
        await expect(button("Review changes")).toBeDisabled()
      } else {
        await expect(p.getByText(/Reward created. Refreshing/)).toBeVisible()
      }
      await end(scenario)
      assert.equal(writes, 1)
    }
    console.log("PASS committed creation with newer revision, expired session and page closure")
    return
  }
  await start()
  await shot("44-default")
  await end("00-original-offer")
  await start("points")
  await click("Edit")
  await field("threshold").fill("1000")
  await click("Add to draft")
  await expect(field("threshold")).toBeFocused()
  await shot("A22-duplicate", field("threshold"))
  await field("threshold").fill("750")
  await click("Add to draft")
  await review()
  await shot("A07-raised", dialog())
  await publish()
  await end("A01-threshold")
  await start(null, 1280, 900, true)
  const profile = async () => {
    const response = await p.request.get(base + "/api/club/session")
    assert.match(response.headers()["cache-control"], /no-store/)
    return (await response.json()).member.progress
  }
  const balance = await profile()
  assert.equal(balance.points, 600)
  assert.equal(balance.upcoming.threshold, 1000)
  assert.equal(balance.upcoming.milestone, undefined)
  await expect(p.locator("main dl")).toContainText(["400 Points"])
  await shot("A08-obtainable", p.getByText("400 Points", { exact: true }).first())
  await end("A02-member")
  await start("points")
  await click("Edit")
  await field("threshold").fill("500")
  await click("Add to draft")
  await review()
  await publish()
  await end("A03-revert-target")
  for (let i = 14; i < 22; i++) await settle("day" + i, 5000, 26 - i)
  await start("stamps")
  await shot("02-navigation")
  await shot("03-designer")
  await click("Choose reward")
  await shot("56-empty", dialog())
  await p.keyboard.press("Escape")
  await seedOffers(pool)
  await p.reload()
  await field("goal").waitFor()
  await field("goal").focus()
  await shot("66-focus")
  await shot("04-stepper")
  for (const n of [3, 5, 8, 10, 12, 20, 50, 100]) {
    await field("goal").fill(String(n))
    await expect(p.locator("[data-stamps] span")).toHaveCount(n > 24 ? 0 : n)
    await shot("05-goal-" + n)
  }
  await click("10")
  for (const i of [0, 4, 10]) {
    await field("visits").fill(String(i))
    await expect(p.locator("[data-earned]")).toHaveCount(i)
    await shot("10-progress-" + i)
  }
  await shot("13-pending")
  await click("Choose reward")
  await shot("14-library", dialog())
  await p.keyboard.press("Escape")
  for (const [i, name] of [
    /Weekend treat/,
    /Breakfast gift/,
    /Morning menu/,
    /Chef’s invitation/,
    /House voucher/,
  ].entries()) {
    await choose(name)
    await shot("15-prize-" + i)
  }
  await p.getByRole("switch", { name: "Require a minimum bill" }).click()
  await field("minimum").fill("15")
  await shot("20-minimum")
  await p.getByRole("switch", { name: "Custom daily limit" }).click()
  await field("daily").fill("12")
  await expect(field("daily")).toHaveValue("12")
  await shot("21-daily")
  await field("goal").fill("8")
  await review()
  await expect(dialog()).toContainText("Completed cards that will receive a reward · 2")
  await shot("23-impact", dialog())
  await click("Cancel", dialog())
  await end("01-stamp-designer")
  await start("stamps")
  await click("8")
  await choose(/House voucher/)
  await review()
  await shot("23-confirm", dialog())
  await publish()
  assert.equal(await count("stamp"), 2)
  await shot("24-fulfilled")
  await end("02-publish-stamps")
  await start()
  await expect(p.locator("main")).toContainText("Collect 8 stamps")
  await shot("45-new-stamps")
  await end("03-customer-stamps")
  await start("points")
  await shot("25-points")
  await shot("58-english", field("welcome"))
  for (const [k, n] of [0, 20, 50, 100, 150].entries()) {
    await field("sample").fill(String(n))
    await expect(p.locator("aside strong").last()).toHaveText(String(250 + n * 5))
    await shot("38-spend-" + k)
  }
  await field("welcome").fill("300")
  await shot("26-bonus")
  await field("rate").fill("10")
  await shot("27-rate")
  await field("rate").fill("1001")
  await click("Review changes")
  await expect(p.getByRole("alert").last()).toBeVisible()
  await shot("55-validation")
  await end("04-simulation")
  await start("points")
  await shot("28-timeline")
  const form = await prepareReward()
  let writes = 0,
    reads = 0
  await p.route("**/api/admin/club", async (route) => {
    const action = route.request().postDataJSON().action
    if (action === "reward") writes++
    if (writes && action === "read") {
      reads++
      if (reads === 1) return // Simulate a stalled read until the application cancels it.
      if (reads === 2) return route.abort()
      if (reads === 3) return route.fulfill({ status: 503 })
      if (reads === 4) return route.fulfill({ json: {} })
      if (reads === 5) {
        const response = await route.fetch()
        const json = await response.json()
        json.config.revision = "0"
        return route.fulfill({ json })
      }
    }
    return route.continue()
  })
  await form.locator("[type=submit]").click()
  await expect(p.getByText(/Reward created. Refreshing/)).toBeVisible()
  await shot("A04-delayed", p.getByText(/Reward created. Refreshing/))
  const retry = button("Refresh list")
  await expect(retry).toBeEnabled({ timeout: 25000 })
  await shot("A04-retry", retry)
  for (let i = 0; i < 5; i++) await retry.click()
  await expect(retry).toHaveCount(0)
  assert.equal(writes, 1)
  assert.equal(reads, 6)
  await shot("A05-recovered", field("threshold"))
  await expect(field("threshold")).toHaveValue("600")
  await shot("31-return")
  await choose(/Club seven/)
  await click("Add to draft")
  await field("welcome").fill("300")
  await field("rate").fill("10")
  await shot("41-custom")
  await review()
  await expect(dialog()).toContainText("1 customer already qualifies")
  assert.ok(await dialog().evaluate((el) => el.scrollHeight <= el.clientHeight + 1))
  await shot("35-eligibility", dialog())
  await p.setViewportSize({ width: 320, height: 620 })
  assert.ok(await dialog().evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await shot("A24-narrow", dialog().getByRole("radio").last())
  await p.setViewportSize({ width: 1440, height: 1000 })
  await dialog().getByRole("radio").first().check()
  await shot("36-include", dialog())
  await publish()
  assert.equal(await count("points"), 2)
  await shot("36-awarded")
  await end("05-create-and-grant")
  await start()
  await expect(p.getByText("Start with 300 points.")).toBeVisible()
  await expect(p.locator("main")).toContainText("10 points for every 1 TND")
  await shot("46-customer")
  await shot("47-welcome", p.getByText("Start with 300 points."))
  await p.getByText("When do I earn rewards?").click()
  await shot("48-details", p.getByText("When do I earn rewards?"))
  await end("06-customer-points")
  await start("points")
  await click("Add milestone")
  await field("threshold").fill("700")
  await choose(/Weekend treat/)
  await click("Add to draft")
  await review()
  await dialog().getByRole("radio").last().check()
  await shot("37-future", dialog())
  await publish()
  await settle("futurepay", 2000, 2)
  assert.equal(await count("points"), 2)
  await click("Edit")
  await shot("32-edit", field("threshold"))
  await click("Add to draft")
  await click("Archive")
  await shot("33-archive")
  await review()
  await publish()
  await click("Restore")
  await shot("34-restore", field("threshold"))
  await click("Add to draft")
  await review()
  await publish()
  assert.equal(await count("points"), 2)
  await end("07-future-and-archive")
  await pool.query("update reward_definitions set enabled=false where id='percent'")
  await start("points")
  const warning = p.getByText(/No new rewards will/).first()
  await shot("A01-archived", warning)
  await field("welcome").fill("301")
  await review()
  await publish()
  await field("rate").fill("11")
  await review()
  await publish()
  await expect(field("rate")).toHaveValue("11")
  await shot("A02-rate", field("rate"))
  await warning.locator("..").getByRole("button", { name: "Edit" }).click()
  await field("threshold").fill("701")
  await click("Add to draft")
  await expect(p.getByRole("alert").first()).toContainText("unavailable")
  await shot("A03-blocked", field("threshold"))
  await click("Change reward")
  await expect(dialog().getByText(/Weekend treat/)).toHaveCount(0)
  await end("A04-withdrawal")
  await pool.query("update reward_definitions set enabled=true where id='percent'")
  await start("points")
  await expect(p.getByText(/No new rewards will/)).toHaveCount(0)
  await field("rate").fill("10")
  await field("welcome").fill("300")
  await review()
  await publish()
  await shot("A12-restored", field("rate"))
  await end("A05-restore")
  await start()
  for (const [language, expected] of [
    ["en", "12.5%"],
    ["fr", "12,5 %"],
    ["ar", "12.5%"],
  ]) {
    await p.context().addCookies([{ name: "clickmenu-language", value: language, url: base }])
    await p.reload()
    const prize = p.getByText(expected, { exact: false }).first()
    await expect(prize).toBeVisible()
    await shot("A18-percent-" + language, prize)
  }
  await end("A06-caps")
  await start("points", 390, 844)
  await field("rate").fill("17")
  await button("Preview").focus()
  await p.keyboard.press("Enter")
  await expect(p.locator("#loyalty-preview")).toBeFocused()
  await expect(field("sample")).toBeInViewport()
  await field("sample").fill("25")
  await shot("A27-mobile", field("sample"))
  await p.keyboard.press("Escape")
  await expect(button("Preview")).toBeFocused()
  await expect(field("rate")).toHaveValue("17")
  await shot("A28-return", field("rate"))
  await p.locator("header select").selectOption("ar")
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await expect(p.locator("html")).toHaveClass(/dark/)
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await p.setViewportSize({ width, height: width === 768 ? 460 : 900 })
    if (width === 320) {
      await click("معاينة")
      await expect(field("sample")).toBeInViewport()
      await shot("A29-mobile-rtl", field("sample"))
      await click("العودة إلى التحرير")
      await expect(field("rate")).toHaveValue("17")
    }
    await shot("60-ar-" + width)
  }
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.locator("header select").selectOption("fr")
  await shot("59-french")
  await p.evaluate(() => {
    document.documentElement.style.zoom = "1.5"
  })
  await shot("67-zoom")
  await end("08-responsive")
  await start("stamps", 320, 665)
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await shot("61-stamp-dark")
  await p.setViewportSize({ width: 768, height: 850 })
  await shot("62-tablet")
  await p.setViewportSize({ width: 390, height: 845 })
  await shot("63-mobile")
  await p.locator("header select").selectOption("ar")
  await p.setViewportSize({ width: 320, height: 600 })
  await shot("64-small")
  await p.setViewportSize({ width: 1920, height: 960 })
  await shot("65-wide")
  await end("08b-stamp-layout")
  await start(null, 1280, 920, true)
  await expect(p.locator("main")).toContainText("820")
  await shot("49-wallet")
  await shot("50-historical", p.locator("[data-wallet]"))
  await shot("51-balance", p.getByText("820", { exact: true }).first())
  await settle("lastpay", 20000, 1)
  await p.reload()
  await expect(p.locator("main")).toContainText("1020")
  assert.equal((await profile()).upcoming, null)
  await shot("A09-complete", p.getByText(/No further rewards/))
  await shot("68-payment")
  await shot("69-earned", p.locator("[data-wallet]"))
  await pool.query(`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
 select id,id,created_at+1,device_id,'reverse',amount_millimes,'fixture' from payments where id='lastpay'`)
  await p.reload()
  await expect(p.locator("main")).toContainText("820")
  const suspended = await profile()
  assert.equal(suspended.upcoming, null)
  assert.equal(suspended.reactivation.threshold, 1000)
  assert.equal(suspended.reactivation.value, 10000)
  assert.equal(suspended.reactivation.award, undefined)
  await expect(p.locator("main dl")).toContainText(["180 more points to reactivate"])
  await expect(p.getByText(/No further rewards/)).toHaveCount(0)
  await shot("70-reversal")
  await end("09-payment")

  await start("stamps")
  await click("Points")
  await field("rate").waitFor()
  await click("Membership levels")
  await p.goBack()
  await field("welcome").fill("350")
  for (const direction of ["goBack", "goForward"]) {
    p.once("dialog", (dialog) => dialog.dismiss())
    await p[direction]()
    await expect(p).toHaveURL(/program=points/)
    await expect(field("welcome")).toHaveValue("350")
  }
  await shot("53-draft")
  await click("Stamp cards")
  await shot("53-discard", dialog())
  await click("Cancel", dialog())
  await expect(field("welcome")).toHaveValue("350")
  await pool.query("update club_settings set revision=revision+1")
  await click("Review changes")
  await expect(p.getByText(/Club changed/)).toBeVisible()
  await shot("52-stale")
  p.once("dialog", (d) => d.accept())
  await p.reload()
  await field("rate").waitFor()
  await p.getByRole("switch").first().click()
  await shot("42-pause")
  await review()
  let dropped = false
  const attempts = []
  await p.route("**/api/admin/club", async (route) => {
    if (route.request().postDataJSON().action !== "points") return route.continue()
    attempts.push(route.request().headers()["idempotency-key"])
    if (dropped) return route.continue()
    dropped = true
    assert.equal((await route.fetch()).status(), 200)
    await route.abort()
  })
  await click("Publish changes", dialog())
  await button("Retry original request").waitFor()
  await shot("54-recovery")
  await click("Retry original request")
  await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
  assert.equal(attempts.length, 2)
  assert.ok(attempts[0] && attempts[0] === attempts[1])
  await click("Stamp cards")
  await field("goal").waitFor()
  await p.getByRole("switch").first().click()
  await shot("22-stamp-pause")
  await review()
  await publish()
  await end("10-guard-and-replay")
  await start()
  await expect(p.locator("main")).not.toContainText("Start with 300 points")
  await expect(p.locator("[data-stamps]")).toHaveCount(0)
  await shot("43-paused")
  await end("11-paused")
  await pool.query(`insert into reward_versions(id,definition,version,kind,value,days,labels)
    values ('fixed2','fixed',2,'fixed',8000,30,'{"en":"House eight","fr":"Huit","ar":"ثمانية"}')`)
  await start("stamps")
  const toggle = () => p.getByRole("switch").first().click()
  await toggle()
  await review()
  await publish()
  await expect(p.getByText(/House voucher/).first()).toBeVisible()
  await expect(p.getByText(/Original reward terms/).first()).toBeVisible()
  await shot("A10-retained")
  await toggle()
  await review()
  await publish()
  await toggle()
  await choose(/House eight/)
  await review()
  await shot("A11-new-version", dialog())
  await publish()
  await toggle()
  await review()
  await publish()
  await end("A07-resume")
  await pool.query("update reward_definitions set enabled=false where id='fixed'")
  await start("stamps")
  await expect(field("goal")).toHaveValue("8")
  await p.getByRole("switch").first().click()
  await click("Review changes")
  await expect(p.getByRole("alert").last()).toBeVisible()
  await shot("57-withdrawn")
  await click("Change reward")
  await expect(dialog().getByText(/House voucher|House eight/)).toHaveCount(0)
  await end("12-withdrawn")
  console.log("PASS designer, simulation, pending cards, impact, future-only, replay and suspension")
}
