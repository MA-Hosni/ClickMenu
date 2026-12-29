import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { mkdir, readFile } from "node:fs/promises"
import QRCode from "qrcode"

const destination = "https://olive.example/club"
const dir = process.env.CLUB_QR_REVIEW_DIR
const qr = "[data-club-qr] svg"
const button = (page, name) => page.getByRole("button", { name, exact: true })

async function shot(page, label) {
  if (dir) await page.screenshot({ path: dir + "/" + label + ".png", animations: "disabled" })
  // Dwell only for the optional video, never to establish readiness.
  if (page.video()) await page.waitForTimeout(1000)
}

export async function membershipQr(browser, base, pool, password, cookie) {
  if (dir) await mkdir(dir, { recursive: true })
  const route = base + "/admin/club"
  const guest = await browser.newPage()
  await guest.goto(route)
  await expect(guest).toHaveURL(base + "/admin/login")
  await expect(guest.locator(qr)).toHaveCount(0)
  await guest.locator("input[type=password]").fill(password)
  await button(guest, "Sign in").click()
  await expect(guest.locator("#admin-nav")).toBeVisible()
  const staff = await guest.context().cookies()
  await guest.context().close()

  for (const width of [1440, 390]) {
    const viewport = { width, height: width === 390 ? 844 : 940 }
    const context = await browser.newContext({
      viewport,
      hasTouch: width === 390,
      recordVideo: dir ? { dir, size: viewport } : undefined,
    })
    await context.addCookies(staff)
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    const video = page.video()
    const desktop = width === 1440
    await page.goto(base + "/admin/restaurant")
    const club = page.locator('#admin-nav a[href$="/club"]')
    await expect(club).toBeVisible()
    await expect(page.locator("#profile-publicUrl")).toBeVisible()
    await expect(page.locator("[data-ordering-action]")).toBeVisible()
    await shot(page, desktop ? "01-navigation" : "01-mobile-navigation")
    await club.focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(route)
    await expect(club).toHaveAttribute("aria-current", "page")
    const svg = page.locator(qr)
    await expect(svg).toBeVisible()
    await expect(page.locator("#membership-url")).toHaveText(destination)
    const expected = await QRCode.toString(destination, {
      type: "svg",
      margin: 4,
      errorCorrectionLevel: "H",
      width: 320,
      color: { dark: "#252b20", light: "#ffffff" },
    })
    assert.equal(
      await svg.evaluate((node) => node.outerHTML),
      await page.evaluate((text) => {
        const el = document.createElement("div")
        el.innerHTML = text
        return el.firstElementChild.outerHTML
      }, expected)
    )
    if (dir) await svg.scrollIntoViewIfNeeded()
    await shot(page, desktop ? "02-desktop" : "03-mobile")
    if (!desktop) {
      await button(page, "Copy link").evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" })
      )
      await expect(button(page, "Copy link")).toBeInViewport()
    }
    if (dir && desktop) await svg.screenshot({ path: dir + "/preview.png" })

    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text) => {
            window.copied = text
          },
        },
      })
    )
    await button(page, "Copy link").click()
    await expect(page.getByText("Link copied.")).toBeVisible()
    assert.equal(await page.evaluate(() => window.copied), destination)
    await shot(page, desktop ? "08-copied" : "08-mobile-copied")
    for (let index = 0; index < 2; index++) {
      const pending = page.waitForEvent("download")
      await button(page, "Download SVG").click()
      const file = await pending
      assert.equal(file.suggestedFilename(), "membership-qr.svg")
      assert.equal(await readFile(await file.path(), "utf8"), expected)
      if (dir && desktop && !index) await file.saveAs(dir + "/membership-qr.svg")
    }
    await page.evaluate(() => {
      window.print = () => {
        window.printed = document.fonts.status
      }
    })
    await button(page, "Print invitation").click()
    await expect.poll(() => page.evaluate(() => window.printed)).toBe("loaded")
    await page.emulateMedia({ media: "print" })
    await expect(svg).toBeVisible()
    await expect(club).toBeHidden()
    await expect(page.locator("article")).toBeInViewport({ ratio: 1 })
    assert.ok(await svg.evaluate((el) => el.getBoundingClientRect().right <= innerWidth))
    if (video) await page.waitForTimeout(1200)
    await page.emulateMedia({ media: "screen" })
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject()
    })
    await button(page, "Copy link").click()
    await expect(page.getByText(/copy it manually/)).toBeVisible()
    await expect(page.getByText("Link copied.")).toHaveCount(0)

    // Route the reserved example domain to the disposable server only.
    await context.clearCookies()
    await page.route(destination, (r) => r.fulfill({ status: 302, headers: { location: base + "/club" } }))
    await page.goto(destination)
    await expect(page.locator('a[href="#join"]').first()).toBeVisible()
    await shot(page, desktop ? "16-entry" : "16-mobile-entry")
    await page.goto(base + "/club?table=5&token=" + "A".repeat(43))
    await expect(page.locator('a[href="#join"]').first()).toBeVisible()
    assert.equal((await context.cookies()).filter((c) => c.httpOnly).length, 0)
    if (desktop) {
      for (const lang of ["fr", "ar", "en"]) {
        await page.locator("header select").selectOption(lang)
        await page.goto(destination)
        await expect(page.locator("html")).toHaveAttribute("lang", lang)
        await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr")
        await expect(page.locator('a[href="#join"]').first()).toBeVisible()
      }
    }
    await context.addCookies([cookie])
    await page.goto(destination)
    await expect(page.locator("main h1")).toContainText("Élise")
    await expect(page.getByText("Show at the till")).toBeVisible()
    if (dir) await shot(page, desktop ? "18-restored" : "19-mobile-card")
    await context.close()
    if (video) {
      await video.saveAs(dir + (desktop ? "/desktop.webm" : "/mobile.webm"))
      await video.delete()
    }
  }

  const page = await browser.newPage({ viewport: { width: 768, height: 1024 } })
  await page.context().addCookies(staff)
  await page.goto(route)
  await expect(page.locator(qr)).toBeVisible()
  if (dir) await page.locator(qr).scrollIntoViewIfNeeded()
  await shot(page, "04-tablet")
  for (const [lang, label] of [
    ["en", "12-invitation"],
    ["fr", "13-invitation"],
    ["ar", "14-invitation"],
  ]) {
    await page.locator("header select").selectOption(lang)
    await expect(page.locator("[data-admin-root]")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr")
    await expect(page.locator("#membership-url")).toHaveAttribute("dir", "ltr")
    await page.evaluate(() => document.fonts.ready)
    if (dir) await page.locator(qr).scrollIntoViewIfNeeded()
    if (lang !== "en") await shot(page, lang === "fr" ? "05-french" : "06-arabic")
    await page.emulateMedia({ media: "print" })
    await expect(page.locator(qr)).toBeVisible()
    if (dir) {
      await page.locator("article").screenshot({ path: dir + "/" + label + ".png" })
      await page.pdf({ format: "A4", printBackground: true, path: dir + "/" + label + ".pdf" })
      if (lang === "en")
        await page.pdf({ format: "A4", printBackground: false, path: dir + "/15-no-background.pdf" })
    }
    await page.emulateMedia({ media: "screen" })
  }
  await page.locator("header select").selectOption("en")
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(page.locator("html")).toHaveClass(/dark/)
  if (dir) await page.locator(qr).scrollIntoViewIfNeeded()
  await shot(page, "07-dark")
  await page.emulateMedia({ colorScheme: "light" })
  if (dir) {
    // Never record a real table credential. Only the preview response is synthetic.
    await page.route("**/api/admin/tables", (r) =>
      r.fulfill({
        json:
          r.request().method() === "GET"
            ? { tables: [] }
            : {
                table: {
                  id: crypto.randomUUID(),
                  label: "Terrace",
                  qrStatus: "active",
                  qrVersion: 1,
                  isActive: true,
                },
                url: "https://olive.example/t/print-sample",
              },
      })
    )
    await page.goto(base + "/admin/tables?manage=1")
    await page.getByRole("textbox", { name: "Table label" }).fill("Terrace")
    await button(page, "Add table").click()
    await expect(page.locator("[data-table-qr-code] svg")).toBeVisible()
    await page
      .locator("[data-table-qr-card]")
      .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
    await expect(page.locator("[data-table-qr-code] svg")).toBeInViewport({ ratio: 1 })
    await shot(page, "17-table-qr")
  }
  const catalog = await (await page.request.get(base + "/api/admin/catalog")).json()
  await page.route("**/api/admin/catalog", (r) => r.fulfill({ json: catalog }))
  catalog.settings.publicUrl = ""
  await page.goto(route)
  await expect(page.locator('main a[href*="profile-publicUrl"]')).toBeVisible()
  await expect(page.locator(qr)).toHaveCount(0)
  await shot(page, "09-configuration")
  await page.locator('main a[href*="profile-publicUrl"]').click()
  await expect(page.locator("#profile-publicUrl")).toBeVisible()
  await page.setViewportSize({ width: 320, height: 740 })
  catalog.settings.name = "دار الزيتون · Maison des oliviers et des jardins de la Médina"
  for (const label of ["10-long-name", "11-long-url"]) {
    catalog.settings.publicUrl =
      label === "10-long-name"
        ? destination
        : "https://" + ("restaurant".repeat(5) + ".").repeat(4) + "example"
    await page.goto(route)
    await expect(page.locator(qr)).toBeVisible()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await shot(page, label)
    if (dir && label === "11-long-url") {
      await page
        .locator("#membership-url")
        .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
      await expect(page.locator("#membership-url")).toBeInViewport({ ratio: 1 })
      await shot(page, "11-long-url-actions")
      await page.emulateMedia({ media: "print" })
      await page.pdf({ format: "A4", path: dir + "/long-brand.pdf" })
    }
  }
  await page.context().close()
  for (const relation of ["table_visits", "visit_participants", "dine_in_orders", "payments"])
    assert.equal((await pool.query("SELECT 1 FROM " + relation + " LIMIT 1")).rowCount, 0)
  console.log(
    "PASS Club Settings, QR parity, download, clipboard, print, public and restored entry without ordering"
  )
}
