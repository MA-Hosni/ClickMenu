import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { digits } from "../support/smtp.mjs"
import { races } from "./club-races.mjs"

const widths = [320, 360, 375, 390, 430, 768, 1024, 1440]
const languages = ["en", "fr", "ar"]

export async function verifyClubUI(browser, baseURL, pool, table, sink) {
  const dir = process.env.CLUB_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const errors = []
  async function open(width, video) {
    const viewport = { width, height: 900 }
    const context = await browser.newContext({
      viewport,
      hasTouch: width < 768,
      colorScheme: "light",
      recordVideo: dir && video ? { dir, size: viewport } : undefined,
    })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on("pageerror", () => errors.push("page"))
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().startsWith("Failed to load resource:")) errors.push("console")
    })
    return page
  }
  async function close(page, video) {
    const recording = page.video()
    await page.context().close()
    if (recording) {
      await recording.saveAs(dir + "/" + video + ".webm")
      await recording.delete()
    }
  }
  async function shot(page, label, motion = false) {
    if (!dir) return
    await page.screenshot({ path: dir + "/" + label + ".png", animations: motion ? "allow" : "disabled" })
    // Viewing time for the optional recording only. Never used for test readiness.
    if (page.video()) await page.waitForTimeout(1100)
  }
  async function layout(page) {
    await page.evaluate(() => document.fonts.ready)
    const issues = await page.evaluate(() => {
      const nodes = [
        ...document.querySelectorAll(
          "main button, main a, input, summary, h1, dialog[open], [data-material]"
        ),
      ]
      const title = document.querySelector("main h1")?.getBoundingClientRect()
      const overlaps = [...document.querySelectorAll("main [data-material]")].some((card) => {
        const r = card.getBoundingClientRect()
        return (
          title &&
          r.width &&
          r.left < title.right &&
          r.right > title.left &&
          r.top < title.bottom &&
          r.bottom > title.top
        )
      })
      return (
        overlaps ||
        document.documentElement.scrollWidth > innerWidth ||
        nodes.some((el) => {
          const r = el.getBoundingClientRect()
          return r.width && (r.left < -1 || r.right > innerWidth + 1)
        })
      )
    })
    assert.equal(issues, false)
  }
  async function matrix(page, label) {
    for (const language of languages) {
      await page.locator("header select").selectOption(language)
      await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr")
      for (const width of widths) {
        await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 })
        await layout(page)
        await shot(page, label + "-" + language + "-" + width)
      }
    }
  }
  if (dir) await fetch(baseURL + "/club").then(response => response.text())
  const desktop = await open(1440, true)
  await desktop.goto(baseURL + "/club")
  await expect(desktop.locator("h1")).toHaveText("A place at our table.")
  if (dir) {
    // Sample the actual CSS fan at a known point even on a slow dev server.
    await desktop.locator("[data-material]").evaluateAll((cards) => {
      for (const card of cards) {
        card.style.animationPlayState = "paused"
        card.style.animationDelay = "-80ms"
      }
    })
    await shot(desktop, "entrance", true)
    await desktop.locator("[data-material]").evaluateAll((cards) => {
      for (const card of cards) {
        card.style.removeProperty("animation-play-state")
        card.style.removeProperty("animation-delay")
      }
    })
  }
  const face = desktop.locator('[data-material="ivory"]')
  await expect(face).toBeVisible()
  await face.hover()
  await desktop.mouse.move(1170, 420, { steps: 25 })
  await desktop.mouse.move(750, 310, { steps: 30 })
  await shot(desktop, "tilt", true)
  await desktop.mouse.move(30, 30)
  const faq = desktop.locator("summary").first()
  await faq.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
  await faq.focus()
  await desktop.keyboard.press("Enter")
  await expect(desktop.locator("details[open]")).toHaveCount(1)
  await shot(desktop, "faq", true)
  if (dir) await desktop.screenshot({ path: dir + "/invitation.png", fullPage: true, animations: "disabled" })
  await close(desktop, "desk")

  const landing = await open(390)
  await landing.goto(baseURL + "/club")
  await matrix(landing, "hero")
  for (const lang of languages) {
    await landing.locator("header select").selectOption(lang)
    await landing.locator('a[href="#join"]').first().click()
    const modal = landing.locator("dialog[open]")
    await expect(modal.locator("input")).toHaveCount(4)
    for (const width of widths) {
      await landing.setViewportSize({ width, height: 740 })
      await layout(landing)
      if (width === 360 || width === 768) await shot(landing, "form-" + lang + "-" + width)
    }
    await landing.keyboard.press("Escape")
    await expect(modal).toHaveCount(0)
    await landing.locator('a[href="#login"]').first().click()
    await modal.locator("input").fill("unknown-" + lang + "@example.org")
    await modal.locator("form button").click()
    await expect(modal.locator('[name="code"]')).toBeFocused()
    await modal.locator('[name="code"]').evaluate((el) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData("text/plain", "١٢٣ ٤٥٦")
      el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }))
    })
    await expect(modal.locator('[name="code"]')).toHaveValue("123456")
    await landing.keyboard.press("Backspace")
    await expect(modal.locator('[name="code"]')).toHaveValue("12345")
    await landing.keyboard.press("6")
    await expect(modal.locator('[name="code"]')).toHaveValue("123456")
    for (const width of widths) {
      await landing.setViewportSize({ width, height: 640 })
      await layout(landing)
      assert.equal(await modal.locator('[name="code"]').evaluate((el) => el.scrollLeft), 0)
      if (width === 320) await shot(landing, "verify-" + lang)
    }
    await landing.keyboard.press("Escape")
    await expect(modal).toHaveCount(0)
  }
  await landing.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await landing.reload()
  await expect(landing.locator("html")).toHaveClass(/dark/)
  await landing.setViewportSize({ width: 390, height: 844 })
  await shot(landing, "dark-reduced")
  assert.equal(await landing.locator("main").evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  await landing.goto(baseURL + "/club-preview")
  await expect(landing.locator("tbody tr")).toHaveCount(4)
  if (dir)
    await landing.screenshot({
      path: dir + "/commercial-fixture.png",
      fullPage: true,
      animations: "disabled",
    })
  await landing.setViewportSize({ width: 320, height: 700 })
  for (let i = 0; i < 3; i++) await landing.locator("main button").click()
  await expect(landing.locator('main [role="status"]')).toContainText("3 / 3")
  await layout(landing)
  await shot(landing, "samples")
  await landing.context().close()
  console.log("PASS public Club, keyboard FAQ, reduced motion, test-only tiers and stamps")

  const p = await open(390, true)
  await p.goto(baseURL + "/menu")
  await expect(p.locator('a[href="/club"]')).toBeVisible()
  await shot(p, "menu")
  await p.locator('a[href="/club"]').click()
  const join = p.getByRole("link", { name: "Join the club" }).first()
  await p.locator('[data-material="ivory"]').tap()
  await shot(p, "touch", true)
  await join.click()
  await expect(p.locator("dialog[open]")).toBeVisible()
  const form = p.locator("dialog[open] form")
  const submit = () => form.locator("button").click()
  await shot(p, "register")
  await submit()
  await expect(form.getByRole("alert")).toContainText("name")
  await shot(p, "validation")
  const details = {
    fullName: "Amira Ben Salem",
    email: "amira@example.org",
    phone: "+216 12 345 678",
    birthday: "1992-05-20",
  }
  for (const [name, value] of Object.entries(details)) await form.locator('[name="' + name + '"]').fill(value)
  const start = sink.messages.length
  await submit()
  const otp = form.locator('[name="code"]')
  await expect(otp).toBeFocused()
  await expect.poll(() => sink.messages.length).toBeGreaterThan(start)
  await expect(p.getByText(/Send another code/)).toBeDisabled()
  await shot(p, "otp")
  await otp.fill("123")
  await p.keyboard.press("Escape")
  await join.click()
  await expect(otp).toHaveValue("")
  await expect(p.getByText(/Send another code/)).toBeDisabled()
  await p.getByRole("button", { name: "Close" }).click()
  await join.click()
  await expect(otp).toBeFocused()
  assert.equal(sink.messages.length, start + 1)
  const code = digits(sink.messages[start])
  await otp.fill(code === "123456" ? "654321" : "123456")
  await submit()
  await expect(form.getByRole("alert")).toContainText("Incorrect")
  await shot(p, "otp-error")
  // Never capture the real temporary code, including intermediate recording frames.
  await otp.evaluate((el) => el.style.setProperty("-webkit-text-security", "disc"))
  assert.equal(await otp.evaluate((el) => getComputedStyle(el).webkitTextSecurity), "disc")
  await otp.focus()
  await p.keyboard.insertText(code)
  await submit()
  await expect(p.locator("h1")).toContainText(details.fullName)
  await shot(p, "activation", true)
  if (dir)
    await p
      .locator("main")
      .evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)))
  await p.getByText("Show at the till").click()
  await shot(p, "cashier")
  await p.keyboard.press("Escape")
  await p.getByText("Sign out").click()
  await expect(join).toBeVisible()
  await close(p, "mobile")

  const page = await open(390)
  await page
    .context()
    .addCookies([{ name: "tabletap_session", value: "isolated-staff-cookie", url: baseURL }])
  await page.goto(baseURL + "/club")
  await page.getByText("Sign in", { exact: true }).first().click()
  await page.locator('[name="email"]').fill(details.email)
  const send = () => page.locator("form button").click()
  const reset = () => pool.query("UPDATE rate_limits SET window_start=0 WHERE key LIKE 'club:resend:%'")
  await page.route(
    "**/api/club/challenges",
    (route) =>
      route.fulfill({
        status: 429,
        headers: { "Retry-After": "2" },
        json: { error: "rate_limited" },
      }),
    { times: 1 }
  )
  await send()
  await expect(page.locator("form button")).toBeDisabled()
  await expect(page.locator("form button")).toBeEnabled()
  await reset()
  const latest = () => sink.messages.length
  await expect.poll(latest).toBeGreaterThan(start + 1)
  const before = latest()
  await send()
  await expect.poll(latest).toBeGreaterThan(before)
  await pool.query("UPDATE member_challenges SET created_at=1, expires_at=2 WHERE state='open'")
  await page.locator('[name="code"]').fill(digits(sink.messages.at(-1)))
  await send()
  await expect(page.locator("form [role=alert]")).toContainText("expired")
  await reset()
  await page.clock.install()
  await page.clock.fastForward(61000)
  await page.getByText(/Send another code/).click()
  await expect.poll(latest).toBeGreaterThan(before + 1)
  await page.locator('[name="code"]').fill(digits(sink.messages.at(-1)))
  let attempts = 0
  await page.route("**/api/club/challenges/verify", async (route) => {
    attempts++
    await route.fetch()
    await route.abort()
  })
  await send()
  await expect(page.locator("h1")).toContainText(details.fullName)
  assert.equal(attempts, 1)
  await page.reload()
  await expect(page.locator("h1")).toContainText(details.fullName)
  const memberCode = (await pool.query("SELECT code FROM members WHERE email=$1", [details.email])).rows[0]
    .code
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText(value) {
          window.copied = value
        },
      },
    })
  })
  await page.getByText("Copy code").click()
  await expect(page.getByText("Code copied")).toBeVisible()
  assert.ok(await page.evaluate((value) => window.copied === value, memberCode))
  await page.evaluate(() => scrollTo(0, 0))
  await page.reload()
  await expect(page.locator("h1")).toContainText(details.fullName)
  await matrix(page, "portal")
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(page.locator("html")).toHaveClass(/dark/)
  await shot(page, "portal-dark")
  await page.emulateMedia({ colorScheme: "light" })
  const longName = "آمنة بن سالم نور الهدى الياسمين آمنة بن سالم نور الهدى الياسمين"
  await pool.query("UPDATE members SET full_name=$1 WHERE email=$2", [longName, details.email])
  await page.setViewportSize({ width: 320, height: 800 })
  await page.reload()
  await expect(page.locator("h1")).toContainText(longName)
  await layout(page)
  await shot(page, "long-name")
  await page.setViewportSize({ width: 768, height: 390 })
  await layout(page)
  await pool.query("UPDATE members SET full_name=$1 WHERE email=$2", [details.fullName, details.email])
  const tab = await page.context().newPage()
  await tab.goto(baseURL + "/club")
  await expect(tab.locator("h1")).toContainText(details.fullName)
  await page.bringToFront()
  await page.locator("header select").selectOption("en")
  await page.route("**/api/club/logout", (route) => route.abort(), { times: 1 })
  await page.getByText("Sign out").click()
  await expect(page.locator("main > [role=alert]")).toBeVisible()
  await page.route(
    "**/api/club/logout",
    async (route) => {
      await route.fetch()
      await route.abort()
    },
    { times: 1 }
  )
  await page.getByText("Sign out").click()
  await expect(page.getByText("Join the club").first()).toBeVisible()
  await tab.bringToFront()
  await expect(tab.locator('a[href="#join"]').first()).toBeVisible()
  assert.ok((await page.context().cookies()).some((c) => c.name === "tabletap_session"))
  await tab.close()
  await page.goto(baseURL + "/menu")
  await page.goBack()
  await expect(page.locator("main")).not.toContainText(details.fullName)
  await expect(page.locator('a[href="#join"]').first()).toBeVisible()
  await page.context().addCookies([{ name: "cm-member", value: "z".repeat(43), url: baseURL }])
  await page.reload()
  await expect(page.locator('a[href="#join"]').first()).toBeVisible()
  await page.context().close()
  console.log("PASS join, login, expired code, resend, restoration, failed logout and back navigation")
  const tablePage = await open(390)
  await tablePage.goto(baseURL + "/t/" + table)
  const tea = tablePage.locator("#menu article").filter({ hasText: "Mint tea" }).getByRole("button")
  await expect(tea).toHaveCount(2)
  await tea.last().click()
  await expect(tablePage.getByRole("button", { name: /View order/ })).toBeVisible()
  const [other] = await Promise.all([
    tablePage.context().waitForEvent("page", { timeout: 10000 }),
    tablePage.locator('a[href="/club#table"]').click(),
  ])
  await expect(other.locator("h1")).toBeVisible()
  assert.equal(await other.evaluate(() => document.referrer), "")
  await other.locator("header [data-table-return]").click({ timeout: 5000 })
  await expect.poll(() => other.isClosed()).toBe(true)
  await tablePage.getByRole("button", { name: /View order/ }).click()
  await expect(tablePage.getByRole("dialog").last()).toContainText("Mint tea")
  await tablePage.context().close()
  await races(open, baseURL, pool, sink, details)
  const french = await open(360)
  await french.context().addCookies([{ name: "clickmenu-language", value: "fr", url: baseURL }])
  await french.goto(baseURL + "/menu")
  await french.getByText("Le Club", { exact: true }).click()
  await expect(french.locator("html")).toHaveAttribute("lang", "fr")
  await french.locator('a[href="#join"]').first().click()
  for (const [name, value] of Object.entries({ ...details, email: "fr@example.org" }))
    await french.locator('[name="' + name + '"]').fill(value)
  const sent = french.waitForRequest((req) => req.url().endsWith("/api/club/challenges"))
  await french.locator("form button").click()
  assert.equal((await sent).postDataJSON().language, "fr")
  await expect(french.locator('[name="code"]')).toBeVisible()
  await french.context().close()
  if (errors.length) console.error("Club browser error categories", errors)
  assert.deepEqual(errors, [])
  console.log("PASS isolated table return, cart preserved and no Club runtime errors")
}
