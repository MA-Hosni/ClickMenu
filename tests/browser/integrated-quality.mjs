import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
// Opt-in measurements. Record defects without making the normal suite depend on them.
export function registerAudit({
  test,
  expect,
  serviceQueue,
  discovery,
  workspace,
  menuService,
  historyFixture,
  settingsFixture,
  cartFixture,
  pair,
  baseURL,
  firstOrderId,
  trackingToken,
  visitFixture,
  visitPage,
}) {
  const sizes = [
    [320, 720],
    [375, 820],
    [390, 844],
    [430, 900],
    [768, 1024],
    [1024, 768],
    [1280, 860],
    [1440, 940],
  ]
  async function record(page, name, target, action) {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        Array.from(document.images)
          .filter((i) => i.getBoundingClientRect().top < innerHeight)
          .map((i) => i.decode().catch(() => {}))
      )
    })
    const geometry = await page.evaluate(() => {
      const visible = (e) => e.getClientRects().length && e.getBoundingClientRect().width > 0
      const controls = [...document.querySelectorAll("button, a[href], input, textarea, select")].filter(
        visible
      )
      const undersize = (n) =>
        controls.filter((e) => {
          const b = e.getBoundingClientRect()
          return b.height < n || b.width < n
        }).length
      return [
        document.documentElement.scrollWidth - innerWidth,
        undersize(24),
        undersize(44),
        controls.length,
        document.querySelector("[data-admin-root]")?.dir || document.documentElement.dir,
      ]
    })
    const top = async (l) => (l ? Math.round((await l.boundingBox()).y) : null)
    console.log("AUDIT " + JSON.stringify([name, await top(target), await top(action), ...geometry]))
    if (process.env.CLICKMENU_G2 === "matrix") {
      assert.equal(geometry[0], 0, name)
    }
    const publish = [
      "menu-en375", "menu-ar375", "menu-fr375", "orders-ar1440", "options-ar320", "cart-en375",
      "track-large-fr", "catalog-en375", "settings-fr768", "stale", "login", "editor-ar320",
      "uncertain", "search-focus", "reconciled",
    ]
    let path = test.info().outputPath(name + ".jpg")
    if (process.env.CLICKMENU_G3) {
      const image = name === "cart-en375" ? "checkout-en375" : name
      if (publish.includes(name)) path = fileURLToPath(new URL("../../docs/v2/m06-g3/" + image + ".jpg", import.meta.url))
    } else if (process.env.CLICKMENU_G2 !== "matrix") {
      path = fileURLToPath(new URL("../../docs/v2/m06-g1/" + name + ".jpg", import.meta.url))
    }
    await page.screenshot({
      path,
      quality: 83,
      animations: "disabled",
    })
  }
  for (const language of ["en", "fr", "ar"])
    for (const surface of ["menu", "orders"]) {
      test("G1 audit matrix " + surface + " " + language, async ({ isolated }) => {
        const menu = surface === "menu"
        const fixture = menu
          ? await discovery(isolated, language, 320, 720)
          : await serviceQueue(isolated, language, 320, 720)
        const { page } = fixture
        if (menu) {
          await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
          await page.reload()
          await expect(fixture.items.first().locator("button").nth(1)).toBeVisible()
        }
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height })
          await expect(page.locator(menu ? "#menu article" : "ol > li").first()).toBeVisible()
          const target = menu ? fixture.items.first() : fixture.ticket
          const action = menu ? target.locator("button").nth(1) : fixture.primary
          await expect(action).toBeVisible()
          await record(page, surface + "-" + language + width, target, action)
          if (width === 375) await inspect(page, surface + language)
          if (width <= 375 && language === "ar") {
            await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
            await record(page, surface + "-large-" + width, target, action)
            await page.evaluate(() => document.documentElement.style.removeProperty("font-size"))
          }
        }
      })
    }
  async function inspect(page, id) {
    const data = await page.evaluate(() => {
      const all = (s) => Array.from(document.querySelectorAll(s))
      const active = all("button, a[href], select, textarea, input:not([type=hidden])").filter(
        (e) => e.getClientRects().length
      )
      const sample = (e) => {
        const r = e.getBoundingClientRect(),
          c = getComputedStyle(e)
        const bg = []
        for (let p = e; p; p = p.parentElement) {
          const b = getComputedStyle(p).backgroundColor
          if (b !== "rgba(0, 0, 0, 0)") bg.push(b)
        }
        return [
          e.tagName,
          (e.getAttribute("placeholder") || e.getAttribute("aria-label") || e.textContent)
            .trim()
            .slice(0, 24),
          Math.round(r.width),
          Math.round(r.height),
          c.color,
          c.borderColor,
          bg.slice(0, 3),
          c.fontSize,
          c.fontFamily,
        ]
      }
      return {
        root: document.querySelector("[data-admin-root]")?.dir || document.documentElement.dir,
        skip: all("a[href^='#']").map((a) => a.getAttribute("href")),
        small: active
          .filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)
          .slice(0, 4)
          .map(sample),
        fields: active
          .filter((e) => e.matches("input,textarea"))
          .slice(0, 3)
          .map(sample),
        money: all(".money")
          .filter((e) => e.getClientRects().length)
          .slice(0, 1)
          .map(sample),
        extra: all("*")
          .filter(
            (e) =>
              e.clientWidth > 5 &&
              e.scrollWidth > e.clientWidth + 2 &&
              e.children.length === 0 &&
              !e.matches("select,input")
          )
          .slice(0, 6)
          .map(sample),
      }
    })
    console.log("PROBE " + JSON.stringify([id, data]))
  }
  for (const [lang, w, h] of [
    ["en", 375, 820],
    ["ar", 320, 720],
    ["fr", 768, 1024],
    ["ar", 1440, 940],
  ]) {
    const id = lang + w
    test("G1 audit table " + id, async ({ isolated }) => {
      const { page } = await workspace(isolated, lang)
      await page.setViewportSize({ width: w, height: h })
      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
      await page.goto("/staff/tables")
      const card = page.locator("[data-service-table]").first()
      await expect(card).toBeVisible()
      await record(page, "tables-" + id)
      await card.press("Enter")
      const sheet = page.locator('[data-slot="sheet-content"]')
      await expect(sheet.getByText("Chakchouka")).toBeVisible()
      await record(page, "settle-" + id)
      await sheet.locator("fieldset button").first().press("Space")
      await expect(page.locator('[data-slot="dialog-content"] button').first()).toBeFocused()
      if (w <= 375) await record(page, "confirm-" + id)
      await page.keyboard.press("Escape")
    })
    test("G1 audit menu staff " + id, async ({ isolated }) => {
      const { page, edit } = await menuService(isolated, lang, w, h)
      await page.goto("/staff/menu")
      await expect(edit.first()).toBeVisible()
      await record(page, "catalog-" + id)
      await edit.first().press("Enter")
      await expect(page.locator("input[inputmode=decimal]").first()).toBeVisible()
      await record(page, "editor-" + id)
      await inspect(page, "editor-" + id)
    })
    test("G1 audit history " + id, async ({ isolated }) => {
      const { page, records, sheet } = await historyFixture(isolated, lang, w, h)
      await page.goto("/staff/history")
      await expect(records).toHaveCount(8)
      await record(page, "history-" + id)
      await records.nth(6).press("Enter")
      await expect(sheet.getByText(/Harissa maison/)).toBeVisible()
      await record(page, "large-" + id)
      if (w === 320) {
        await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
        await record(page, "history-zoom")
        await inspect(page, "history-zoom")
      }
    })
    test("G1 audit settings " + id, async ({ isolated }) => {
      const { page, action, dialog } = await settingsFixture(isolated, lang, w, h)
      await page.goto("/staff/restaurant")
      await expect(action).toBeEnabled()
      await record(page, "settings-" + id)
      await inspect(page, "settings-" + id)
      await action.press("Enter")
      await expect(dialog.getByRole("button").first()).toBeFocused()
      if (w === 320) await record(page, "switch-" + id)
      await page.keyboard.press("Escape")
      await expect(action).toBeFocused()
    })
    test("G1 audit checkout " + id, async ({ isolated }) => {
      const { page, dialog } = await cartFixture(isolated, pair, { lang, width: w, height: h })
      await record(page, "cart-" + id)
      await inspect(page, "cart-" + id)
      if (w === 320) {
        await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
        await record(page, "cart-zoom")
        await inspect(page, "cart-zoom")
      }
      await page.keyboard.press("Escape")
      await expect(dialog).toHaveCount(0)
    })
  }
  test("G1 audit service state", async ({ isolated }) => {
    const { page, setOffline, clear, primary, ticket } = await serviceQueue(isolated, "en", 375, 820)
    setOffline(true)
    await page.evaluate(() => window.dispatchEvent(new Event("online")))
    await expect(page.getByText(/last automatic refresh failed/i)).toBeVisible()
    await record(page, "stale")
    await expect(primary).toBeVisible()
    setOffline(false)
    clear()
    await page.clock.setFixedTime(new Date("2026-12-15T11:42:10Z"))
    await expect(ticket).toHaveCount(0, { timeout: 14000 })
    await record(page, "empty")
  })
  test("G1 audit login", async ({ isolated }) => {
    const page = await isolated.context.newPage()
    await page.setViewportSize({ width: 320, height: 720 })
    await page.goto("/admin/login")
    await expect(page.locator("input[type=password]")).toBeVisible()
    await inspect(page, "login")
    await record(page, "login")
  })
  async function traverse(page, id, count) {
    const failures = []
    for (let i = 1; i <= count; i++) {
      await page.keyboard.press("Tab")
      const v = await page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const e = document.activeElement,
          b = e.getBoundingClientRect(),
          c = getComputedStyle(e)
        const hits = [0.1, 0.5, 0.9].map((t) =>
          e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + t * b.height))
        )
        return [
          e.tagName,
          (e.getAttribute("aria-label") || e.innerText || e.getAttribute("placeholder") || "")
            .trim()
            .slice(0, 25),
          Math.round(b.y),
          Math.round(b.height),
          hits,
          c.outlineColor,
          c.outlineStyle,
          c.outlineWidth,
        ]
      })
      if (i === 1) console.log("FIRST " + JSON.stringify([id, v]))
      if (v[3] <= page.viewportSize().height && !v[4].every(Boolean)) {
        failures.push([i, ...v])
        if (!v[4].some(Boolean) && failures.filter((x) => !x[5].some(Boolean)).length === 1)
          await record(page, "obstruction-" + id)
      }
    }
    console.log("TAB " + JSON.stringify([id, failures]))
  }
  for (const [lang, w, h] of [
    ["ar", 320, 720],
    ["ar", 375, 820],
    ["en", 375, 820],
    ["fr", 320, 720],
  ]) {
    const id = lang + w
    test("G1 audit keyboard cart " + id, async ({ isolated }) => {
      const { page, dialog } = await cartFixture(isolated, pair, { lang, width: w, height: h })
      if (lang === "ar") await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
      await traverse(page, "bag-" + id, 13)
      await page.keyboard.press("Escape")
      await expect(dialog).toHaveCount(0)
    })
    test("G1 audit keyboard staff " + id, async ({ isolated }) => {
      const { page } = await serviceQueue(isolated, lang, w, h)
      if (lang === "ar") await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
      await traverse(page, "work-" + id, 29)
    })
    test("G1 audit keyboard customer " + id, async ({ isolated }) => {
      const { page, items, dialog } = await discovery(isolated, lang, w, h)
      if (lang === "ar") await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
      await page.keyboard.press("Tab")
      await expect(page.locator("a").first()).toBeFocused()
      await page.keyboard.press("Enter")
      await traverse(page, "menu-" + id, 12)
      await items.first().locator("button").last().press("Enter")
      await expect(dialog.getByRole("checkbox").last()).toBeVisible()
      await record(page, "options-" + id)
      await traverse(page, "options-" + id, 8)
    })
  }
  test("G1 audit contrast and state", async ({ isolated }) => {
    const { page, items } = await discovery(isolated)
    await page.keyboard.press("Tab")
    await page.keyboard.press("Enter")
    const search = page.locator("input[type=search]")
    await search.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await record(page, "search-focus")
    await search.fill("zzz")
    await record(page, "no-match")
    await search.fill("")
    const samples = await page.evaluate(() => {
      const sample = (e, pseudo) => {
        const c = getComputedStyle(e, pseudo)
        return [
          c.color,
          c.backgroundColor,
          c.borderColor,
          c.outlineColor,
          c.outlineWidth,
          c.opacity,
          c.fontSize,
          c.lineHeight,
        ]
      }
      const search = document.querySelector("input[type=search]")
      return [
        sample(search, "::placeholder"),
        sample(search.parentElement),
        sample(document.querySelector("#menu article button:last-child")),
        sample(document.querySelector("#menu .money")),
        sample(document.body),
      ]
    })
    console.log("COLOR " + JSON.stringify(samples))
    await items.nth(2).locator("button").last().press("Enter")
    await expect(page.locator("button.fixed")).toBeVisible()
    await expect(page.locator("div.fixed[role=status]")).toBeEmpty()
    await page.setViewportSize({ width: 820, height: 375 })
    await record(page, "landscape")
    await traverse(page, "landscape", 14)
    await page.setViewportSize({ width: 375, height: 820 })
    await record(page, "portrait")
    const measure = () => page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])
    const before = await measure()
    await page.keyboard.press("Control++")
    console.log("ZOOM " + JSON.stringify([before, await measure()]))
  })
  for (const lang of ["ar", "fr", "en"]) {
    test("G1 audit deep identity " + lang, async ({ isolated }) => {
      const { page } = await discovery(isolated, lang, 320, 720, "identity", "/browser-test/discovery")
      const footer = page.locator("footer")
      await expect(footer).toBeAttached()
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await record(page, "identity-" + lang)
      console.log(
        "IDENT " +
          JSON.stringify([
            lang,
            await footer.evaluate((e) => [
              e.clientWidth,
              e.scrollWidth,
              e.querySelector("a").getBoundingClientRect().width,
            ]),
          ])
      )
    })
    test("G1 audit deep cart link " + lang, async ({ isolated }) => {
      const { page, items } = await discovery(isolated, lang, 375, 820)
      await items.nth(2).locator("button").last().press("Enter")
      await expect(page.locator("button.fixed")).toBeVisible()
      await expect(page.locator("div.fixed[role=status]")).toBeEmpty()
      await page.locator("footer a").first().focus()
      await page.keyboard.press("Tab")
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      await record(page, "end-" + lang)
      console.log(
        "END " +
          JSON.stringify([
            lang,
            await page.evaluate(() => {
              const a = document.activeElement,
                b = a.getBoundingClientRect(),
                f = document.querySelector("button.fixed").getBoundingClientRect()
              return [a.tagName, a.innerText, b.top, b.bottom, f.top, f.bottom]
            }),
          ])
      )
    })
  }
  test("G1 audit deep loading failure recovery", async ({ isolated }) => {
    const { page } = await workspace(isolated)
    await page.setViewportSize({ width: 375, height: 820 })
    await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
    const gate = Promise.withResolvers()
    let failed = true
    await page.route("**/api/admin/tables/overview*", async (r) => {
      if (!failed) return r.fallback()
      await gate.promise
      return r.fulfill({ status: 503 })
    })
    await page.goto("/staff/tables")
    await expect(page.getByRole("main").getByRole("status").first()).toBeVisible()
    await record(page, "loading")
    gate.resolve()
    const retry = page.getByRole("main").getByRole("alert").getByRole("button")
    await expect(retry).toBeVisible()
    await record(page, "unavailable")
    failed = false
    await retry.press("Enter")
    await expect(page.locator("[data-service-table]")).toHaveCount(9)
    console.log("RETRY " + (await page.evaluate(() => document.activeElement.tagName)))
    await record(page, "reconciled")
    await page.keyboard.press("Tab")
    console.log(
      "NEXT " + (await page.evaluate(() => document.activeElement.hasAttribute("data-service-table")))
    )
  })
  for (const lang of ["en", "ar", "fr"])
    test("G1 audit deep active tracking " + lang, async ({ isolated }) => {
      const page = await isolated.context.newPage()
      await page.setViewportSize({ width: 320, height: 720 })
      await isolated.context.addCookies([{ name: "clickmenu-language", value: lang, url: baseURL }])
      await page.addInitScript(
        ([id, token]) =>
          localStorage.setItem("tabletap:order-tracking:v1:" + id, JSON.stringify({ orderId: id, token })),
        [firstOrderId, trackingToken]
      )
      await page.route("**/api/dine-in/orders/*/tracking", (r) =>
        r.fulfill({ json: { orderReference: "00000000", status: "preparing", updatedAt: 1800000000000 } })
      )
      await page.goto("/track/" + firstOrderId)
      await expect(page.locator('[aria-current="step"]')).toContainText(
        { en: "Being prepared", ar: "قيد التحضير", fr: "En préparation" }[lang]
      )
      await record(page, "track-" + lang)
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
      await record(page, "track-large-" + lang)
      await inspect(page, "track-large-" + lang)
    })
  test("G1 audit deep customer high contrast probe", async ({ isolated }) => {
    const { page } = await discovery(isolated, "fr", 375, 820)
    const field = page.locator("input[type=search]")
    await field.focus()
    const values = await field.evaluate((e) => {
      const ctx = document.createElement("canvas").getContext("2d")
      ctx.fillStyle = getComputedStyle(e.parentElement).backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      ctx.fillStyle = getComputedStyle(e, "::placeholder").color
      ctx.fillRect(0, 0, 1, 1)
      return [...ctx.getImageData(0, 0, 1, 1).data]
    })
    console.log("BLEND " + JSON.stringify(values))
  })
  test("G1 audit deep ticket detail unavailable", async ({ isolated }) => {
    const { page, ticket } = await serviceQueue(isolated, "ar", 375, 820)
    await page.route("**/api/admin/dine-in/orders/*", (r) => r.fulfill({ status: 503 }))
    await ticket.locator("[data-ticket-heading]").press("Enter")
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole("button").last()).toBeVisible()
    await record(page, "ticket")
    await page.keyboard.press("Escape")
    await expect(ticket.locator("[data-ticket-heading]")).toBeFocused()
  })
  test("G1 audit deep uncertain submission", async ({ isolated }) => {
    const { page, dialog, submit, retry } = await cartFixture(isolated)
    let posts = 0
    await page.route("**/api/dine-in/orders", (r) => {
      posts++
      return r.abort()
    })
    await submit.press("Enter")
    await expect(retry).toBeVisible()
    await record(page, "uncertain")
    assert.equal(posts, 1)
    await expect(dialog.getByRole("heading").first()).toBeVisible()
  })
  test("G1 audit deep shared viewer and owner", async ({ isolated }) => {
    const v = visitFixture()
    const { page, dialog } = await visitPage(isolated, v, "ar", 375, 820)
    const nav = page.locator("nav.fixed button")
    await expect(nav).toHaveCount(3)
    await nav.nth(1).press("Enter")
    await expect(dialog.locator("article")).toHaveCount(10)
    await record(page, "owner")
    await page.keyboard.press("Escape")
    v.state = "other"
    await page.reload()
    await expect(nav).toHaveCount(2)
    await nav.last().press("Enter")
    await expect(dialog.locator("article").first()).toBeVisible()
    await record(page, "viewer")
    assert.equal(v.commands.length, 0)
  })
}
