import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { publicAssets } from "./acceptance.mjs"

const phase = process.env.CLICKMENU_G2
async function capture(page, name) {
  if (phase !== "before" && phase !== "after") return
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    animations: "disabled",
    quality: 85,
    path: fileURLToPath(new URL("../../docs/v2/m06-g2/" + phase + "-" + name + ".jpg", import.meta.url)),
  })
}

async function fit(page, selector) {
  const widths = await page.evaluate((selector) => {
    const nodes = Array.from(document.querySelectorAll(selector))
    return [
      document.documentElement.scrollWidth - innerWidth,
      ...nodes.map((node) => {
        const r = node.getBoundingClientRect()
        return Math.max(0, -r.left, r.right - innerWidth, node.scrollWidth - node.clientWidth)
      }),
    ]
  }, selector)
  assert.ok(widths.length > 1)
  assert.equal(Math.max(...widths), 0, selector + " excess px " + widths)
}

// Compare glyphs even if a directional isolate splits the original text node.
async function positions(locator, tokens) {
  return locator.evaluate((element, tokens) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const points = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      for (let i = 0; i < node.length; i++) {
        const range = new Range()
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const { x, y } = range.getBoundingClientRect()
        points.push([Math.round(x), Math.round(y)])
      }
    }
    return tokens.map((token) => points[element.textContent.indexOf(token)])
  }, tokens)
}

async function checkAddress(address, expected) {
  assert.equal(await address.textContent(), expected)
  assert.equal(
    await address.evaluate((e) => {
      const selection = getSelection()
      selection.selectAllChildren(e)
      const text = selection.toString()
      selection.removeAllRanges()
      return text
    }),
    expected
  )
  if (expected.includes("+216")) {
    const [plus, prefix, group] = await positions(address, ["+", "216", "00"])
    console.log("PHONE", plus, prefix, group)
    assert.ok(plus[1] === prefix[1] && plus[0] < prefix[0])
    assert.ok(group[1] > prefix[1] || group[0] > prefix[0])
  } else assert.equal(await address.locator("bdi").count(), 0)
}

async function hours(page, ranges) {
  for (const location of ["#menu a[href='#visit']", "#visit p"]) {
    const field = page.locator(location).filter({ hasText: "08:00" })
    for (const range of ranges) {
      const [start, end] = await positions(field, range)
      console.log("HOURS", start, end)
      assert.ok(start[1] < end[1] || (start[1] === end[1] && start[0] < end[0]))
    }
  }
}

export function registerQuality({
  test,
  expect,
  discovery,
  workspace,
  historyFixture,
  baseURL,
  firstOrderId,
  trackingToken,
}) {
  for (const language of ["en", "fr", "ar"]) {
    test("G2 tracking " + language, async ({ isolated }) => {
      const page = await isolated.context.newPage()
      await isolated.context.addCookies([{ name: "clickmenu-language", value: language, url: baseURL }])
      await page.addInitScript(
        ([orderId, token]) => {
          localStorage.setItem("tabletap:order-tracking:v1:" + orderId, JSON.stringify({ orderId, token }))
          Object.defineProperty(navigator, "clipboard", {
            value: {
              writeText: async (url) => {
                window.copied = url
              },
            },
          })
          Object.defineProperty(navigator, "share", {
            value: async ({ url }) => {
              window.shared = url
            },
          })
        },
        [firstOrderId, trackingToken]
      )
      let reference = "00000000"
      await page.route("**/api/dine-in/orders/*/tracking", (r) =>
        r.fulfill({
          json: {
            orderReference: reference,
            status: "preparing",
            updatedAt: 1800000000000,
          },
        })
      )
      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.goto("/track/" + firstOrderId)
      await expect(page.locator('[aria-current="step"]')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const ref = page.locator("strong").first()
      for (const [width, height] of [
        [320, 720],
        [375, 820],
        [390, 844],
        [430, 900],
        [768, 1024],
        [1440, 940],
      ]) {
        await page.setViewportSize({ width, height })
        for (const size of ["100%", "200%"]) {
          await page.evaluate((s) => (document.documentElement.style.fontSize = s), size)
          if (width === 320 && size === "200%") {
            await capture(page, "track-" + language)
            if (language === "fr") {
              await ref.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
              await capture(page, "reference")
              await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }))
            }
          }
          if (width === 1440 && size === "100%" && language === "en") await capture(page, "desktop")
          await fit(page, "header,header a,h1,strong,section button,li")
          await expect(ref).toHaveText("#00000000")
        }
      }
      await page.setViewportSize({ width: 320, height: 720 })
      reference = "FFFFFFFF"
      const buttons = page.locator("section button")
      await buttons.last().click()
      await expect(ref).toHaveText("#FFFFFFFF")
      await buttons.first().click()
      await buttons.nth(1).click()
      await fit(page, "strong,section button")
      assert.ok(
        await page.evaluate(
          (token) =>
            window.copied === window.shared &&
            window.shared === location.origin + location.pathname + "#" + token,
          trackingToken
        )
      )
      await page.locator('header a[href="/menu"]').click()
      await expect(page).toHaveURL(baseURL + "/menu")
    })

    test("G2 identity " + language, async ({ isolated }) => {
      if (!phase && !process.env.CLICKMENU_G3) await publicAssets(isolated.context)
      const { page, items } = await discovery(isolated, language, 320, 720, "identity")
      const link = page.locator("footer a").first()
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      await capture(page, "identity-" + language)
      await expect(link).toHaveAccessibleName("La Maison des Oliviers · مطعم الزيتونة في المدينة العتيقة")
      await fit(page, "footer,footer a,footer a span")
      await items.nth(2).locator("button").last().press("Enter")
      const cart = page.locator("button.fixed")
      await expect(cart).toBeVisible()
      await link.focus()
      await page.keyboard.press("Tab")
      const last = page.locator("footer a").last()
      await expect(last).toBeFocused()
      await expect
        .poll(async () => {
          const b = await last.boundingBox()
          return b.y + b.height <= (await cart.boundingBox()).y
        })
        .toBe(true)
    })

    test("G2 hours " + language, async ({ isolated }) => {
      const { page, items } = await discovery(isolated, language)
      await items.nth(2).locator("button").last().press("Enter")
      await expect(page.locator("button.fixed")).toBeVisible()
      await expect(page.locator("div.fixed[role=status]")).toBeEmpty()
      await page.locator("footer a").first().focus()
      await page.keyboard.press("Tab")
      if (language === "ar") await capture(page, "hours")
      await hours(page, [["08:00", "22:00"]])
    })

    test("G2 address " + language, async ({ isolated }) => {
      const { page } = await discovery(isolated, language, 320, 720, "identity", "/menu")
      await checkAddress(
        page.locator("#visit p").filter({ hasText: "+216" }),
        "12 rue des Oliviers، تونس · +216 00 000 000"
      )
    })

    test("G2 receipt " + language, async ({ isolated }) => {
      const { page, records, sheet } = await historyFixture(isolated, language, 320, 720)
      await page.goto("/staff/history")
      for (const index of [6, 1, 3, 4, 2]) {
        const opener = records.nth(index)
        await opener.press("Enter")
        await expect(sheet.getByText(/Citronnade/)).toBeVisible()
        const label = sheet.getByRole("heading").first().locator("bdi")
        if (index === 6) {
          await expect(label).toHaveText("Grande terrasse côté jardin · الشرفة المطلة على الحديقة")
          if (language === "ar") await capture(page, "receipt")
          await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
          if (language === "ar") await capture(page, "large")
          const [g, e] = await positions(label, ["Grande", "e terrasse"])
          console.log("GRANDE", g, e)
          assert.equal(g[1], e[1])
        }
        const last = sheet.locator("section .money").last()
        await last.evaluate((el) => {
          const body = el.closest("section").parentElement
          body.scrollTop = body.scrollHeight
        })
        await expect(last).toBeInViewport({ ratio: 0.99 })
        await expect(sheet.getByRole("button").first()).toBeInViewport({ ratio: 0.99 })
        await fit(page, '[data-slot="sheet-content"],[data-slot="sheet-content"] h2')
        await page.keyboard.press("Escape")
        await expect(opener).toBeFocused()
      }
    })
  }

  for (const mode of ["arabic", "french", "unbroken", "normal"]) {
    test("G2 brand and prose " + mode, async ({ isolated }) => {
      const { page } = await discovery(isolated, mode === "arabic" ? "ar" : "fr", 320, 720, mode, "/menu")
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      if (mode === "arabic") await capture(page, "arabic")
      await fit(page, "footer a,header")
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
      await fit(page, "footer a,header")
      await page.evaluate(() => document.documentElement.style.removeProperty("font-size"))
      if (mode === "arabic") {
        await hours(page, [
          ["08:00", "12:00"],
          ["17:00", "22:00"],
        ])
        await checkAddress(
          page.locator("#visit p").filter({ hasText: "+216" }),
          "المبنى 12، شارع الزيتون في المدينة العتيقة بتونس (+216 00 000 000)."
        )
      } else {
        const text = mode === "french" ? "12 rue des Oliviers, 1000 Tunis" : "Tunis"
        await checkAddress(page.locator("#visit p").filter({ hasText: text }), text)
      }
    })
  }

  test("G2 contrast", async ({ isolated }) => {
    const { page } = await discovery(isolated)
    const input = page.locator("input[type=search]")
    for (const state of ["empty", "focused", "filled"]) {
      if (state === "focused") await input.click()
      if (state === "filled") await input.fill("tea")
      const ratio = await input.evaluate((el, state) => {
        const ctx = document.createElement("canvas").getContext("2d")
        const paint = (color) => {
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 1, 1)
          return ctx
            .getImageData(0, 0, 1, 1)
            .data.slice(0, 3)
            .reduce((sum, v, i) => {
              const x = v / 255
              return (
                sum + [0.2126, 0.7152, 0.0722][i] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
              )
            }, 0.05)
        }
        const background = paint(getComputedStyle(el.parentElement).backgroundColor)
        const style = getComputedStyle(el, state === "filled" ? null : "::placeholder")
        ctx.globalAlpha = Number(style.opacity)
        return background / paint(style.color)
      }, state)
      console.log("CONTRAST", state, ratio)
      assert.ok(ratio >= 4.5)
    }
  })

  test("G2 search focus", async ({ isolated }) => {
    const { page } = await discovery(isolated)
    const input = page.locator("input[type=search]")
    const label = input.locator("..")
    await capture(page, "search")
    for (const forcedColors of ["none", "active"]) {
      await page.emulateMedia({ forcedColors })
      await input.press("Tab")
      await page.keyboard.press("Shift+Tab")
      await expect(input).toBeFocused()
      if (forcedColors === "none") await capture(page, "focus")
      await expect(label).toHaveCSS("outline-style", "solid")
      await expect(input).toHaveCSS("outline-style", "none", { timeout: 500 })
      await page.keyboard.press("Shift+Tab")
      await page.keyboard.press("Tab")
      await expect(input).toBeFocused()
      await expect(label).toHaveCSS("outline-width", "2px")
      if (forcedColors === "active") await capture(page, "forced")
    }
  })

  for (const outcome of ["success", "empty", "move", "passive", "fail", "navigate"]) {
    test("G2 retry " + outcome, async ({ isolated }) => {
      const { page } = await workspace(isolated)
      await page.setViewportSize({ width: 375, height: 820 })
      await page.clock.setFixedTime(new Date("2026-12-15T11:42:00Z"))
      const gate = Promise.withResolvers()
      let count = 0,
        ready = false
      await page.route("**/api/admin/tables/overview*", async (route) => {
        if (!ready) return route.fulfill({ status: 503 })
        count++
        await gate.promise
        if (outcome === "empty")
          return route.fulfill({
            json: { tables: [], serverTime: 1800000000000, nextCursor: null },
          })
        if (outcome === "fail") return route.fulfill({ status: 503 })
        return route.fallback()
      })
      await page.goto("/staff/tables")
      const retry = page.getByRole("main").getByRole("alert").getByRole("button")
      await expect(retry).toBeVisible()
      if (outcome === "success") await capture(page, "retry")
      ready = true
      if (outcome === "passive") {
        await page.clock.setFixedTime(new Date("2026-12-15T11:42:10Z"))
        await page.evaluate(() => window.dispatchEvent(new Event("online")))
      } else await retry.press("Enter")
      await expect.poll(() => count).toBe(1)
      if (outcome === "move") await page.keyboard.press("Shift+Tab")
      if (outcome === "success") await retry.press("Enter")
      const previous = await page.evaluateHandle(() => document.activeElement)
      if (outcome === "navigate") {
        await page.locator('main a[href="?manage=1"]').click()
        await expect(retry).toHaveCount(0)
        gate.resolve()
        await expect(page.locator('main a[href="?manage=0"]')).toBeVisible()
        await expect(page.locator("[data-service-table]")).toHaveCount(0)
        return
      }
      const response = page.waitForResponse((r) => r.url().includes("/tables/overview"))
      gate.resolve()
      await response
      if (outcome === "fail") {
        await expect(retry).toBeFocused()
        await expect(retry).toBeEnabled()
        return
      }
      await expect(retry).toBeHidden()
      if (outcome === "success") {
        await expect(page.locator("[data-service-table]")).toHaveCount(9)
        await capture(page, "recovered")
      }
      if (outcome === "success" || outcome === "empty") {
        const target = page
          .locator(outcome === "empty" ? "main [role=status]" : "[data-service-table]")
          .first()
        console.log("RETRY", outcome, await page.evaluate(() => document.activeElement.tagName))
        await expect(target).toBeFocused({ timeout: 1000 })
        await expect(target).toHaveCSS("outline-style", "solid")
      } else assert.ok(await page.evaluate((el) => document.activeElement === el, previous))
      assert.equal(count, 1)
    })
  }
}
