import { capturePath } from "./audit-captures.mjs"
import { ready, publicAssets } from "./acceptance.mjs"

const mode = process.env.CLICKMENU_G4
const phones = [
  [320, 720],
  [375, 820],
  [390, 844],
  [430, 900],
]
const sizes = [...phones, [768, 1024], [1024, 768], [1280, 860], [1440, 940]]
const labels = { en: "View order", fr: "Voir la commande", ar: "عرض الطلب" }
async function capture(page, name) {
  if (mode !== "after") return
  await page.screenshot({
    path: capturePath(mode + "-" + name),
    animations: "disabled",
    quality: 84,
  })
}
async function size(page, [width, height], scale) {
  await page.setViewportSize({ width, height })
  await page.evaluate((s) => (document.documentElement.style.fontSize = s * 100 + "%"), scale)
  await ready(page)
}
async function assets(page, expect, lang) {
  await ready(page)
  const fonts = await page.evaluate(() =>
    Array.from(document.fonts)
      .filter((f) => f.status === "loaded")
      .map((f) => f.family)
  )
  expect(fonts).toContain("DM Sans")
  expect(fonts).toContain(lang === "ar" ? "Amiri" : "Cormorant Garamond")
}
async function bottom(page) {
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }))
  await ready(page)
  return page.locator("footer").evaluate((footer) => {
    const links = Array.from(footer.querySelectorAll("a"))
    const hits = links.every((a) => {
      const b = a.getBoundingClientRect()
      return [0.08, 0.5, 0.92].every((y) =>
        a.contains(document.elementFromPoint(b.x + b.width / 2, b.y + y * b.height))
      )
    })
    const bar = document.querySelector("button.fixed,nav.fixed")?.getBoundingClientRect()
    const top = bar?.top ?? innerHeight
    return {
      gap: top - links[1].getBoundingClientRect().bottom,
      credit: top - footer.lastElementChild.getBoundingClientRect().bottom,
      hits,
      remaining: document.documentElement.scrollHeight - innerHeight - scrollY,
      outline: getComputedStyle(links[1]).outlineWidth,
      excess: document.documentElement.scrollWidth - innerWidth,
    }
  })
}
async function cartGeometry(button) {
  return button.evaluate((el) => {
    const [quantity, label, money] = el.querySelectorAll("span")
    const rect = el.getBoundingClientRect()
    const parts = Array.from(el.querySelectorAll("span")).map((span) => {
      const range = document.createRange()
      range.selectNodeContents(span)
      return Array.from(range.getClientRects())
    })
    const collision = parts.some((lines, i) =>
      lines.some((a) =>
        parts
          .slice(i + 1)
          .flat()
          .some((b) => a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom)
      )
    )
    const fits = parts
      .flat()
      .every(
        (b) => b.left >= rect.left && b.right <= rect.right && b.top >= rect.top && b.bottom <= rect.bottom
      )
    return {
      width: label.clientWidth,
      height: rect.height,
      qty: quantity.textContent,
      amount: money.textContent,
      dir: getComputedStyle(money).direction,
      collision,
      fits,
      visible: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
    }
  })
}
function validateCart(expect, m, qty, price) {
  expect.soft(m).toMatchObject({
    qty: String(qty),
    amount: price,
    dir: "ltr",
    collision: false,
    fits: true,
    visible: true,
  })
  expect.soft(m.width).toBeGreaterThan(0)
}
async function heroGeometry(page) {
  return page.locator("[aria-labelledby=hero-title]").evaluate((hero) => {
    const images = [...hero.querySelectorAll("img,.photo-fallback")]
    const cta = hero.querySelector("a")
    const c = cta.getBoundingClientRect()
    const rects = (el) => {
      const r = document.createRange()
      r.selectNodeContents(el)
      return [...r.getClientRects()].filter((b) => b.width && b.height)
    }
    const captions = [...hero.lastElementChild.querySelectorAll("span")]
    const fragments = captions.flatMap(rects)
    const brand = document.querySelector("header a")
    const label = brand.querySelector("span")
    const title = label.getBoundingClientRect()
    const link = brand.getBoundingClientRect()
    const style = getComputedStyle(label)
    // A DOM Range includes invisible glyphs beyond a painted ellipsis.
    const clipped = label.scrollWidth > label.clientWidth
    const safeTruncation =
      style.overflowX === "hidden" && style.whiteSpace === "nowrap" &&
      style.textOverflow === "ellipsis" && brand.getAttribute("aria-label")?.includes(label.textContent) &&
      title.width > 0 && title.height > 0 && title.left >= link.left && title.right <= link.right &&
      title.top >= link.top && title.bottom <= link.bottom
    const boxes = [...images, cta, brand, hero.querySelector("h1")].map((e) =>
      e.getBoundingClientRect()
    )
    boxes.push(
      ...rects(hero.querySelector("h1")),
      ...rects(cta),
      ...(clipped ? [title] : rects(label))
    )
    const lines = [...hero.querySelectorAll(".photo-fallback span")]
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    return {
      doc: document.documentElement.scrollWidth,
      width: innerWidth,
      inside: (!clipped || safeTruncation) && [...boxes, ...fragments].every((b) => b.left >= -0.5 && b.right <= innerWidth + 0.5),
      loaded: images.every((e) => e.tagName !== "IMG" || e.naturalWidth > 0),
      line: lines.map((el) => parseFloat(getComputedStyle(el).lineHeight)),
      overprint: lines.some((el) =>
        rects(el).some((a, i, all) => i > 0 && a.y === all[i - 1].y && overlaps(a, all[i - 1]))
      ),
      overlap: captions.some((el) =>
        rects(el).some((b) =>
          images.some((img) => !img.contains(el) && overlaps(b, img.getBoundingClientRect()))
        )
      ),
      hit: cta.contains(document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)),
    }
  })
}
async function verifyHero(page, expect, key) {
  const link = page.locator("[aria-labelledby=hero-title] a")
  await link.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
  await ready(page)
  const m = await heroGeometry(page)
  if (mode) console.log("HERO", key, JSON.stringify(m))
  expect
    .soft(m, key)
    .toMatchObject({ doc: m.width, inside: true, loaded: true, overprint: false, overlap: false, hit: true })
  for (const h of m.line) expect.soft(h).toBeGreaterThan(0)
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }))
}

export function registerResilience({
  test,
  expect,
  discovery,
  cartFixture,
  cartDish,
  cartReceipt,
  visitPage,
  visitFixture,
  completion,
}) {
  test("G4 lifecycle changes language, rotates and clears the final item", async ({ isolated }) => {
    await publicAssets(isolated.context)
    const { page, items, dialog } = await discovery(isolated, "en", 375, 820, "identity")
    const button = page.locator("button.fixed")
    const empty = await bottom(page)
    await items.nth(2).locator("button").last().press("Enter")
    await expect(button).toBeVisible()
    await page.locator("header select").selectOption("fr")
    await expect(button).toContainText(labels.fr)
    await size(page, [820, 375], 1)
    expect((await bottom(page)).credit).toBeGreaterThan(0)
    await page.locator("header select").selectOption("en")
    await button.click()
    await dialog.getByRole("button", { name: /Increase/ }).click()
    await expect(dialog.locator("output")).toHaveText("2")
    await page.keyboard.press("Escape")
    await expect(button).toContainText("13 TND")
    await size(page, phones[1], 1)
    await button.press("Enter")
    await dialog.getByRole("button", { name: /Remove/ }).click()
    await expect(dialog.locator("article")).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(button).toHaveCount(0)
    await expect(page.locator("div.fixed[role=status]")).toBeEmpty()
    const cleared = await bottom(page)
    expect(Math.abs(cleared.credit - empty.credit)).toBeLessThan(1)
    await capture(page, "empty")
  })

  test("G4 delayed artwork retains menu access", async ({ isolated }) => {
    await publicAssets(isolated.context)
    const { page } = await discovery(isolated, "fr", 320, 720, "home", "/")
    const hero = page.locator("[aria-labelledby=hero-title]")
    const held = Promise.withResolvers()
    const started = Promise.withResolvers()
    await page.route("**/images/toast.jpg", async (r) => {
      started.resolve()
      await held.promise
      await r.fallback()
    })
    await page.reload({ waitUntil: "domcontentloaded" })
    await started.promise
    await page.evaluate(() => document.fonts.ready)
    const action = hero.locator("a")
    await expect(action).toBeInViewport()
    const top = (await action.boundingBox()).y
    held.resolve()
    await hero
      .locator("img")
      .first()
      .evaluate((img) => img.decode())
    expect((await action.boundingBox()).y).toBeCloseTo(top, 0)
    await action.click()
    await expect(page).toHaveURL(/#menu$/)
  })

  if (mode) {
    test("G4 shared navigation keeps one add announcement clear", async ({ isolated }) => {
      await publicAssets(isolated.context)
      const { page, items } = await visitPage(isolated, visitFixture(), "fr", 320, 720)
      const nav = page.locator("nav.fixed")
      await expect(nav).toBeVisible()
      await size(page, phones[0], 2)
      await items.nth(2).locator("button").last().press("Enter")
      const notice = page.locator("div.fixed[role=status]")
      await expect(notice).not.toBeEmpty()
      await ready(page)
      const box = await notice.boundingBox()
      expect(box.y + box.height).toBeLessThan((await nav.boundingBox()).y)
      await expect(page.locator("button.fixed")).toHaveCount(0)
    })

    test("G4 pending and private receipt footer", async ({ isolated }) => {
      await publicAssets(isolated.context)
      const { page, dialog, submit, retry } = await cartFixture(isolated)
      const sent = []
      await page.route("**/api/dine-in/orders", (r) => {
        sent.push([r.request().headers()["idempotency-key"], r.request().postData()])
        return sent.length === 1 ? r.abort() : r.fulfill({ json: cartReceipt })
      })
      await submit.click()
      await expect(retry).toBeEnabled()
      const button = page.locator("button.fixed")
      for (const name of ["View order", "Order received"]) {
        await page.keyboard.press("Escape")
        await expect(button).toContainText(name)
        await size(page, phones[0], 2)
        await expect(button.locator(".money")).toHaveCount(0)
        const f = await bottom(page)
        expect(f.hits).toBeTruthy()
        expect(f.credit).toBeGreaterThan(0)
        await button.press("Enter")
        await expect(dialog).toBeVisible()
        if (sent.length === 1) {
          await retry.click()
          await expect(dialog.getByRole("heading", { name: "Order received" })).toBeVisible()
        }
      }
      expect(sent.length).toBe(2)
      expect(sent[0][0]).toBeTruthy()
      expect(sent[1]).toEqual(sent[0])
      await dialog.getByRole("button", { name: "I saved the tracking link" }).click()
      await expect(dialog.getByText(/Retry details were removed/)).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(button).toBeVisible()
      expect((await bottom(page)).credit).toBeGreaterThan(0)
    })
    for (const state of ["owner", "other", "paid"])
      test("G4 footer " + state, async ({ isolated }) => {
        await publicAssets(isolated.context)
        const v = visitFixture()
        v.state = state
        const result =
          state === "paid"
            ? await completion(isolated, "ar", 320, 720)
            : await visitPage(isolated, v, "ar", 320, 720)
        const { page } = result
        if (state === "paid") {
          await page.clock.resume()
          await page.keyboard.press("Escape")
          await expect(result.dialog).toBeHidden()
          await expect(result.opener).toBeVisible()
        } else await expect(page.locator("nav.fixed button")).toHaveCount(state === "other" ? 2 : 3)
        for (const pair of phones)
          for (const scale of [1, 2]) {
            await size(page, pair, scale)
            await page.locator("footer a").first().focus()
            await page.keyboard.press("Tab")
            await expect(page.locator("footer a").last()).toBeFocused()
            const f = await bottom(page)
            expect.soft(f).toMatchObject({ hits: true, remaining: 0, excess: 0 })
            expect.soft(f.credit).toBeGreaterThan(0)
            if (state === "owner" && scale === 2 && pair[0] === 320) await capture(page, "rounds")
          }
      })
  }
  for (const lang of Object.keys(labels)) {
    test("G4 cart and footer " + lang, async ({ isolated }) => {
      await publicAssets(isolated.context)
      const { page, items, dialog } = await discovery(isolated, lang, 320, 720, "arabic")
      await assets(page, expect, lang)
      const button = page.locator("button.fixed")
      const notice = page.locator("div.fixed[role=status]")
      const last = page.locator("footer a").last()
      const posts = []
      page.on("request", (req) => {
        if (req.method() === "POST" && /\/(orders|session)$/.test(req.url())) posts.push(req.method())
      })
      await page.evaluate(() => {
        window.activations = 0
        document.querySelector("footer a[href='/admin']").addEventListener("click", (e) => {
          e.preventDefault()
          window.activations++
        })
      })
      const empty = await bottom(page)
      expect(empty.hits).toBe(true)
      await size(page, phones[0], 2)
      await items.nth(2).locator("button").last().press("Enter")
      await expect(button).toBeVisible()
      await expect(notice).not.toBeEmpty()
      await ready(page)
      if (lang === "en") await capture(page, "notice")
      const clearance = await notice.evaluate(
        (node) =>
          document.querySelector("button.fixed").getBoundingClientRect().top -
          node.getBoundingClientRect().bottom
      )
      if (mode) console.log("NOTICE", lang, clearance)
      expect.soft(clearance).toBeGreaterThan(0)
      await expect(notice).toBeEmpty()
      await expect(button).toHaveAccessibleName(new RegExp(labels[lang]))
      let clicks = 0
      for (const pair of mode ? phones : [phones[0]])
        for (const scale of [1, 2]) {
          await size(page, pair, scale)
          await page.locator("footer a").first().focus()
          await page.keyboard.press("Tab")
          await expect(last).toBeFocused()
          const f = await bottom(page)
          const m = await cartGeometry(button)
          if (mode) console.log("CART", lang, pair[0], scale, JSON.stringify({ ...f, ...m }))
          if (pair[0] === 320 && (scale === 2 || lang === "fr")) await capture(page, lang + scale)
          expect.soft(f).toMatchObject({ hits: true, remaining: 0, excess: 0, outline: "2px" })
          expect.soft(f.credit).toBeGreaterThan(0)
          expect.soft(f.gap).toBeGreaterThan(2)
          validateCart(expect, m, 1, lang === "en" ? "6.500 TND" : "6,500 TND")
          await page.keyboard.press("Enter")
          clicks++
        }
      expect(await page.evaluate(() => window.activations)).toBe(clicks)
      await button.press("Enter")
      await expect(dialog.locator("article")).toHaveCount(1)
      await page.keyboard.press("Escape")
      await expect(button).toBeVisible()
      await button.click()
      await expect(dialog.locator("article")).toHaveCount(1)
      expect(posts).toHaveLength(0)
    })
    test("G4 quantities " + lang, async ({ isolated }) => {
      await publicAssets(isolated.context)
      const { page, dialog } = await cartFixture(isolated, [cartDish("salad", 99)], {
        lang,
        width: 320,
        height: 720,
      })
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      const button = page.locator("button.fixed")
      await expect(button).toBeVisible()
      for (const pair of mode ? phones : [phones[0]])
        for (const scale of [1, 2]) {
          await size(page, pair, scale)
          const m = await cartGeometry(button)
          if (mode) console.log("LARGE", lang, pair[0], scale, JSON.stringify(m))
          const amount = new Intl.NumberFormat(lang + "-TN", { minimumFractionDigits: 3 }).format(1831.5)
          validateCart(expect, m, 99, amount + " TND")
          const f = await bottom(page)
          expect.soft(f).toMatchObject({ hits: true, remaining: 0, excess: 0 })
          expect.soft(f.credit).toBeGreaterThan(0)
          if (lang === "en" && pair[0] === 320 && scale === 2) await capture(page, "large")
        }
    })
    test("G4 home " + lang, async ({ isolated }) => {
      test.setTimeout(120000)
      await publicAssets(isolated.context)
      for (const fixture of mode
        ? ["identity", "home", "arabic", "french", "unbroken"]
        : ["identity", "home"]) {
        const { page } = await discovery(isolated, lang, 320, 720, fixture, "/")
        await assets(page, expect, lang)
        const hero = page.locator("[aria-labelledby=hero-title]")
        await expect(hero.locator("img")).toHaveCount(2)
        await hero.locator("img").evaluateAll((images) => Promise.all(images.map((i) => i.decode())))
        for (const pair of mode ? sizes : [phones[0]])
          for (const scale of pair[0] <= 768 ? [1, 2] : [1]) {
            await size(page, pair, scale)
            const w = pair[0]
            if (
              (fixture === "identity" && w === 320 && scale === 1) ||
              (fixture === "home" &&
                lang === "ar" &&
                ((w === 320 && scale === 2) || (w === 375 && scale === 1))) ||
              (w === 320 &&
                scale === 1 &&
                ((fixture === "arabic" && lang === "ar") || (fixture === "french" && lang === "fr")))
            )
              await capture(page, fixture + lang + w + "-" + scale)
            if (lang === "ar" && fixture === "home" && w === 320 && scale === 2) {
              await hero
                .locator("img")
                .last()
                .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
              await capture(page, "scaled-art")
            }
            await verifyHero(page, expect, [fixture, lang, w, scale].join("-"))
          }
        await page.close()
      }
    })
    test("G4 fallback " + lang, async ({ isolated }) => {
      await publicAssets(isolated.context)
      const { page } = await discovery(isolated, lang, 320, 720, "home", "/")
      const hero = page.locator("[aria-labelledby=hero-title]")
      const names = await hero.locator("img").evaluateAll((images) => images.map((i) => i.alt))
      expect(names).toHaveLength(2)
      for (const choice of mode ? ["toast", "coffee", "both"] : ["both"]) {
        await page.route("**/images/*.jpg", (r) =>
          choice === "both" || r.request().url().includes(choice) ? r.fulfill({ status: 404 }) : r.fallback()
        )
        await page.reload()
        await expect(hero.locator(".photo-fallback")).toHaveCount(choice === "both" ? 2 : 1)
        for (const name of names) await expect(hero.getByRole("img", { name, exact: true })).toHaveCount(1)
        for (const scale of [1, 2]) {
          await size(page, phones[0], scale)
          if (lang === "en" && scale === 1) await capture(page, choice + lang + scale)
          if (lang === "en" && choice !== "toast" && scale === 1) {
            await hero
              .locator(".photo-fallback")
              .last()
              .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
            await capture(page, choice + "-detail")
          }
          if (lang === "ar" && choice === "both" && scale === 2) {
            await hero
              .locator(".photo-fallback")
              .last()
              .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
            await capture(page, "fallback-rtl")
          }
          await verifyHero(page, expect, [choice, lang, scale].join("-"))
        }
        await page.unroute("**/images/*.jpg")
      }
      await page.reload()
      await expect(hero.locator("img")).toHaveCount(2)
      await hero.locator("img").evaluateAll((images) => Promise.all(images.map((i) => i.decode())))
      await hero.locator("a").press("Enter")
      await expect(page).toHaveURL(/#menu$/)
    })
  }
}
