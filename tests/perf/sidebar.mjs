import { amountOf, holdReport, visibleLogout } from "./report-gate.mjs"
import assert from "node:assert/strict"
import { expect, firefox, webkit } from "@playwright/test"
import { join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { delivery, install } from "./browser.mjs"

const report = "[data-report]"
const group = ["tables", "orders", "menu"]
const routes = [...group, "history", "restaurant"]
const isReport = (r) => r.url().includes("/club/analytics?")
async function journey(
  browser,
  options,
  cookies,
  record,
  dir,
  engine,
  expected,
  replacement,
  settle
) {
  const video = process.argv.includes("--video")
  const context = await browser.newContext({
    ...options,
    ...(video && { recordVideo: { dir, size: options.viewport } }),
  })
  await context.addCookies(cookies)
  const page = await context.newPage()
  const data = page.locator(report)
  const target = {
    tables: "[data-service-table]",
    menu: "[data-product]",
    orders: "#admin-content [role=group]",
    history: "#admin-content h1",
    restaurant: "#ordering",
    club: "#admin-content nav button",
  }
  const tab = (i) => page.locator("#admin-content nav button").nth(i)
  const side = (k) => page.locator('#admin-nav a[href$="/' + k + '"]')
  let count = 0,
    catalog = 0,
    reviews = 0
  page.on("request", (r) => {
    if (isReport(r)) count++
    if (new URL(r.url()).pathname === "/api/admin/catalog") catalog++
    if (r.url().endsWith("/catalog/review")) reviews++
  })
  const trace = engine === "chromium" ? await context.newCDPSession(page) : null
  await trace?.send("Performance.enable")
  async function stats(label) {
    if (!trace) return
    await trace.send("HeapProfiler.collectGarbage")
    const metrics = (await trace.send("Performance.getMetrics")).metrics
    const used = Object.fromEntries(
      metrics
        .filter((m) =>
          [
            "JSHeapUsedSize",
            "Nodes",
            "JSEventListeners",
            "ScriptDuration",
            "TaskDuration",
          ].includes(m.name)
        )
        .map((m) => [m.name, m.value])
    )
    record.push({ action: "stats", label, ...used, ...(await page.evaluate(delivery)) })
  }
  async function go(k) {
    const start = performance.now()
    await side(k).click()
    await expect(side(k)).toHaveAttribute("aria-current", "page")
    await expect(page.locator(target[k]).first()).toBeVisible()
    if (k === "club") await expect(tab(5)).toHaveAttribute("aria-current", "page")
    return performance.now() - start
  }
  async function restore(via) {
    const prior = count
    const path = []
    for (const k of via) path.push(await go(k))
    await expect(data).toHaveCount(0)
    const club = await go("club")
    const before = await page.evaluate(() => window.nav === document.querySelector("#admin-nav"))
    assert.ok(before)
    await tab(0).evaluate((el) => {
      window.measure = null
      el.addEventListener(
        "click",
        () => {
          const start = performance.now()
          const sample = { skeleton: false }
          const observer = new MutationObserver(() => {
            const root = document.querySelector("#admin-content")
            sample.skeleton ||= !!root.querySelector("[role=status] [aria-hidden]")
            const next = root.querySelector("[data-report]")
            if (!next || !next.getClientRects().length) return
            sample.dom = performance.now() - start
            observer.disconnect()
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                sample.visible = performance.now() - start
                window.measure = sample
              })
            )
          })
          observer.observe(document.querySelector("#admin-content"), {
            subtree: true,
            childList: true,
            attributes: true,
          })
        },
        { once: true, capture: true }
      )
    })
    await tab(0).click()
    await page.waitForFunction(() => window.measure)
    const m = await page.evaluate(() => window.measure)
    await expect(page.locator('select:has(option[value="today"])')).toHaveValue("today")
    await expect(data.locator("dd bdi").first()).toHaveText(amount)
    record.push({
      action: "return",
      via: via.join("-"),
      engine,
      path,
      club,
      reads: count - prior,
      ...m,
    })
    assert.equal(count - prior, 0, "analytics requests on fresh sidebar return")
    assert.equal(m.skeleton, false)
  }
  let amount
  try {
    await page.addInitScript(install)
    await page.addInitScript(() => {
      sessionStorage.setItem("club-report-period", "period=today")
      const now = Date.now
      window.age = 0
      Date.now = () => now() + window.age
    })
    const first = page.waitForResponse(isReport)
    await page.goto("/admin/club?section=overview")
    await expect(data).toBeVisible()
    await page.evaluate(() => {
      window.nav = document.querySelector("#admin-nav")
    })
    amount = await data.locator("dd bdi").first().textContent()
    assert.equal(count, 1)
    record.push({ action: "cold", engine, ms: await page.evaluate(() => performance.now()) })
    await stats("start")
    if (process.argv.includes("--batch")) {
      for (let i = 1; i <= 20; i++) {
        await restore(group)
        if (i % 10 === 0) await stats(i)
      }
      return
    }
    if (process.argv.includes("--routes")) {
      for (let i = 0; i < 4; i++) for (const k of routes) await restore([k])
      return
    }
    if (video) {
      await page.route(
        "**/api/admin/club/analytics?*",
        async (r) => {
          await wait(1500)
          await r.continue()
        },
        { times: 1 }
      )
    }
    for (const k of routes) {
      await restore([k])
      if (k === "tables" && video) await page.unroute("**/api/admin/club/analytics?*")
    }
    await restore(group)
    await stats("routes")
    for (let i = 1; i <= 5; i++) {
      const n = count
      await tab(i).click()
      await expect(
        page
          .locator(
            i === 4
              ? "#admin-content article, #admin-content button:not(nav button)"
              : "#admin-content fieldset"
          )
          .first()
      ).toBeVisible()
      await tab(0).click()
      await expect(data).toBeVisible()
      assert.equal(count, n)
    }
    const n = count
    await go("tables")
    await page.goBack()
    await expect(data).toBeVisible()
    await go("orders")
    await page.goBack()
    await expect(data).toBeVisible()
    await page.goForward()
    await expect(page.locator(target.orders).first()).toBeVisible()
    await page.goBack()
    await expect(data).toBeVisible()
    record.push({ action: "history", reads: count - n })
    assert.equal(count - n, 0)
    const base = catalog,
      priorReviews = reviews
    for (const k of ["menu", ...group.slice(0, 2), "club", "menu"]) await go(k)
    assert.equal(catalog, base)
    record.push({ action: "menu", reads: catalog - base, reviews: reviews - priorReviews })
    await go("club")
    await tab(0).click()
    await expect(data).toBeVisible()
    if (engine === "chromium") {
      await page.locator('[aria-controls="admin-nav"]').click()
      await restore(["tables"])
      await page.locator("header select").selectOption("fr")
      amount = await data.locator("dd bdi").first().textContent()
      await restore(["menu"])
      await page.setViewportSize({ width: 390, height: 844 })
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
      await page.locator("header select").selectOption("ar")
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
      amount = await data.locator("dd bdi").first().textContent()
      await restore(["orders"])
      await page.screenshot({ path: join(dir, "mobile.png") })
      await page.locator("header select").selectOption("en")
      await page.setViewportSize(options.viewport)
      amount = await data.locator("dd bdi").first().textContent()
    }
    const initial = await (await first).json()
    const before = count
    const previous = await amountOf(page).innerText()
    assert.equal(previous, expected)
    const date = await data.locator("bdi").first().innerText()
    const shot = (name) => page.screenshot({ path: join(dir, engine + "-" + name + ".png") })
    await shot("fresh")
    await go("tables")
    await page.evaluate(() => {
      window.age = 31000
      window.dispatchEvent(new Event("focus"))
    })
    await settle()
    assert.equal(count, before)
    const busy = page.locator('[aria-busy="true"]').filter({ has: data })
    const selection = page.locator('select:has(option[value="today"])')
    await holdReport(
      page,
      async () => {
        await go("club")
        await tab(0).click()
      },
      async ({ data: next, expiresAt }, query) => {
        assert.equal(query, "?period=today")
        assert.equal(next.today, initial.data.today)
        assert.ok(next.midnight > next.at + 31000 && expiresAt > Date.now() + 31000)
        assert.equal(next.money.linked, initial.data.money.linked + 1000)
        await expect(data).toBeVisible()
        await expect(amountOf(page)).toHaveText(previous)
        await expect(data.locator("bdi").first()).toHaveText(date)
        await expect(selection).toHaveValue("today")
        await expect(busy).toBeVisible()
        await expect(page.locator("#admin-content [role=status] [aria-hidden]")).toHaveCount(0)
        await shot("stale")
        assert.equal(count, before + 1)
        record.push({ action: "blocked", engine, query, previous, reads: count - before })
      }
    )
    await expect(amountOf(page)).toHaveText(replacement)
    await expect(busy).toHaveCount(0)
    await expect(selection).toHaveValue("today")
    await shot("updated")
    assert.equal(count, before + 1)
    record.push({ action: "reconciled", engine, replacement, reads: count - before })
    // A stale read that loses its last observer must not win after navigation.
    await go("tables")
    await page.evaluate(() => {
      window.age += 31000
    })
    await go("club")
    await holdReport(
      page,
      () => tab(0).click(),
      async () => {
        await expect(amountOf(page)).toHaveText(replacement)
        await expect(busy).toBeVisible()
        await go("menu")
        await expect(data).toHaveCount(0)
      },
      { cancelled: true }
    )
    assert.equal(count, before + 2)
    await go("club")
    await tab(0).click()
    await expect(amountOf(page)).toHaveText(replacement)
    await expect(busy).toHaveCount(0)
    assert.equal(count, before + 3)
    await page.reload()
    await expect(data).toBeVisible()
    assert.equal(count, before + 4)
    await go("menu")
    await page.evaluate(() => {
      window.age = 301000
    })
    await go("club")
    await holdReport(
      page,
      () => tab(0).press("Enter"),
      async () => {
        await expect(data).toHaveCount(0)
      }
    )
    await expect(data).toBeVisible()
    assert.equal(count, before + 5)
    record.push({ action: "discard", engine })
  } finally {
    await context.close()
    if (video) await page.video().saveAs(join(dir, engine + "-sidebar.webm"))
  }
}
async function session(browser, options, cookies, record, dir, engine, password) {
  const video = process.argv.includes("--video") && engine === "chromium"
  const ctx = await browser.newContext({
    ...options,
    ...(video && { recordVideo: { dir, size: options.viewport } }),
  })
  await ctx.addCookies(cookies)
  const page = await ctx.newPage()
  const url = "/admin/club?section=overview"
  const data = page.locator(report)
  let requests = 0
  page.on("request", (r) => {
    if (isReport(r)) requests++
  })
  async function logout() {
    await page.getByRole("button", { name: "Account", exact: true }).click()
    await page.getByRole("button", { name: "Sign out", exact: true }).click()
    await expect(data).toHaveCount(0)
  }
  try {
    await page.goto(url)
    await expect(data).toBeVisible()
    await page.route("**/api/auth/signout", (route) => route.abort(), { times: 1 })
    await logout()
    await page.reload()
    await expect(data).toBeVisible()
    assert.equal(requests, 2)
    const peer = await ctx.newPage()
    await peer.goto(url)
    await peer.getByRole("button", { name: "Customers", exact: true }).click()
    await expect(peer.locator("[data-customer]").first()).toBeVisible()
    await peer.getByRole("button", { name: "Overview", exact: true }).click()
    await expect(peer.locator(report)).toBeVisible()
    await expect(amountOf(peer)).toHaveText("4.200 TND")
    await visibleLogout(peer, page, record, dir, engine)
    await peer.goBack()
    await expect(peer).toHaveURL(/section=customers/)
    await expect(peer.locator(report)).toHaveCount(0)
    await peer.goForward()
    await expect(peer).toHaveURL(/section=overview/)
    await expect(peer.locator(report)).toHaveCount(0)
    await expect(page.locator("input[type=password]")).toBeVisible()
    // Keep credential entry off camera.
    const fresh = await browser.newContext(options)
    try {
      const sign = await fresh.newPage()
      await sign.goto("/admin/login")
      await sign.locator("input[type=password]").fill(password)
      await sign.getByRole("button", { name: "Sign in" }).click()
      await sign.locator("[data-service-table]").first().waitFor()
      await ctx.addCookies(await fresh.cookies())
    } finally {
      await fresh.close()
    }
    await holdReport(
      page,
      () => page.goto(url),
      async () => {
        await expect(data).toHaveCount(0)
      }
    )
    await expect(amountOf(page)).toHaveText("4.200 TND")
    assert.equal(requests, 3)
    await expect(peer.locator(report)).toHaveCount(0)
    record.push({ action: "reauth", engine, requests })
    for (const [section, path] of [
      ["tables", "**/api/admin/tables/overview?*"],
      ["orders", "**/api/admin/dine-in/orders/summary"],
    ]) {
      const before = requests
      await page.route(path, (route) => route.fulfill({ status: 401 }))
      const denied = page.waitForResponse((r) => r.status() === 401)
      await page.locator('#admin-nav a[href$="/' + section + '"]').click()
      await denied
      // Response headers can precede the component processing the rejection.
      const failure =
        section === "tables"
          ? page.locator("#admin-content [role=alert]")
          : page.getByText("Order summary is temporarily unavailable.", { exact: true })
      await expect(failure).toBeVisible()
      await expect(data).toHaveCount(0)
      await page.goBack()
      await expect(page.locator("#admin-content [role=alert]")).toBeVisible()
      await expect(data).toHaveCount(0)
      assert.equal(requests, before)
      await page.unroute(path)
      await page.reload()
      await expect(data).toBeVisible()
      assert.equal(requests, before + 1)
      record.push({ action: "inactive-denial", section, engine })
    }
    return await ctx.cookies()
  } finally {
    await ctx.close()
    if (video) await page.video().saveAs(join(dir, "session.webm"))
  }
}

export async function sidebar({ browser, options, cookies, record, dir, password, pool }) {
  const { sale } = await import("../integration/loyalty.mjs")
  const settle = (id, total) =>
    pool.query(sale(id, total, new Date().toISOString(), { member: "diner20" }))
  let whole = 4
  if (!process.argv.includes("--batch") && !process.argv.includes("--routes"))
    await settle("initial", 4200)
  async function run(b, e) {
    if (process.argv.includes("--session")) {
      cookies = await session(b, options, cookies, record, dir, e, password)
    } else {
      await journey(
        b,
        options,
        cookies,
        record,
        dir,
        e,
        whole + ".200 TND",
        whole + 1 + ".200 TND",
        () => settle("delta" + whole, 1000)
      )
      whole++
    }
  }
  await run(browser, "chromium")
  if (process.argv.includes("--engines"))
    for (const e of [firefox, webkit]) {
      const other = await e.launch()
      try {
        await run(other, e.name())
      } finally {
        await other.close()
      }
    }
}
