import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import assert from "node:assert/strict"

export async function reviewRewards(browser, base, pool, staff) {
  const dir = process.env.REWARD_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const url = base + "/admin/club?section=rewards&source=review"
  let p
  const btn = (name, root = p) => root.getByRole("button", { name, exact: true })
  const click = async (name, root) => btn(name, root).click()
  const form = () => p.locator("form[data-edit=reward]")
  const input = (k) =>
    form()
      .locator("[name=" + k + "]")
      .first()
  const card = (name) => p.locator("main article").filter({ hasText: name }).first()
  const dialog = () => p.getByRole("dialog")
  const wait = () => (dir ? p.waitForTimeout(1900) : Promise.resolve())
  async function shot(name, target, fullPage = false) {
    if (target)
      await target.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
    await p.evaluate(() => document.fonts.ready)
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1)
    if (dir) await p.screenshot({ path: dir + "/" + name + ".png", animations: "disabled", fullPage })
    console.log(name)
    await wait()
  }
  async function start(width = 1440, height = 1000) {
    const viewport = { width, height }
    const c = await browser.newContext({
      viewport,
      locale: "en",
      reducedMotion: "reduce",
      hasTouch: width < 500,
      recordVideo: dir ? { dir, size: viewport } : undefined,
    })
    await c.addCookies(staff)
    p = await c.newPage()
    await p.goto(url)
    await btn("Create reward").waitFor()
  }
  async function end(name) {
    const v = p.video()
    await p.context().close()
    if (v) {
      await v.saveAs(dir + "/" + name + ".webm")
      await v.delete()
    }
  }
  const submit = () => form().locator("button[type=submit]").click()
  const kind = (k) =>
    form()
      .locator("[name=kind][value=" + k + "]")
      .check()
  const saved = async () => {
    await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
    await btn("Create reward").waitFor()
  }
  const action = async (name, key) => {
    await card(name).locator("[data-actions]").click()
    await click(key, card(name))
  }
  async function translate(en, fr, ar) {
    for (const [k, v, label] of [
      ["en", en, /English/],
      ["fr", fr, /Français/],
      ["ar", ar, /العربية/],
    ]) {
      await form().getByRole("button", { name: label }).click()
      await input("name" + k).fill(v)
    }
    await form()
      .getByRole("button", { name: /English/ })
      .click()
  }
  await start()
  await shot("04-empty")
  await shot("05-presets", p.getByText("Quick start"))
  await click("10%")
  await expect(input("value")).toHaveValue("10")
  await shot("10-types")
  await submit()
  await shot("25-validation", form().getByRole("alert"))
  await translate("Lunch special", "Déjeuner gourmand", "عرض الغداء")
  await input("descriptionen").fill("Enjoy a little more at lunch.")
  await input("value").fill("15")
  await shot("11-percentage", input("value"))
  await shot("22-translations", input("nameen"))
  await form().locator("summary").click()
  await form().getByLabel("Minimum bill").check()
  await input("minimum").fill("30")
  await shot("19-minimum", input("minimum"))
  await form().getByLabel("Maximum discount").check()
  await input("maximum").fill("10")
  await shot("20-cap", input("maximum"))
  await expect(p.locator("#wallet-preview")).toContainText("7.500 TND")
  await expect(p.locator("#wallet-preview")).toContainText("42.500 TND")
  await shot("23-preview", p.locator("#wallet-preview"))
  await p.getByLabel("Sample bill").fill("100")
  await expect(p.locator("#wallet-preview")).toContainText("90 TND")
  await shot("24-savings")
  await submit()
  await saved()
  await p.evaluate(() => scrollTo(0, 0))
  await shot("26-created")
  await end("02-percentage")
  await start()
  await click("Create reward")
  await kind("dish")
  await input("target").check()
  await translate("On the house", "Plat offert", "طبق مجاني")
  await shot("13-dish", input("target"))
  await form().getByLabel("Search the menu").fill("Shak")
  await shot("16-dish-search", input("target"))
  await form().locator("summary").click()
  await shot("18-conditions", form().locator("summary"))
  await form().getByLabel("Include extras").check()
  await shot("21-extras", form().getByLabel("Include extras"))
  await submit()
  await saved()
  await click("Create reward")
  await kind("category")
  await input("target").check()
  await translate("Choose a favorite", "Votre choix", "اختر طبقك")
  await shot("14-category", input("target"))
  const category = await input("target").locator("..").locator("bdi").innerText()
  await form().getByLabel("Search the menu").fill(category.slice(0, 3))
  await shot("17-category-search", input("target"))
  await submit()
  await saved()
  await end("03-menu")
  await start()
  await click("Create reward")
  await kind("choice")
  await translate("Chef’s invitation", "Invitation du chef", "دعوة الشيف")
  await shot("15-choice", form())
  await submit()
  await saved()
  await click("Create reward")
  await kind("fixed")
  await input("value").fill("5")
  await translate("Welcome voucher", "Bon de bienvenue", "قسيمة ترحيب")
  await shot("12-voucher", input("value"))
  await submit()
  await saved()
  await p.evaluate(() => scrollTo(0, 0))
  await shot("03-library")
  const find = p.getByLabel("Search rewards")
  await find.fill("Lunch")
  await shot("06-search")
  await find.fill("")
  await p.getByRole("combobox", { name: "Reward type", exact: true }).selectOption("fixed")
  await shot("07-filtered")
  await click("Clear filters")
  await card("Welcome voucher").locator("[data-actions]").click()
  await shot("09-actions", card("Welcome voucher"))
  await p.keyboard.press("Escape")
  await click("View details", card("Welcome voucher"))
  await shot("27-details")
  await click("Back to library")
  await end("01-library")
  await start()
  await click("Set up birthday rewards")
  await click("Choose reward")
  await dialog().getByRole("button", { name: /Welcome voucher/ }).click()
  await p.getByText("Birthday only", { exact: true }).click()
  await click("Review changes")
  await expect(dialog()).toContainText("Welcome voucher")
  await click("Publish changes", dialog())
  await saved()
  await click("View details", card("Welcome voucher"))
  await shot("28-usage")
  await click("Edit")
  await input("value").fill("7")
  await shot("29-edit", input("value"))
  await submit()
  await shot("30-impact", dialog())
  await click("Save changes", dialog())
  await saved()
  await expect(card("Welcome voucher")).toContainText("earlier terms")
  await action("Welcome voucher", "Duplicate")
  await expect(input("nameen")).toHaveValue("Welcome voucher · Copy")
  await shot("31-duplicate", input("nameen"))
  await input("nameen").fill("Independent copy")
  await click("Cancel")
  await shot("39-discard", dialog())
  await click("Discard changes", dialog())
  await expect(card("Independent copy")).toHaveCount(0)
  await action("Lunch special", "Archive reward")
  await shot("32-archive", dialog())
  await click("Archive reward", dialog())
  await saved()
  await p.getByRole("combobox", { name: "Reward status", exact: true }).selectOption("archived")
  await shot("08-archived")
  await action("Lunch special", "Restore reward")
  await submit()
  await shot("33-restore", dialog())
  await click("Restore reward", dialog())
  await saved()
  await expect(card("Lunch special")).toContainText("Active")
  await end("04-lifecycle")
  const {
    rows: [member],
  } = await pool.query("select id from members where email='club@example.org'")
  const {
    rows: [version],
  } = await pool.query(
    "select id from reward_versions where labels->>'en'='Lunch special' order by version desc limit 1"
  )
  await pool.query(
    `select issue_gift($1,$2,'manual','sample-'||i,clock_timestamp()-i*interval '2 days','Africa/Tunis') from generate_series(1,23)i`,
    [member.id, version.id]
  )
  await start()
  await click("Issuance history")
  await p.locator("tbody").waitFor()
  await shot("34-history")
  await click("Next")
  await expect(p.locator("tbody tr")).toHaveCount(3)
  await click("Previous")
  await p.locator("select[name=state]").selectOption("expired")
  await p.locator("[name=q]").fill("Olive")
  await shot("35-filters")
  await p.locator("[name=q]").fill("")
  await click("Apply filters")
  await expect(p.locator("tbody")).toContainText("Expired")
  await shot("37-expired")
  await click("Library")
  await click("Loyalty")
  await p.locator("form[data-edit]").first().waitFor()
  await click("Rewards")
  await btn("Create reward").waitFor()
  await click("Settings")
  await p.locator("[name=brand]").waitFor()
  await p.goBack()
  await action("Lunch special", "Edit")
  await input("nameen").fill("Do not discard")
  for (const direction of ["goBack", "goForward"]) {
    p.once("dialog", (d) => d.dismiss())
    await p[direction]()
    await expect(p).toHaveURL(/section=rewards/)
    await expect(input("nameen")).toHaveValue("Do not discard")
  }
  p.once("dialog", (d) => d.accept())
  await p.goForward()
  await p.locator("[name=brand]").waitFor()
  await p.goBack()
  await btn("Create reward").waitFor()
  await btn("Create reward").focus()
  await shot("51-keyboard")
  await p.keyboard.press("Enter")
  await form().waitFor()
  await form().getByRole("textbox").first().focus()
  await p.keyboard.press("Escape")
  await expect(form()).toHaveCount(0)
  await click("Settings")
  await p.locator("[name=brand]").waitFor()
  const hold = Promise.withResolvers()
  await p.route(
    "**/api/admin/club",
    async (r) => {
      await hold.promise
      await r.fulfill({ status: 503, json: {} })
    },
    { times: 1 }
  )
  await click("Rewards")
  await p.locator("main p[role=status]").filter({ hasText: "Loading" }).first().waitFor()
  await shot("40-loading")
  hold.resolve()
  await btn("Reload").waitFor()
  await shot("41-unavailable")
  await click("Reload")
  await btn("Create reward").waitFor()
  await shot("41b-retry")
  await p.route(
    "**/api/admin/catalog",
    async (r) => {
      const res = await r.fetch()
      const json = await res.json()
      json.items = []
      await r.fulfill({ json })
    },
    { times: 1 }
  )
  await p.goto(url)
  await click("Create reward")
  await kind("dish")
  await p.getByText(/No available items/).waitFor()
  await shot("42-empty-menu", form())
  await end("07-history")
  await start()
  await p.route(
    "**/api/admin/catalog",
    async (route) => {
      const res = await route.fetch()
      const json = await res.json()
      const item = json.items[0]
      json.items = Array.from({ length: 100 }, (_, i) => ({
        ...item,
        id: "item-" + i,
        image: null,
        name: { ...item.name, en: "Seasonal lunch " + i },
      }))
      await route.fulfill({ json })
    },
    { times: 1 }
  )
  await p.goto(url)
  await click("Create reward")
  await kind("dish")
  await form().getByLabel("Search the menu").fill("lunch 99")
  await expect(form().locator("[name=target]")).toHaveCount(1)
  await input("target").check()
  await input("nameen").fill("A very long seasonal lunch invitation for the restaurant guests")
  await p.locator("html").evaluate((el) => (el.style.zoom = "150%"))
  await shot("42b-large-menu", input("target"))
  await end("09-catalog")
  await pool.query(
    "update reward_targets set retired=true where reward in (select id from reward_versions where kind='dish')"
  )
  await start()
  await expect(card("On the house")).toContainText("Unavailable")
  await shot("43-retired", card("On the house"))
  await p.locator("header select").selectOption("fr")
  await btn("Créer une récompense").waitFor()
  await shot("44-french")
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await p.setViewportSize({ width, height: width < 500 ? 800 : 960 })
    await shot(
      { 320: "49-small", 390: "48-mobile", 768: "47-tablet", 1920: "50-wide" }[width] ||
        "width-" + width
    )
  }
  await end("08-sizes")
  await start(390, 844)
  await p.locator("header select").selectOption("ar")
  await p.locator("html[dir=rtl]").waitFor()
  await btn("إنشاء مكافأة").waitFor()
  await shot("45-arabic")
  await p.emulateMedia({ colorScheme: "dark" })
  await p.locator("html.dark").waitFor()
  await shot("46-dark")
  await click("إنشاء مكافأة")
  await kind("percent")
  await input("value").fill("15")
  await input("namear").fill("خصم على الغداء")
  await shot("46b-editor", input("namear"))
  await shot("46c-preview", p.locator("#wallet-preview"))
  await p.setViewportSize({ width: 320, height: 540 })
  await shot("49b-creator", input("value"))
  await end("06-mobile")
  assert.equal((await pool.query("select from reward_definitions")).rowCount, 5)
}
