import { expect as base, firefox, webkit } from "@playwright/test"
import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
const expect = base.configure({ timeout: 30000 })
export async function commercial({ browser, baseURL, pool, table, password }) {
  const dir = process.env.M09_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const button = (p, name) =>
    p.getByRole("button", { name, exact: typeof name === "string" })
  async function shot(p, name) {
    console.log(name)
    await p.evaluate(() => document.fonts.ready)
    if (dir)
      await p.screenshot({
        path: dir + "/" + name + ".png",
        animations: "disabled",
      })
    if (
      dir &&
      p.video() &&
      (name.startsWith("ar-") || name.startsWith("mobile-"))
    ) {
      // Reading time only in the optional owner recording.
      await new Promise((resolve) => setTimeout(resolve, 1800))
    }
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - innerWidth
    )
    assert.ok(overflow <= 1, name + " overflowed by " + overflow)
  }
  const page = async (b, width, height, video = false) =>
    b.newPage({
      baseURL,
      viewport: { width, height },
      reducedMotion: "reduce",
      hasTouch: width < 500,
      ...(video && dir && { recordVideo: { dir, size: { width, height } } }),
    })
  const entry = "/t/" + table
  const owner = await page(browser, 390, 844, true)
  await owner.setViewportSize({ width: 360, height: 420 })
  await owner.goto("/admin/login")
  await owner.locator("input[type=password]").focus()
  await shot(owner, "login")
  await owner.locator("input[type=password]").fill(password)
  await owner.keyboard.press("Enter")
  await expect(owner.locator("[data-service-table]")).toBeVisible()
  const role = async () => {
    const p = await page(browser, 1280, 800)
    await p.context().addCookies(await owner.context().cookies())
    return p
  }
  const kitchen = await role(),
    cashier = await role()
  for (const area of [
    "tables",
    "menu",
    "restaurant",
    "club",
    "orders",
    "history",
  ]) {
    await owner.goto("/admin/" + area)
    await expect(owner.locator("header select")).toBeVisible()
    if (area === "tables")
      await expect(owner.locator("[data-service-table]")).toBeVisible()
    if (area === "club")
      await expect(owner.locator("[name=brand]")).toBeVisible()
    await expect(owner.locator("#admin-nav")).toBeAttached()
    await expect(owner.locator("h1").first()).toBeVisible()
    await owner.setViewportSize({ width: 390, height: 844 })
    if (area === "tables") {
      await owner.keyboard.press("Tab")
      await expect(
        owner.getByRole("link", { name: "Skip to main content" })
      ).toBeInViewport()
      await shot(owner, "keyboard-start")
      await expect(
        owner.getByRole("link", { name: "Skip to main content" })
      ).toBeFocused()
      await owner.keyboard.press("Enter")
      await expect(owner.locator("main")).toBeFocused()
    }
    await shot(owner, "mobile-" + area)
    await owner.setViewportSize({ width: 1440, height: 900 })
    if (area === "club") {
      for (const [lang, label] of [
        ["fr", "Aller au contenu principal"],
        ["ar", "انتقل إلى المحتوى الرئيسي"],
        ["en", "Skip to main content"],
      ]) {
        await owner.locator("header select").selectOption(lang)
        await expect(
          owner.locator('a[href="#admin-content"]')
        ).toHaveAccessibleName(label)
      }
    }
    await shot(owner, area)
  }
  for (const engine of [firefox, webkit]) {
    const b = await engine.launch()
    try {
      const p = await page(b, 375, 844)
      await p
        .context()
        .addCookies([{ url: baseURL, name: "clickmenu-language", value: "fr" }])
      await p.goto(entry)
      await expect(p.locator("html")).toHaveAttribute("lang", "fr")
      const add = p.locator("#menu article").first().getByRole("button").last()
      await expect(p.locator("#menu article").first().getByRole("button")).toHaveCount(2)
      await add.press("Enter")
      await expect(p.getByRole("checkbox").first()).toBeVisible()
      await p.keyboard.press("Escape")
      await expect(p.getByRole("dialog")).toHaveCount(0)
      await expect(add).toBeFocused()
      await add.press("Enter")
      await p.getByRole("checkbox").first().check()
      await button(p, /Ajouter/)
        .last()
        .click()
      await button(p, /Voir la commande/).click()
      await expect(p.getByRole("dialog").last()).toContainText("7,400")
      await shot(p, engine.name() + "-fr")
    } finally {
      await b.close()
    }
  }
  const finish = async (page, label) => {
    const video = page.video()
    await page.context().close()
    if (video) {
      await video.saveAs(dir + "/" + label + ".webm")
      await video.delete()
    }
  }
  await finish(owner, "owner-mobile")
  const p = await page(browser, 360, 800, true)
  await p
    .context()
    .addCookies([{ url: baseURL, name: "clickmenu-language", value: "ar" }])
  await p.goto(entry)
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl")
  const add = p.locator("#menu article").first().getByRole("button").last()
  await expect(
    p.locator("#menu article").first().getByRole("button")
  ).toHaveCount(2)
  for (const [width, height] of [
    [320, 844],
    [360, 800],
    [375, 844],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 768],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
    [740, 360],
    [640, 400],
  ]) {
    await p.setViewportSize({ width, height })
    await expect(add).toBeVisible()
    await shot(p, "width-" + width)
  }
  await p.setViewportSize({ width: 360, height: 800 })
  await shot(p, "ar-menu")
  await add.press("Enter")
  await p.getByRole("checkbox").first().check()
  await shot(p, "ar-options")
  await button(p, /أضف إلى الطلب/).click()
  await button(p, /عرض الطلب/).click()
  await shot(p, "ar-cart")
  await button(p, "إرسال طلب داخل المطعم").click()
  await expect(
    p.getByRole("heading", { name: "تم استلام الطلب" })
  ).toBeVisible()
  await shot(p, "ar-receipt")
  await kitchen.goto("/admin/orders")
  for (const action of ["Confirm order", "Start preparing", "Mark as done"]) {
    await button(kitchen, action).press("Enter")
  }
  await expect(button(kitchen, "Mark as done")).toHaveCount(0)
  await p.goto(entry)
  await button(p, "الحساب").click()
  await button(p, "طلب الحساب").click()
  await expect(p.getByText("تم طلب الحساب").first()).toBeVisible()
  await shot(p, "ar-bill")
  await cashier.goto("/admin/tables")
  await cashier.locator("[data-service-table]").press("Enter")
  await button(cashier, "Card").press("Enter")
  await button(cashier, /Record payment and close/).press("Enter")
  await expect(
    p.getByRole("heading", { name: "تم استلام الدفع." })
  ).toBeVisible({ timeout: 35000 })
  await shot(p, "ar-paid")
  assert.deepEqual(
    (await pool.query("select amount_millimes::int as amount from payments"))
      .rows,
    [{ amount: 7400 }]
  )
  await finish(p, "arabic")
  console.log(
    "PASS Arabic customer, independent kitchen, cashier and owner, 7400"
  )
}
