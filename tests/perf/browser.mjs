import assert from "node:assert/strict"
import { setTimeout as wait } from "node:timers/promises"
import { runStep } from "./metrics.mjs"

// All interaction offsets use the page's own monotonic clock.
export function install() {
  const metrics = (window.lab = { long: 0, cls: 0 })
  for (const type of ["longtask", "largest-contentful-paint", "layout-shift"]) {
    if (PerformanceObserver.supportedEntryTypes.includes(type))
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (type === "longtask") metrics.long += e.duration
          if (type === "layout-shift" && !e.hadRecentInput)
            metrics.cls += e.value
          if (type === "largest-contentful-paint") metrics.lcp = e.startTime
        }
      }).observe({ type, buffered: true })
  }
  const send = window.fetch
  window.fetch = function (...args) {
    const path = new URL(args[0]?.url ?? args[0], location.href).pathname
    const sample = window.order
    if (!sample || path !== "/api/dine-in/orders") return send.apply(this, args)
    sample.request = performance.now() - sample.start
    return send.apply(this, args).then((r) => {
      sample.headers = performance.now() - sample.start
      sample.status = r.status
      return r
    })
  }
  window.addEventListener("staff-trace", (event) => {
    if (event.detail.startsWith("staff:event:"))
      metrics.events = (metrics.events ?? 0) + 1
  })
}

export function delivery() {
  const entries = performance.getEntriesByType("resource")
  const js = entries.filter((r) => new URL(r.name).pathname.endsWith(".js"))
  const sum = (list, key) => list.reduce((s, e) => s + e[key], 0)
  return {
    ...window.lab,
    resources: entries.length,
    js: js.length,
    encoded: sum(js, "encodedBodySize"),
    decoded: sum(js, "decodedBodySize"),
    transfer: sum(entries, "transferSize"),
    ttfb: performance.getEntriesByType("navigation")[0]?.responseStart,
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
  }
}

export async function checkout({
  page,
  signal,
  baseURL,
  token,
  phase,
  record,
  drain,
  member,
}) {
  await runStep(
    signal,
    async () => {
      await page.goto(baseURL + "/t/" + token)
      const button = (name) => page.getByRole("button", { name })
      const item = (name) =>
        page
          .locator("#menu article")
          .filter({ hasText: name })
          .getByRole("button")
          .last()
      await item("Shakshuka").click()
      await page.getByRole("checkbox", { name: /Olives/ }).check()
      await button(/Increase/).click()
      await button(/Add to order/).click()
      await item("Mint tea").click()
      await button(/View order/).click()
      const submit = button("Place dine-in order")
      await submit.evaluate((el) =>
        el.addEventListener(
          "click",
          () => {
            const s = (window.order = { start: performance.now() })
            const before = el.textContent
            const watch = new MutationObserver(() => {
              const now = performance.now() - s.start
              if (
                el.disabled ||
                el.textContent !== before ||
                document
                  .querySelector('section[aria-busy="true"]')
                  ?.getClientRects().length
              )
                s.feedback ??= now
              const heading = [
                ...document.querySelectorAll("h1,h2,h3,[role=heading]"),
              ].find((h) => h.textContent.includes("Order received"))
              if (heading && heading.getClientRects().length) {
                s.dom = now
                watch.disconnect()
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    s.visible = performance.now() - s.start
                  })
                )
              }
            })
            watch.observe(document.body, {
              attributes: true,
              childList: true,
              subtree: true,
              characterData: true,
            })
          },
          { capture: true, once: true }
        )
      )
      // Confirmation precedes the context refresh and (for members) the wallet.
      // Wait for that chain before closing the context, outside the page timer.
      let accepted = false
      const last = member ? "/api/club/wallet" : "/api/dine-in/context"
      await Promise.all([
        page.waitForResponse((response) => {
          const path = new URL(response.url()).pathname
          if (path === "/api/dine-in/orders")
            accepted = response.status() === 201
          return accepted && path === last
        }),
        submit
          .click()
          .then(() => page.waitForFunction(() => window.order?.visible)),
      ])
      const sample = await page.evaluate(() => {
        const s = window.order
        const r = performance
          .getEntriesByType("resource")
          .find(
            (e) =>
              e.startTime >= s.start &&
              new URL(e.name).pathname === "/api/dine-in/orders"
          )
        return {
          ...s,
          network: r?.requestStart - s.start,
          end: r?.responseEnd - s.start,
        }
      })
      assert.equal(sample.status, 201)
      assert.ok(sample.end >= sample.request && sample.visible >= sample.dom)
      record.push({
        phase,
        action: "checkout",
        ...sample,
        delivery: await page.evaluate(delivery),
      })
      await drain()
    },
    () => page.context().close()
  )
}

export async function club(page, count, record, signal) {
  const main = page.locator("#admin-content")
  await page.goto(new URL("/admin/club?section=overview", page.url()).href)
  const report = "[data-report]"
  await main.locator(report).waitFor()
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Performance.enable")
  async function memory(i) {
    await cdp.send("HeapProfiler.collectGarbage")
    const { metrics } = await cdp.send("Performance.getMetrics")
    record.push({
      action: "memory",
      i,
      ...Object.fromEntries(
        metrics
          .filter((m) =>
            [
              "JSHeapUsedSize",
              "Nodes",
              "JSEventListeners",
              "LayoutCount",
              "TaskDuration",
            ].includes(m.name)
          )
          .map((m) => [m.name, m.value])
      ),
    })
  }
  await memory(0)
  async function measure(action, locator, target, option) {
    signal.throwIfAborted()
    await locator.evaluate(
      (el, { target, option }) => {
        el.addEventListener(
          option ? "change" : "click",
          () => {
            const s = (window.transitionSample = { start: performance.now() })
            const old = document.querySelector(
              "[data-report],[data-profile],[data-customer]"
            )
            const observer = new MutationObserver(() => {
              const now = performance.now() - s.start
              if (old && !old.isConnected) s.removed ??= now
              const next = document.querySelector(target)
              if (next && next !== old && next.getClientRects().length) {
                observer.disconnect()
                s.dom = now
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    s.visible = performance.now() - s.start
                  })
                )
              }
            })
            observer.observe(document.querySelector("#admin-content"), {
              childList: true,
              subtree: true,
            })
          },
          { once: true, capture: true }
        )
        window.transitionSample = null
      },
      { target, option }
    )
    if (option) await locator.selectOption(option)
    else await locator.click()
    await page.waitForFunction(() => window.transitionSample?.visible)
    record.push({
      action,
      ...(await page.evaluate(() => window.transitionSample)),
    })
  }
  const nav = (name) => main.getByRole("button", { name, exact: true }).first()
  for (const period of ["today", "yesterday", "week", "month"])
    await measure(
      period,
      main.locator('select:has(option[value="custom"])'),
      report,
      period
    )
  for (let i = 0; i < count; i++) {
    // Leave room for the four period changes and initial load in each minute.
    if (i && i % 24 === 0) await wait(61000, undefined, { signal })
    await measure("directory", nav("Customers"), "[data-customer]")
    if (i === 0) {
      await measure(
        "profile",
        main.locator("[data-customer]").first(),
        "[data-profile]"
      )
      await measure("return", nav("Back to customers"), "[data-customer]")
      await measure(
        "reopen",
        main.locator("[data-customer]").first(),
        "[data-profile]"
      )
      await measure("return", nav("Back to customers"), "[data-customer]")
    }
    await measure("overview", nav("Overview"), report)
    if ((i + 1) % 10 === 0 || i + 1 === count) await memory(i + 1)
  }
}
