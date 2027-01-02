import { bounded } from "./directory-corrective.mjs"
import { holdDecoded } from "./customer-reads.mjs"
import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { setTimeout as delay } from "node:timers/promises"

export async function continuity(p, shot, base, password) {
  p.setDefaultTimeout(8000)
  const button = name => p.getByRole("button", { name, exact: true }).first()
  const report = p.locator("[data-report]")
  const period = p.locator("select:has(option[value=yesterday])")
  const first = p.locator("[data-customer]").first()
  const search = p.locator("[name=q]")
  const analytics = "**/api/admin/club/analytics?**"
  const club = "**/api/admin/club"
  const retain = async (...locators) => {
    const handles = await Promise.all(locators.map(l => l.elementHandle({ timeout: 5000 })))
    return async () => {
      for (const [i, handle] of handles.entries())
        assert.ok(await locators[i].evaluate((node, old) => node === old && node.isConnected, handle))
    }
  }
  async function hold(pattern, action, inspect, ms = 300, fail = false) {
    const gate = Promise.withResolvers()
    const started = Promise.withResolvers()
    await p.route(pattern, async route => {
      started.resolve()
      await gate.promise
      if (fail) await route.fulfill({ status: 503 })
      else await route.continue()
    }, { times: 1 })
    try {
      await action()
      await bounded(p, started.promise, "held read")
      await Promise.all([delay(ms), inspect()])
    } finally {
      gate.resolve()
    }
  }

  const shell = await retain(p.locator("#admin-nav"), p.locator("header").first())
  let documents = 0, flights = 0
  p.on("request", r => {
    if (r.resourceType() === "document") documents++
    if (r.headers().rsc) flights++
  })
  const heading = p.locator("#report-finance")
  const title = p.locator("#report-details dt").first()
  let dashboard
  await hold(analytics, () => button("Overview").click(), async () => {
    await expect(p.getByText("Preparing report…")).toBeAttached()
    await shot("01-initial")
    await expect(title).toBeVisible()
    await expect(report).toHaveCount(0)
    dashboard = await retain(period, heading, title, p.locator("#report-details table thead").first())
    await heading.scrollIntoViewIfNeeded()
    await shot("02-values")
    await p.evaluate(() => window.scrollTo(0, 0))
  }, 3000)
  await expect(report).toBeVisible()
  await dashboard()
  await shot("03-loaded")

  await hold(analytics, () => period.selectOption("today"), async () => {
    await dashboard()
    await expect(report).toHaveCount(0)
    await expect(p.locator("#report-details dd").first()).toHaveText("")
    await shot("04-period")
  }, 1000)
  await expect(report).toBeVisible()
  await dashboard()
  await hold(analytics, () => period.selectOption("yesterday"), dashboard, 300, true)
  await expect(p.getByText(/Report unavailable/)).toBeVisible()
  await shot("05-error")
  await button("Refresh").click()
  await expect(report).toBeVisible()
  await dashboard()
  await hold(analytics, () => period.selectOption("week"), async () => {
    await period.selectOption("today")
    await expect(report).toBeVisible()
  })
  await dashboard()
  await expect(period).toHaveValue("today")
  await hold(analytics, () => button("Refresh").click(), async () => {
    await expect(report).toBeVisible()
    await dashboard()
  })
  await expect(p.getByText("Preparing report…")).toHaveCount(0)
  let toolbar
  await hold(club, () => button("Customers").click(), async () => {
    await expect(search).toBeEditable()
    toolbar = await retain(search, button("More filters"), p.locator("main thead").first())
    await expect(first).toHaveCount(0)
    await shot("06-directory")
    const language = p.locator("header select").first()
    await language.selectOption("fr")
    await expect(button("Clients")).toBeVisible()
    await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await expect(p.locator("html")).toHaveClass(/dark/)
    await shot("07-dark-fr")
    await language.selectOption("ar")
    await expect(p.locator("[data-admin-root]")).toHaveAttribute("dir", "rtl")
    await shot("08-rtl")
    for (const width of [320,390,768,1024,1366,1920]) {
      await p.setViewportSize({ width, height: 844 })
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (width === 390) await shot("09-mobile")
    }
    await p.setViewportSize({ width: 1440, height: 960 })
    const style = await p.addStyleTag({ content: "html{font-size:125%!important;zoom:1.1}" })
    await expect(search).toBeVisible()
    await style.evaluate(el => el.remove())
    await language.selectOption("en")
    await p.emulateMedia({ colorScheme: "light" })
  }, 1000)
  await expect(first).toBeVisible()
  await toolbar()
  const submit = async text => {
    await search.fill(text)
    await search.press("Enter")
  }
  await hold(club, () => submit("Amal 2"), async () => {
    await toolbar()
    await expect(first).toHaveCount(0)
    await expect(search).toBeFocused()
    await shot("10-query")
  })
  await expect(first).toContainText("Amal 2")
  await expect(search).toBeFocused()
  await hold(club, () => submit("Amal 1"), async () => {
    await submit("Amal 2")
    await expect(first).toContainText("Amal 2")
  })
  await toolbar()
  await p.clock.setFixedTime(new Date(Date.now() + 17000))
  await hold(club, () => p.evaluate(() => window.dispatchEvent(new Event("focus"))), async () => {
    await expect(first).toContainText("Amal 2")
    await toolbar()
    await expect(p.locator("main table")).toHaveAttribute("aria-busy", "true")
    await expect(p.getByText("Updating customers…")).toBeVisible()
    await shot("11-refresh")
  }, 1000)
  const name = await first.locator("bdi").first().innerText()
  let profile
  await hold(club, () => first.click(), async () => {
    profile = await retain(button("Back to customers"), p.getByText("Contact details"), p.getByText("Phone", { exact: true }))
    await expect(button("Birthday")).toBeDisabled()
    await expect(p.locator("[data-profile]")).toHaveCount(0)
    await shot("12-profile")
  }, 1000)
  await expect(p.locator("[data-profile]")).toHaveText(name)
  await profile()
  await shot("13-populated")
  await button("Birthday").click()
  const date = p.locator("input[name=birthday]")
  let form
  await hold(club, () => button("Correct birthday").click(), async () => {
    await expect(date).toBeDisabled()
    await expect(date).not.toHaveAttribute("required")
    form = await retain(date, p.locator("input[name=reason]"))
    await date.scrollIntoViewIfNeeded()
    await shot("14-fields")
  })
  await expect(date).toHaveValue("2000-02-29")
  await expect(date).toBeEditable()
  await form()
  const reason = p.locator("input[name=reason]")
  await reason.fill("Check date")
  const session = p.waitForResponse(r => r.url().endsWith("/api/me"))
  await p.evaluate(() => window.dispatchEvent(new Event("online")))
  await session
  await form()
  await expect(reason).toHaveValue("Check date")
  await expect(reason).toBeFocused()
  await button("Back to customers").click()
  await p.getByRole("dialog").getByRole("button", { name: "Cancel" }).click()
  await expect(reason).toHaveValue("Check date")
  await button("Back to customers").click()
  await p.getByRole("dialog").getByRole("button", { name: "Discard changes" }).click()
  await expect(search).toHaveValue("Amal 2")
  await expect(first).toBeFocused()
  const obsolete = await holdDecoded(p, "summary")
  await p.locator("[data-customer]").nth(1).click()
  await obsolete.started()
  await expect(p.locator("[data-profile]")).toHaveCount(0)
  await button("Back to customers").click()
  await first.click()
  await expect(p.locator("[data-profile]")).toHaveText(name)
  await obsolete.finish()
  await expect(p.locator("[data-profile]")).toHaveText(name)
  await button("Back to customers").click()
  await expect(first).toBeVisible()
  await button("More filters").click()
  await p.selectOption("[name=level]", "legacy:0")
  await button("Apply filters").click()
  await expect(first).toBeVisible()
  console.log("Club sections", { documents, flights })
  await shell()
  // A committed URL precedes the operational read. Finish that read before
  // traversing history so WebKit can release the outgoing response cleanly.
  async function visitTables(navigate) {
    const [response] = await Promise.all([
      p.waitForResponse(r => r.url().includes("/api/admin/tables/overview?")),
      navigate(),
    ])
    assert.equal(response.status(), 200)
    await bounded(p, response.finished(), "Tables overview")
    await p.waitForURL("**/admin/tables")
    await expect(p.locator("[data-service-table]").first()).toBeVisible()
  }
  await visitTables(() => p.locator('#admin-nav a[href$="/tables"]').click())
  await shell()
  console.log("Sidebar", { documents, flights })
  await p.goBack()
  await expect(search).toBeVisible()
  await shell()
  await visitTables(() => p.goForward())
  await shell()
  await p.goBack()
  await expect(search).toBeVisible()
  assert.equal(documents, 0)
  console.log("Internal navigation", { documents, flights })
  await expect(first).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event("pagehide")))
  await expect(first).toHaveCount(0)
  await p.evaluate(() => window.dispatchEvent(new Event("pageshow")))
  await expect(first).toBeVisible()
  const peer = await p.context().newPage()
  await peer.goto(base + "/admin/club")
  await peer.getByRole("button", { name: "Account", exact: true }).click()
  const late = await holdDecoded(p)
  await submit("Amal 13")
  await late.started()
  await peer.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(button("Reload")).toBeVisible()
  await late.finish()
  await expect(first).toHaveCount(0)
  await expect(peer.locator("input[type=password]")).toBeVisible()
  await peer.close()
  await Promise.all([p.waitForEvent("domcontentloaded"), button("Reload").click()])
  await p.locator("input[type=password]").fill(password)
  await button("Sign in").click()
  await expect(p.locator("#admin-nav")).toBeVisible()
  // Sign-in lands on Tables. The shell alone cannot signal completion.
  await expect(p.locator("[data-service-table]").first()).toBeVisible()
  await p.goto(base + "/admin/club?section=customers")
  await expect(first).toBeVisible()
  await expect(search).toHaveValue("")
  await p.reload()
  await expect(first).toBeVisible()
  await expect(search).toHaveValue("")
  console.log("Deep link and reload", { documents, flights })
}
