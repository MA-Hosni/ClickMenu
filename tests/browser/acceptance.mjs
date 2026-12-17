import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"
import { chromium, firefox, webkit } from "@playwright/test"
import { capturePath } from "./audit-captures.mjs"
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"

export async function publicAssets(context) {
  await context.route(
    /^http:\/\/127\.0\.0\.1:\d+\/(fonts\/(dm-sans|amiri|cormorant-garamond)\.woff2|images\/(toast|coffee|cafe)\.jpg)$/,
    (route) => {
      const asset = new URL(route.request().url()).pathname
      return route.fulfill({ path: fileURLToPath(new URL("../../public" + asset, import.meta.url)) })
    }
  )
}

const phones = [
  [320, 720],
  [375, 820],
  [390, 844],
  [430, 900],
]
const report = (id, data) => console.log("G3 " + id + " " + JSON.stringify(data))
export async function ready(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      Array.from(document.images)
        .filter((i) => i.getBoundingClientRect().top < innerHeight)
        .map((i) => i.decode().catch(() => {}))
    )
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
}
async function shot(page, name) {
  await ready(page)
  await page.screenshot({
    path: capturePath(name),
    animations: "disabled",
    quality: 84,
  })
}
async function measure(page) {
  return page.evaluate(() => [
    innerWidth,
    innerHeight,
    devicePixelRatio,
    visualViewport.scale,
    document.documentElement.scrollWidth,
    ...["#hero-title", "[aria-labelledby=hero-title] a", "#menu article", "footer"].map((s) => {
      const e = document.querySelector(s)
      return e && [Math.round(e.getBoundingClientRect().y), e.scrollWidth - e.clientWidth]
    }),
    Array.from(document.fonts)
      .filter((f) => f.status === "loaded")
      .map((f) => f.family),
  ])
}

async function colors(locator) {
  return locator.evaluateAll((nodes) =>
    nodes.map((el) => {
      const s = getComputedStyle(el)
      let p = el
      while (p && getComputedStyle(p).backgroundColor === "rgba(0, 0, 0, 0)") p = p.parentElement
      return [
        el.tagName,
        el.getAttribute("role"),
        s.color,
        p && getComputedStyle(p).backgroundColor,
        s.borderColor,
        s.opacity,
        s.outlineColor,
        s.outlineWidth,
      ]
    })
  )
}

export function registerAcceptance({
  test,
  expect,
  baseURL,
  discovery,
  visitFixture,
  visitPage,
  completion,
  workspace,
  serviceQueue,
  historyFixture,
}) {
  if (!process.env.CLICKMENU_G3) {
    for (const [lang, translated] of Object.entries({
      en: "Good food. Slow mornings.",
      fr: "Bien manger. Prendre le temps.",
      ar: "طعام طيب. صباح هادئ.",
    })) {
      test("G5 heading and named restaurant region " + lang, async ({ isolated }) => {
        await publicAssets(isolated.context)
        for (const [mode, name] of Object.entries({
          home: translated,
          custom: "Café du matin",
          lines: "Café قهوة",
          normal: "Café Olive",
          blank: "Café Olive",
          identity: "La Maison des Oliviers · مطعم الزيتونة في المدينة العتيقة",
          arabic: "مطعم الزيتونة في قلب المدينة العتيقة للمأكولات التونسية التقليدية",
        })) {
          const { page } = await discovery(isolated, lang, 375, 820, mode, "/")
          const heading = page.getByRole("heading", { level: 1 })
          const hero = page.locator("[aria-labelledby=hero-title]")
          await expect(heading).toHaveCount(1)
          if (process.env.CLICKMENU_G5) {
            console.log(lang, mode, (await hero.ariaSnapshot()).split("\n").slice(0, 2))
            for (const [width, height] of [phones[0], phones[1], [1280, 940]]) {
              await page.setViewportSize({ width, height })
              for (const scale of ["100%", "200%"]) {
                await page.evaluate((s) => document.documentElement.style.fontSize = s, scale)
                await ready(page)
                expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
                if (mode === "normal" && width === 375 && scale === "100%") await shot(page, "blank-" + lang)
              }
            }
          }
          await expect(heading).toHaveAccessibleName(name)
          await expect(hero).toHaveAccessibleName(name)
          await hero.locator("a").press("Enter")
          await expect(page.locator("#menu")).toBeInViewport()
          await page.close()
        }
      })
    }
    test("Homepage keyboard entry reaches the local menu", async ({ isolated }) => {
      await publicAssets(isolated.context)
      const { page } = await discovery(isolated, "ar", 320, 720, "home", "/")
      await expect(page.getByRole("heading", { level: 1 }).first()).toHaveAccessibleName(
        "طعام طيب. صباح هادئ."
      )
      await page.locator("[aria-labelledby=hero-title] a").press("Enter")
      await expect(page.locator("#menu")).toBeInViewport()
    })
    return
  }
  for (const lang of ["en", "fr", "ar"]) {
    test("G3 journey home " + lang, async ({ isolated }) => {
      const { page } = await discovery(isolated, lang, 375, 820, "home", "/")
      const hero = page.locator("[aria-labelledby=hero-title]")
      const action = hero.locator("a")
      await expect(action).toBeVisible()
      await expect(hero.locator("img")).toHaveCount(2)
      for (const [width, height] of [...phones, [768, 1024], [1024, 768], [1280, 860], [1440, 940]]) {
        await page.setViewportSize({ width, height })
        await ready(page)
        report("home-" + lang, await measure(page))
        if ([320, 375, 768, 1440].includes(width)) await shot(page, "home-" + lang + width)
      }
      await page.setViewportSize({ width: 375, height: 820 })
      await action.press("Enter")
      await expect(page).toHaveURL(/#menu$/)
      await expect(page.locator("#menu")).toBeInViewport()
      report("tree-" + lang, (await hero.ariaSnapshot()).slice(0, 260))
      await page.locator("input[type=search]").fill("zzzz")
      await expect(page.locator("#menu article")).toHaveCount(0)
    })
    test("G3 journey identity " + lang, async ({ isolated }) => {
      const { page } = await discovery(isolated, lang, 320, 720, "identity", "/")
      await expect(page.locator("#hero-title")).toBeAttached()
      await ready(page)
      report("identity-" + lang, await measure(page))
      await shot(page, "long-" + lang)
      await page.route("**/images/toast.jpg", (r) => r.fulfill({ status: 404 }))
      await isolated.context.addCookies([{ name: "fixture-discovery", value: "home", url: baseURL }])
      await page.goto("/")
      await expect(page.locator("[aria-labelledby=hero-title] .photo-fallback")).toBeVisible()
      await ready(page)
      report(
        "fallback-" + lang,
        await page.locator("[aria-labelledby=hero-title] .photo-fallback span").evaluate((el) => {
          const r = document.createRange()
          r.selectNodeContents(el)
          return [
            getComputedStyle(el).lineHeight,
            ...Array.from(r.getClientRects(), (b) => [b.x, b.y, b.width, b.height]),
          ]
        })
      )
      if (lang === "en") await shot(page, "missing")
      await page.unroute("**/images/toast.jpg")
      await page.reload()
      await expect(page.locator("[aria-labelledby=hero-title] img")).toHaveCount(2)
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
      await ready(page)
      report("scaled-" + lang, await measure(page))
      if (lang === "ar") await shot(page, "scaled")
    })
    for (const mode of ["empty", "cart", "active", "rounds"]) {
      test("G3 journey footer " + lang + " " + mode, async ({ isolated }) => {
        const active = mode === "active" || mode === "rounds"
        const { page, items } = active
          ? await visitPage(isolated, visitFixture(mode === "active" ? 1 : 12), lang)
          : await discovery(isolated, lang, 375, 820, mode === "empty" ? "identity" : "arabic")
        const fixed = page.locator("nav.fixed,button.fixed")
        if (mode === "cart") {
          await items.nth(2).locator("button").last().press("Enter")
          await expect(page.locator("div.fixed[role=status]")).toBeEmpty()
        }
        if (mode !== "empty") await expect(fixed).toBeVisible()
        const last = page.locator("footer a").last()
        await page.evaluate(() => {
          window.activations = 0
          document.querySelector('footer a[href="/admin"]').addEventListener("click", (e) => {
            e.preventDefault()
            window.activations++
          })
        })
        for (const [width, height] of phones) {
          await page.setViewportSize({ width, height })
          for (const scale of [1, 2]) {
            await page.evaluate((s) => (document.documentElement.style.fontSize = s * 100 + "%"), scale)
            await page.locator("footer a").first().focus()
            await page.keyboard.press("Tab")
            await expect(last).toBeFocused()
            await ready(page)
            await page.evaluate(() =>
              scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })
            )
            await ready(page)
            const m = await last.evaluate((a) => {
              const b = a.getBoundingClientRect(),
                f = document.querySelector("nav.fixed,button.fixed")?.getBoundingClientRect()
              const box = (r) => r && [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100)
              const hit = [0.1, 0.5, 0.9].map((y) =>
                a.contains(document.elementFromPoint(b.x + b.width / 2, b.y + y * b.height))
              )
              const label = document.querySelector("button.fixed span.flex-1")
              const amount = document.querySelector("button.fixed .money")
              const fragments = (el) => {
                const range = document.createRange()
                range.selectNodeContents(el)
                return Array.from(range.getClientRects())
              }
              const collisions =
                label &&
                amount &&
                fragments(label).some((line) =>
                  fragments(amount).some(
                    (price) =>
                      line.left < price.right &&
                      price.left < line.right &&
                      line.top < price.bottom &&
                      price.top < line.bottom
                  )
                )
              return [
                box(b),
                box(f),
                Math.round(((f?.top ?? innerHeight) - b.bottom) * 100) / 100,
                hit,
                innerHeight - (f?.bottom ?? b.bottom),
                getComputedStyle(a).outlineWidth,
                document.documentElement.scrollWidth - innerWidth,
                document.documentElement.scrollHeight - innerHeight - scrollY,
                collisions,
                label && [label.clientWidth, label.scrollWidth],
              ]
            })
            report("foot-" + lang + "-" + mode, [width, scale, ...m])
            // Single and multiple rounds render the same bar. Keep both probes and one photo.
            if (mode === "cart" && width === 320 && lang === "fr") await shot(page, "cart-fr" + scale)
            if (
              mode !== "active" &&
              ((width === 375 && scale === 1 && (lang === "en" || mode === "rounds")) ||
                (width === 320 && scale === 2 && lang === "ar"))
            )
              await shot(page, mode + "-" + lang + width)
            await page.keyboard.press("Enter")
          }
        }
        assert.equal(await page.evaluate(() => window.activations), 8)
      })
    }
  }

  test("G3 journey shared and paid", async ({ isolated }) => {
    const v = visitFixture()
    const { page, dialog } = await visitPage(isolated, v)
    await page.locator("nav.fixed button").last().press("Enter")
    await expect(dialog.locator("section .money").first()).toHaveText("75.000 TND")
    await dialog.getByRole("button", { name: "Request bill" }).press("Enter")
    await expect(dialog.getByText(/Bill requested/)).toBeVisible()
    assert.equal(v.commands.length, 1)
    await shot(page, "requested")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
  })
  test("G3 journey close paid", async ({ isolated }) => {
    const paid = await completion(isolated, "ar")
    await paid.page.clock.resume()
    await shot(paid.page, "paid")
    await paid.close.press("Enter")
    await expect(paid.dialog).toBeHidden()
    assert.equal(paid.flow.restarts, 0)
  })
  test("G3 journey staff", async ({ isolated }) => {
    const { page } = await workspace(isolated, "ar")
    await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/staff/tables")
    const first = page.locator("[data-service-table]").first()
    await expect(first).toBeVisible()
    await shot(page, "service")
    report("staff-tree", (await first.ariaSnapshot()).slice(0, 175))
    report("warning", await colors(first))
    await first.press("Enter")
    const sheet = page.locator('[data-slot="sheet-content"]')
    await expect(sheet.getByText("Chakchouka")).toBeVisible()
    await shot(page, "review")
    report("settle", await colors(sheet.locator(".money,button:disabled").first()))
    await sheet.locator("fieldset button").first().press("Space")
    const confirm = page.locator('[data-slot="dialog-content"]')
    await expect(confirm.getByRole("button").first()).toBeFocused()
    await shot(page, "confirm")
    await page.keyboard.press("Escape")
    await expect(confirm).toBeHidden()
    await page.keyboard.press("Escape")
    await expect(first).toBeFocused()
    await page.setViewportSize({ width: 844, height: 390 })
    await shot(page, "rotated")
  })
  test("G3 journey queue", async ({ isolated }) => {
    const { page, ticket, primary } = await serviceQueue(isolated, "fr", 375, 820)
    await primary.focus()
    report("actions", await colors(ticket.locator("button,.money")))
    await shot(page, "queue")
    report("ticket-tree", (await ticket.ariaSnapshot()).slice(0, 440))
  })
  test("G3 journey history", async ({ isolated }) => {
    const { page, records, sheet } = await historyFixture(isolated, "ar", 768, 1024)
    await page.goto("/staff/history")
    await records.nth(4).press("Enter")
    await expect(sheet.getByText(/Harissa maison/)).toBeVisible()
    await shot(page, "collection")
  })
  for (const engine of [chromium, firefox, webkit]) {
    test("G3 display " + engine.name(), async ({}, info) => {
      test.setTimeout(90000)
      for (const factor of engine === chromium ? [1, 2, 4] : [1]) {
        const profile = info.outputPath("profile" + factor)
        const folder = join(profile, "Default")
        await mkdir(folder, { recursive: true })
        // Chromium stores page zoom in logarithmic levels in the profile.
        if (engine === chromium)
          await writeFile(
            join(folder, "Preferences"),
            JSON.stringify({
              partition: { default_zoom_level: { x: Math.log(factor) / Math.log(1.2) } },
            })
          )
        const context = await engine.launchPersistentContext(profile, {
          ...(engine === chromium
            ? { channel: "chrome", viewport: null, args: ["--window-size=1280,940"] }
            : { channel: undefined, viewport: { width: 375, height: 820 } }),
          baseURL,
          headless: true,
          serviceWorkers: "block",
        })
        try {
          await context.route("**/*", (r) =>
            new URL(r.request().url()).origin === baseURL &&
            !new URL(r.request().url()).pathname.startsWith("/api/")
              ? r.continue()
              : r.abort()
          )
          await publicAssets(context)
          const { page } = await discovery(
            { context },
            "ar",
            engine === chromium ? 1280 : 375,
            engine === chromium ? 940 : 820,
            "home",
            "/"
          )
          if (engine === chromium) {
            assert.deepEqual(
              await page.evaluate(() => [innerWidth, devicePixelRatio, visualViewport.scale]),
              [1280 / factor, factor, 1]
            )
          }
          await expect(page.locator("#hero-title")).toBeVisible()
          await ready(page)
          const metrics = await measure(page)
          assert.equal(metrics[0], metrics[4])
          report(engine.name() + factor, metrics)
          await shot(page, engine.name() + factor)
          await page.locator("[aria-labelledby=hero-title] a").press("Enter")
          await expect(page.locator("#menu")).toBeInViewport()
        } finally {
          await context.close()
        }
      }
    })
  }
}
