import { holdReport, visibleLogout } from "./report-gate.mjs"
import assert from "node:assert/strict"
import { expect, firefox, webkit } from "@playwright/test"
import { join } from "node:path"

const endpoint = "**/api/admin/club/analytics?*"
const isReport = (r) => r.url().includes("/api/admin/club/analytics?")
const url = "/admin/club?section=overview"
const button = (page, name) => page.getByRole("button", { name, exact: true }).first()
const filter = (page) => page.locator('select:has(option[value="month"])')
const report = (page) => page.locator("[data-report]")
const frame = (page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
  )

// Record from the page event, independently of Playwright's return time.
async function observe(locator, action, select, record) {
  await locator.evaluate((control, select) => {
    control.addEventListener(
      select ? "change" : "click",
      () => {
        const start = performance.now()
        const sample = (window.sample = { skeleton: false })
        const previous = document.querySelector("[data-report]")
        const watch = new MutationObserver(() => {
          sample.feedback ??= performance.now() - start
          if (document.body.innerText.includes("Preparing report")) sample.skeleton = true
          const next = document.querySelector("[data-report]")
          if (next && next !== previous && next.getClientRects().length) {
            sample.dom = performance.now() - start
            watch.disconnect()
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                sample.visible = performance.now() - start
              })
            )
          }
        })
        watch.observe(document.querySelector("#admin-content"), {
          subtree: true,
          childList: true,
          attributes: true,
        })
      },
      { capture: true, once: true }
    )
    window.sample = null
  }, !!select)
  if (select) await locator.selectOption(select)
  else await locator.click()
  const page = locator.page()
  await page.waitForFunction(() => window.sample?.visible)
  record.push({ action, ...(await page.evaluate(() => window.sample)) })
}

async function navigation(page, record) {
  const select = filter(page),
    data = report(page)
  let count = 0
  page.on("request", (r) => {
    if (isReport(r)) count++
  })
  await page.addInitScript(() => {
    const real = Date.now
    window.offset = 0
    Date.now = () => real() + window.offset
    window.quality = { shift: 0, long: 0 }
    for (const type of ["layout-shift", "longtask"])
      if (PerformanceObserver.supportedEntryTypes.includes(type))
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (type === "longtask") window.quality.long += e.duration
            else if (!e.hadRecentInput) window.quality.shift += e.value
          }
        }).observe({ type, buffered: true })
  })
  const response = page.waitForResponse(isReport)
  await page.goto(url)
  await expect(data).toBeVisible()
  const first = await response
  assert.equal(first.status(), 200)
  assert.match(first.headers()["cache-control"], /private.*no-store/)
  const body = await first.json()
  const today = body.data.today
  assert.equal(body.data.people.registered, 10)
  const cold = await page.evaluate(() => performance.now())
  record.push({ action: "cold", ms: cold, count })
  assert.equal(count, 1)
  const customers = async () => {
    await button(page, "Customers").click()
    await expect(page.locator("[data-customer]").first()).toBeVisible()
  }
  await customers()
  await observe(button(page, "Overview"), "fresh", null, record)
  assert.equal(count, 1)
  assert.equal(record.at(-1).skeleton, false)
  const visited = new Set(["month"])
  for (const period of ["today", "yesterday", "today", "week", "month", "week", "today"]) {
    const prior = count
    await observe(select, period, period, record)
    const hit = visited.has(period)
    visited.add(period)
    assert.equal(count - prior, hit ? 0 : 1)
    record.at(-1).requests = count - prior
  }
  const dates = page.locator("input[type=date]")
  async function custom() {
    await select.selectOption("custom")
    await dates.first().fill(today)
    await dates.last().fill(today)
    await button(page, "Apply").click()
    await expect(data).toBeVisible()
  }
  await custom()
  await select.selectOption("today")
  await expect(data).toBeVisible()
  const prior = count
  await custom()
  assert.equal(count, prior)
  await holdReport(
    page,
    () => button(page, "Next").click(),
    async () => {
      await expect(data).toHaveCount(0)
    }
  )
  await expect(button(page, "Previous")).toBeVisible()
  const next = count
  await observe(button(page, "Previous"), "campaignReturn", null, record)
  assert.equal(count, next)
  await expect(button(page, "Next")).toBeVisible()
  await select.selectOption("today")
  await expect(data).toBeVisible()
  await customers()
  await page.goBack()
  await expect(data).toBeVisible()
  await page.goForward()
  await expect(page.locator("[data-customer]").first()).toBeVisible()
  await button(page, "Overview").click()
  await expect(data).toBeVisible()
  record.push({ action: "navigation", count, ...(await page.evaluate(() => window.quality)) })
  return { customers, count: () => count }
}

async function refreshes(page, record, { customers, count }, dir) {
  const data = report(page),
    refresh = button(page, "Refresh")
  for (const lag of [100, 300, 1000, 3000]) {
    await customers()
    const prior = count()
    await page.evaluate(() => {
      window.offset += 31000
    })
    const begin = performance.now()
    await holdReport(
      page,
      () => observe(button(page, "Overview"), "stale", null, record),
      async () => {
        await expect(data).toBeVisible()
        await expect(page.locator('[aria-busy="true"]').filter({ has: data })).toBeVisible()
        assert.equal(record.at(-1).skeleton, false)
        if (lag === 3000) await page.screenshot({ path: join(dir, "refresh.png") })
      },
      { delay: lag }
    )
    const sample = record.at(-1)
    sample.lag = lag
    await expect(page.locator('[aria-busy="true"]').filter({ has: data })).toHaveCount(0)
    sample.complete = performance.now() - begin
    assert.equal(count() - prior, 1)
  }
  await data.evaluate((el) => {
    window.retained = el
    window.losses = 0
    const observer = new MutationObserver(() => {
      if (!el.isConnected) window.losses++
    })
    observer.observe(el.parentElement, { childList: true })
  })
  const prior = count()
  await refresh.focus()
  await holdReport(
    page,
    () =>
      refresh.evaluate((el) => {
        for (let i = 0; i < 6; i++) el.click()
      }),
    async () => {
      await expect(data).toBeVisible()
      assert.equal(count() - prior, 1)
    },
    { status: 503 }
  )
  await expect(page.getByText(/figures may be outdated/)).toBeVisible()
  await expect(refresh).toBeFocused()
  assert.equal(count() - prior, 1)
  await page.screenshot({ path: join(dir, "degraded.png") })
  const explicit = performance.now()
  await refresh.press("Enter")
  await expect(page.getByText(/figures may be outdated/)).toHaveCount(0)
  await expect(page.locator('[aria-busy="true"]').filter({ has: data })).toHaveCount(0)
  assert.ok(await data.evaluate((el) => window.retained === el && window.losses === 0))
  record.push({
    action: "burst",
    recovery: performance.now() - explicit,
    signals: 6,
    requests: count() - prior - 1,
    losses: 0,
  })
  await page.reload()
  await expect(filter(page)).toHaveValue("today")
  await expect(data).toBeVisible()
  await page.route(endpoint, (route) => route.fulfill({ status: 500 }), { times: 1 })
  await filter(page).selectOption("lastMonth")
  await expect(page.getByText(/Report unavailable/)).toBeVisible()
  await expect(data).toHaveCount(0)
  await refresh.click()
  await expect(data).toBeVisible()
  let selected
  await holdReport(
    page,
    () => filter(page).selectOption("week"),
    async () => {
      await expect(data).toHaveCount(0)
      await filter(page).selectOption("today")
      await expect(data).toBeVisible()
      selected = await data.locator("bdi").first().textContent()
    },
    { cancelled: true }
  )
  await frame(page)
  assert.equal(await data.locator("bdi").first().textContent(), selected)
}

async function privacy(page, record, dir) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await page.locator("header select").selectOption("fr")
  await expect(report(page)).toBeVisible()
  await page.screenshot({ path: join(dir, "mobile-fr.png") })
  await page.locator("header select").selectOption("ar")
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
  await button(page, "العملاء").click()
  await expect(page.locator("[data-customer]").first()).toBeVisible()
  await button(page, "نظرة عامة").click()
  await expect(report(page)).toBeVisible()
  await page.screenshot({ path: join(dir, "mobile-ar.png") })
  await page.locator("header select").selectOption("en")
  await page.setViewportSize({ width: 1440, height: 900 })
  const peer = await page.context().newPage()
  await peer.goto(url)
  await expect(report(peer)).toBeVisible()
  await visibleLogout(page, peer, record, dir, "chromium")
  assert.ok(
    await page.evaluate(
      () =>
        ![...Object.values(localStorage), ...Object.values(sessionStorage)].some(
          (v) => v.includes('"campaigns":') || v.includes('"money":')
        )
    )
  )
  record.push({ action: "logout", protectedReports: 0 })
}

export async function verifyOverview({ browser, baseURL, cookies, pool, dir, record, password }) {
  const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } }
  if (process.argv.includes("--sidebar")) {
    const { sidebar } = await import("./sidebar.mjs")
    return sidebar({ browser, options, cookies, record, dir, password, pool })
  }
  await pool.query(
    `insert into campaigns(id,created_at,revision,name,content,reward,state,zone,due,cutoff)
 select 'review'||i,$1::bigint-i,1,'Lunch '||i,'{}','small','published','Africa/Tunis',$1::bigint,$1::bigint-i from generate_series(1,9)i`,
    [Date.now()]
  )
  if (process.argv.includes("--midnight")) {
    const { midnight } = await import("./midnight.mjs")
    return midnight({ browser, options, cookies, dir, record, pool })
  }
  const video = process.argv.includes("--video")
  const context = await browser.newContext({
    ...options,
    ...(video && { recordVideo: { dir, size: options.viewport } }),
  })
  await context.addCookies(cookies)
  const page = await context.newPage()
  try {
    if (process.argv.includes("--boundaries")) {
      assert.ok(!video)
      return await boundaries(page, pool, record, password)
    }
    const actions = await navigation(page, record)
    await refreshes(page, record, actions, dir)
    if (process.argv.includes("--engines")) {
      for (const engine of [firefox, webkit]) {
        const other = await engine.launch()
        try {
          const ctx = await other.newContext(options)
          await ctx.addCookies(cookies)
          const evidence = []
          await navigation(await ctx.newPage(), evidence)
          record.push({ action: engine.name(), evidence })
        } finally {
          await other.close()
        }
      }
    }
    await privacy(page, record, dir)
  } finally {
    await context.close()
    if (video) await page.video().saveAs(join(dir, "overview.webm"))
  }
}

// Run separately to give this fixture its own real report rate budget.
async function boundaries(page, pool, record, password) {
  const data = report(page)
  let count = 0
  page.on("request", (r) => {
    if (isReport(r)) count++
  })
  const first = page.waitForResponse(isReport)
  await page.goto(url)
  await expect(data).toBeVisible()
  const before = (await (await first).json()).data.money.linked
  const { sale } = await import("../integration/loyalty.mjs")
  await pool.query(sale("evidence", 4200, new Date().toISOString(), { member: "diner20" }))
  const updated = page.waitForResponse(isReport)
  await button(page, "Refresh").click()
  const after = (await (await updated).json()).data.money.linked
  assert.equal(after - before, 4200)
  await expect(data).toContainText("4.200 TND")
  record.push({ action: "settled", before, after })
  const prior = count
  const transition = (type) =>
    page.evaluate(
      (type) => window.dispatchEvent(new PageTransitionEvent(type, { persisted: true })),
      type
    )
  await transition("pagehide")
  await expect(data).toHaveCount(0)
  await transition("pageshow")
  await expect(data).toContainText("4.200 TND")
  assert.equal(count, prior + 1)
  await page.route(endpoint, (r) => r.abort("internetdisconnected"), { times: 1 })
  await button(page, "Refresh").click()
  await expect(page.getByText(/figures may be outdated/)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect(page.getByText(/figures may be outdated/)).toHaveCount(0)
  await expect(page.locator('[aria-busy="true"]').filter({ has: data })).toHaveCount(0)
  await expect(data).toContainText("4.200 TND")
  await holdReport(
    page,
    () => filter(page).selectOption("yesterday"),
    async () => {
      await expect(data).toHaveCount(0)
      await button(page, "Customers").click()
      await expect(page.locator("[data-customer]").first()).toBeVisible()
    },
    { status: 401, cancelled: true }
  )
  await button(page, "Overview").click()
  await expect(data).toBeVisible()
  // Advance only the deadlines in genuine server envelopes.
  async function shortDeadline(change) {
    await page.route(
      endpoint,
      async (route) => {
        const response = await route.fetch()
        const json = await response.json()
        change(json)
        await route.fulfill({ response, json })
      },
      { times: 1 }
    )
    await page.reload()
    await expect(data).toBeVisible()
  }
  const baseline = count
  await shortDeadline((json) => {
    json.data.midnight = json.data.at + 1500
  })
  await expect.poll(() => count).toBe(baseline + 2)
  await expect(data).toBeVisible()
  await shortDeadline((json) => {
    json.expiresAt = Date.now() + 1500
  })
  await expect(data).toHaveCount(0)
  await page.reload()
  await expect(data).toBeVisible()
  await page.context().clearCookies()
  const peer = await page.context().newPage()
  await peer.goto("/admin/login")
  await peer.locator("input[type=password]").fill(password)
  await peer.getByRole("button", { name: "Sign in" }).click()
  await peer.locator("[data-service-table]").first().waitFor()
  await expect(data).toHaveCount(0)
  await page.reload()
  await expect(data).toBeVisible()
  await page.route(endpoint, (route) => route.fulfill({ status: 401 }), { times: 1 })
  await button(page, "Refresh").click()
  await expect(data).toHaveCount(0)
  record.push({ action: "boundaries", count, protectedReports: await data.count() })
}
