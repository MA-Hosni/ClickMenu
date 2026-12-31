import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"

export async function clubLanding(browser, base, pool) {
  const dir = process.env.CLUB_POLISH_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const errors = []
  const url = base + "/club"
  await fetch(url).then((r) => r.text())
  async function open(width, lang = "en", movie) {
    const viewport = { width, height: movie === "06-buttons-stamps" ? 640 : width < 600 ? 844 : 900 }
    const page = await browser.newPage({
      viewport,
      locale: lang,
      colorScheme: "light",
      recordVideo: dir && movie ? { dir, size: viewport } : undefined,
    })
    page.on("pageerror", (e) => errors.push(e.name))
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 65))
    })
    await page.context().addCookies([{ name: "clickmenu-language", value: lang, url: base }])
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator("[data-reached]").first()).toBeVisible()
    return page
  }
  async function close(p, label) {
    const video = p.video()
    await p.context().close()
    if (video) {
      await video.saveAs(dir + "/" + label + ".webm")
      await video.delete()
    }
  }
  const shot = async (p, name) => {
    if (dir) await p.screenshot({ path: dir + "/" + name + ".png" })
  }
  const pause = async (p, ms = 1800) => {
    if (dir) await p.waitForTimeout(ms)
  }
  async function move(p, el, block = "center") {
    await el.evaluate((node, block) => node.scrollIntoView({ block, behavior: "instant" }), block)
  }
  async function check(p) {
    assert.ok(
      await p.evaluate(() => {
        const ids = Array.from(document.querySelectorAll("[id]"), (e) => e.id)
        return (
          new Set(ids).size === ids.length &&
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("main a,summary")].every((a) => a.scrollWidth <= a.clientWidth + 1)
        )
      })
    )
  }
  const p = await open(1440)
  const nodes = p.locator("[data-node]")
  const reached = p.locator("[data-reached]")
  await expect(nodes).toHaveCount(3)
  const primary = p.locator('a[href="#join"]').first()
  const rest = await primary.boundingBox()
  assert.equal(rest.height, 52)
  assert.ok(rest.width > (await p.locator('a[href="#login"]').first().boundingBox()).width)
  const theme = await primary.evaluate((el) => {
    const probe = document.createElement("span")
    el.append(probe)
    probe.style.color = "var(--primary)"
    const fill = getComputedStyle(probe).color
    probe.style.color = "var(--primary-foreground)"
    const ink = getComputedStyle(probe).color
    probe.remove()
    return { fill, ink }
  })
  await expect(primary).toHaveCSS("background-color", theme.fill)
  const login = p.locator('a[href="#login"]').first()
  await login.hover()
  await expect(login).toHaveCSS("text-decoration-line", "none")
  await expect(login).toHaveCSS("color", theme.ink)
  assert.equal(await login.evaluate(el => getComputedStyle(el, "::before").backgroundColor), theme.fill)
  await primary.hover()
  await expect(primary).toHaveCSS("color", theme.fill)
  await p.mouse.down()
  await expect(primary).not.toHaveCSS("transform", "none")
  await p.mouse.move(1, 1)
  await p.mouse.up()
  const welcome = "Free · 250 points when you join"
  await expect(p.locator("small").filter({hasText:welcome})).toBeVisible()
  await expect(p.locator("details p").filter({hasText:welcome})).toHaveCount(1)
  await expect(p.getByText("Collect 10 stamps to your free meal")).toBeVisible()
  await expect(p.locator("[data-stamps] span")).toHaveCount(10)
  await expect(p.getByText("Your Silver benefits")).toBeVisible()
  await expect(p.locator("main")).toContainText("500 TND")
  await expect(p.locator("main")).toContainText("Start with 250 points.")
  await expect(p.locator("main")).toContainText(
    "Join free today. Every order moves you closer to your next level."
  )
  for (const hash of ["join", "login"]) {
    const link = p.locator('a[href="#' + hash + '"]').last()
    await link.focus()
    await expect(link).toBeFocused()
    await p.keyboard.press("Enter")
    await expect(p.locator("dialog[open] input")).toHaveCount(hash === "join" ? 4 : 1)
    await expect(p.getByRole("dialog")).toHaveAccessibleDescription(/.+/)
    const body = p.locator("dialog[open] form").locator("..")
    await expect.poll(() => body.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0)
    await expect(p.locator('dialog input[name="email"]')).toHaveAttribute("placeholder", /@/)
    await p.keyboard.press("Escape")
    await expect(p.locator("dialog[open]")).toHaveCount(0)
    await expect(link).toBeFocused()
  }
  for (const lang of ["en", "fr", "ar"]) {
    await p.locator("header select").selectOption(lang)
    await expect(p.locator("html")).toHaveAttribute("lang", lang)
    for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: 900 })
      await check(p)
      if (width === 320) {
        await p.evaluate(() => (document.documentElement.style.fontSize = "200%"))
        await expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        await p.evaluate(() => document.documentElement.style.removeProperty("font-size"))
      }
      const x = (await nodes.first().boundingBox()).x
      assert.equal(x > width / 2, lang === "ar")
      assert.equal((await nodes.last().boundingBox()).x, x)
    }
    await p.setViewportSize({ width: 1280, height: 900 })
    for (const [index, count] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [0, 1],
    ]) {
      await move(p, nodes.nth(index))
      await expect(reached).toHaveCount(count)
      await expect
        .poll(() =>
          nodes.evaluateAll((els, count) => {
            const style = getComputedStyle(els[0].parentElement.parentElement)
            const length = parseFloat(style.getPropertyValue("--length"))
            const ink = parseFloat(style.getPropertyValue("--progress"))
            const actual = els.at(-1).getBoundingClientRect().y - els[0].getBoundingClientRect().y
            return Math.abs(actual - length) < 1 && (count === 3 ? ink === length : ink > 0 && ink < length)
          }, count)
        )
        .toBe(true)
    }
  }
  await p.emulateMedia({ reducedMotion: "reduce" })
  await expect(reached).toHaveCount(3)
  await expect(primary).toHaveCSS("transition-duration", "0s")
  await shot(p, "28-reduced-rtl")
  await p.locator("header select").selectOption("en")
  await expect(p.locator("html")).toHaveAttribute("lang", "en")
  await p.setViewportSize({ width: 390, height: 844 })
  await p.evaluate(() => {
    document.documentElement.style.zoom = "150%"
  })
  await check(p)
  await expect
    .poll(async () =>
      Math.abs(
        (await p.locator("[data-rail]").boundingBox()).height -
          ((await nodes.last().boundingBox()).y - (await nodes.first().boundingBox()).y)
      )
    )
    .toBeLessThan(2)
  await close(p)
  console.log("PASS responsive layout, closing links, RTL, reverse progression and reduced motion")
  if (dir) await walkthroughs(open, close, shot, pause)
  const q = await open(1280)
  for (const [goal, kind, value, target, headline] of [
    [3, "dish", null, "test-dish", "a free Shakshuka"],
    [5, "fixed", 10000, null, "a 10 TND voucher"],
    [8, "percent", 1500, null, "a 15% discount"],
    [12, "category", null, "test-category", "a free dish from Breakfast"],
    [15, "choice", null, null, "a free dish of your choice"],
    [20],
    [1000000],
    [null],
  ]) {
    const id = "review-" + goal
    if (kind)
      await pool.query(
        "insert into reward_versions(id,definition,version,kind,value,target,days) values ($1,$1,1,$2,$3,$4,14)",
        [id, kind, value, target]
      )
    await pool.query("insert into loyalty_policies(id,goal,reward) values ($1,$2,$3)", [
      id,
      goal,
      kind ? id : null,
    ])
    await pool.query(
      "insert into tier_versions(id,policy,rank,threshold,bps) select id||$1,$1,rank,case when rank=1 then 175500 else threshold end,bps from tier_versions where policy='initial'",
      [id]
    )
    const presentation = {
      material: "silver",
      color: "#282239",
      ink: "#ffffff",
      names: { en: "Platinum", fr: "Platine", ar: "بلاتيني" },
      benefits: { en: "Priority reservations", fr: "Réservations prioritaires", ar: "أولوية الحجز" },
    }
    await pool.query(
      "insert into tier_versions(id,policy,rank,threshold,bps,presentation) values($1,$1,3,1500000,0,$2)",
      [id, presentation]
    )
    await pool.query("update club_settings set policy=$1,revision=revision+1", [id])
    await q.reload()
    await expect(q.locator("[data-node]")).toHaveCount(4)
    await expect(q.locator("main")).toContainText("175.500 TND")
    await expect(q.locator("main")).not.toContainText("Everything in")
    await expect(q.locator("[data-stamps] span")).toHaveCount(goal <= 24 ? goal || 0 : 0)
    if (goal) {
      if (headline) await expect(q.locator("h2").first()).toContainText(headline)
      await expect(q.locator("[data-stamps]")).toContainText(String(goal))
      await move(q, q.locator("[data-stamps]"))
      await pause(q, 1250)
      await shot(
        q,
        { 3: "06", 5: "07-12", 8: "08-13", 12: "10", 15: "10b", 20: "10c", 1000000: "11" }[goal] +
          "-" +
          goal +
          "-stamps"
      )
      if (goal === 5) {
        await q.locator('a[href="#stamp-terms"]').click()
        await expect(q.locator("#stamp-terms[open] summary")).toBeFocused()
        await move(q, q.locator("[data-node]").nth(1))
        await pause(q, 500)
        await shot(q, "30-fractional")
        await move(q, q.getByText("Your Platinum benefits"))
        await pause(q, 500)
        await shot(q, "18-platinum")
      }
      await q.setViewportSize({ width: 320, height: 800 })
      await check(q)
      if (goal === 8) {
        await q.locator("header select").selectOption("fr")
        await expect(q.locator("h2").first()).toContainText("une réduction de 15 %")
        await q.locator("header select").selectOption("ar")
        await expect(q.locator("h2").first()).toContainText("اجمع 8 أختام")
        await q.locator("header select").selectOption("en")
        await expect(q.locator("html")).toHaveAttribute("lang", "en")
      }
      if (goal === 3) {
        await pool.query("insert into reward_definitions(id,enabled) values ($1,false)", [id])
        await q.reload()
        await expect(q.locator("[data-stamps],#stamp-terms")).toHaveCount(0)
        await expect(q.locator("main")).not.toContainText("Shakshuka")
      }
      await q.setViewportSize({ width: 1280, height: 900 })
    } else {
      await expect(q.locator("[data-stamps],#stamp-terms")).toHaveCount(0)
      await expect(q.getByText("Your Platinum benefits")).toBeVisible()
      await pause(q, 900)
      await shot(q, "14-disabled")
    }
  }
  // Exercise the published projection at the longest labels without changing a member.
  await pool.query("update club_settings set brand=$1,revision=revision+1", ["Olive".repeat(12)])
  await pool.query(
    "update restaurant_catalogs set payload=jsonb_set(payload::jsonb,'{items,0,name,en}',to_jsonb($1::text))::text,revision=revision+1,price_reviewed_revision=null,price_reviewed_at=null",
    ["Rosemary".repeat(10)]
  )
  await pool.query(
    "insert into reward_versions(id,definition,version,kind,target,days) values ('long','long',1,'dish','test-dish',7)"
  )
  await pool.query("insert into loyalty_policies(id,goal,reward) values ('long',6,'long')")
  await pool.query(
    "insert into tier_versions(id,policy,rank,threshold,bps,presentation) select 'long'||id,'long',rank,case when rank=3 then 9000000000123 else threshold end,bps,jsonb_set(presentation,'{names,en}',to_jsonb($1::text)) from tier_versions where policy='review-5'",
    ["Reserve".repeat(9)]
  )
  await pool.query("update club_settings set policy='long',revision=revision+1")
  await q.setViewportSize({ width: 320, height: 800 })
  await q.reload()
  await expect(q.locator("main")).toContainText("Rosemary".repeat(10))
  await expect(q.locator("main")).toContainText("Reserve".repeat(9))
  await expect(q.locator("main")).toContainText("9,000,000,000.123 TND")
  await check(q)
  await pool.query(
    "update restaurant_catalogs set payload=jsonb_set(payload::jsonb,'{items,0,available}','false')::text,revision=revision+1"
  )
  await q.reload()
  await expect(q.locator("[data-stamps],#stamp-terms")).toHaveCount(0)
  await expect(q.locator("[data-node]")).toHaveCount(4)
  await close(q)
  assert.deepEqual(errors, [])
  console.log("PASS all published prize kinds, disabled stamps, additional non-inheriting tier and bounded goals")
}

// Deliberate dwell times below are for optional recordings only.
async function walkthroughs(open, close, shot, pause) {
  async function glide(p, el, speed = 400) {
    await el.evaluate(async (el, speed) => {
      const start = scrollY
      const target = Math.max(
        0,
        Math.min(
          document.documentElement.scrollHeight - innerHeight,
          start + el.getBoundingClientRect().top - innerHeight * 0.32
        )
      )
      const duration = Math.max(400, (Math.abs(target - start) * 1000) / speed)
      const t = performance.now()
      await new Promise((resolve) => {
        function step(now) {
          const x = Math.min(1, (now - t) / duration)
          scrollTo({ top: start + (target - start) * (0.5 - 0.5 * Math.cos(Math.PI * x)), behavior: "instant" })
          if (x === 1) resolve()
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
    }, speed)
    await pause(p, 1900)
  }
  for (const [width, lang, label] of [
    [1440, "en", "01-desktop"],
    [390, "en", "02-mobile"],
    [390, "ar", "04-arabic"],
  ]) {
    const p = await open(width, lang, label)
    const desktop = width === 1440
    await pause(p, 2600)
    await shot(p, lang === "ar" ? "26-arabic" : label)
    await glide(p, p.locator("[data-stamps]"))
    if (desktop) await shot(p, "05-09-default-ten")
    for (const [i, node] of (await p.locator("[data-node]").all()).entries()) {
      await glide(p, node)
      if (desktop) await shot(p, ["15-19-22-member", "16-20-29-silver", "17-21-gold"][i])
    }
    const faq = p.locator("summary").first()
    await glide(p, faq)
    await faq.click()
    await pause(p)
    if (desktop) await shot(p, "23-faq")
    await glide(p, p.locator('a[href="#join"]').last())
    if (desktop) await shot(p, "24-invitation")
    await close(p, label)
  }
  const p = await open(1280, "en", "03-timeline")
  const nodes = p.locator("[data-node]")
  await glide(p, nodes.first(), 700)
  await glide(p, nodes.last(), 145)
  await glide(p, nodes.first(), 145)
  await close(p, "03-timeline")
  const c = await open(1280, "en", "06-buttons-stamps")
  await pause(c)
  const join = c.locator('a[href="#join"]').first()
  await shot(c, "03-rest")
  await join.hover()
  await pause(c, 950)
  await shot(c, "04-hover")
  await c.mouse.down()
  await pause(c, 650)
  await shot(c, "04-pressed")
  await c.mouse.move(5, 5)
  await c.mouse.up()
  await glide(c, c.locator("[data-stamps]"), 220)
  await close(c, "06-buttons-stamps")
  const fr = await open(1280, "fr")
  await pause(fr, 900)
  await shot(fr, "25-french")
  await fr.emulateMedia({ colorScheme: "dark" })
  await fr.reload()
  await expect(fr.locator("html")).toHaveClass(/dark/)
  await pause(fr, 900)
  await shot(fr, "27-dark")
  await close(fr)
}
