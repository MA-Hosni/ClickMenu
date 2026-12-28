import assert from "node:assert/strict"

// Read-only access-path probes. The full Overview plan runs in schema-postgres.
export async function plans(pool) {
  await pool.query("analyze")
  const results = {}
  for (const [label, query] of Object.entries({
    tables: "select visit_id from visit_tables where released_at is null",
    kitchen:
      "select id from dine_in_orders where status in ('pending','confirmed','preparing')",
    tracking:
      "select status from dine_in_orders where tracking_token_hash=(select tracking_token_hash from dine_in_orders limit 1)",
    auth: "select member_id from member_sessions where token_digest=(select token_digest from member_sessions limit 1)",
    link: "select member_id from visit_members where visit_id=(select visit_id from visit_members limit 1)",
    wallet: "select id from issued_rewards where member_id='diner25'",
    holds: "select * from reward_holds where lease_end<1000 limit 50",
    bill: "select sum(line_subtotal_millimes) from dine_in_order_items where visit_id=(select visit_id from table_visits where state='open' limit 1)",
    payment:
      "select sum(amount_millimes) from payments where visit_id=(select visit_id from payments limit 1)",
    history:
      "select visit_id from visit_settlements order by created_at desc,visit_id limit 25",
    crm: "select id from members where full_name ilike '%olive%' limit 25",
    loyalty:
      "select member_id,sum(spend) from loyalty_entries group by member_id",
    jobs: "select status,count(*) from mail_jobs group by status",
    images:
      "select id from menu_images where status='delete_pending' order by created_at limit 25",
  })) {
    const result = await pool.query(
      "explain (analyze,buffers,format json) " + query
    )
    const [{ Plan: p, "Execution Time": ms }] = result.rows[0]["QUERY PLAN"]
    const nodes = (n) => [n["Node Type"], ...(n.Plans ?? []).flatMap(nodes)]
    results[label] = {
      ms,
      rows: p["Actual Rows"],
      hits: p["Shared Hit Blocks"],
      reads: p["Shared Read Blocks"],
      tempWrites: p["Temp Written Blocks"],
      nodes: nodes(p),
    }
  }
  console.log("PLANS", JSON.stringify(results))
}

export async function lab({ guests, staff, baseURL, tables, receipt }) {
  const mobile = guests[58],
    desktop = staff[4],
    member = guests[20]
  await desktop.setViewportSize({ width: 1440, height: 900 })
  // Hold the session lookup until the signed-out loading frame has painted.
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const block = async (route) => {
    await gate
    await route.continue()
  }
  await desktop.route("**/api/me", block)
  await desktop.goto("/admin/orders")
  const left = () =>
    desktop
      .locator("#admin-content")
      .evaluate((el) => el.getBoundingClientRect().x)
  const before = await left()
  assert.equal(await desktop.locator(".admin-sidebar").count(), 0)
  release()
  await desktop.locator(".admin-sidebar").waitFor()
  await desktop.unroute("**/api/me", block)
  const after = await left()
  console.log("session frame x", before, after)
  assert.equal(before, after, "session lookup moved the desktop workspace")
  for (const p of [desktop, mobile, member]) {
    await p.addInitScript(() => {
      const x = (window.lab = {
        lcp: 0,
        shift: 0,
        tasks: 0,
        longest: 0,
        mutations: 0,
      })
      new MutationObserver(() => x.mutations++).observe(document, {
        childList: true,
        subtree: true,
      })
      for (const type of [
        "largest-contentful-paint",
        "layout-shift",
        "longtask",
      ])
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (type === "longtask") {
              x.tasks++
              x.longest = Math.max(x.longest, entry.duration)
            }
            if (type === "layout-shift" && !entry.hadRecentInput)
              x.shift += entry.value
            if (type === "largest-contentful-paint")
              x.lcp = Math.round(entry.startTime)
          }
        }).observe({ type, buffered: true })
    })
  }
  const visit = async (p, label, url, selector) => {
    const start = performance.now()
    assert.equal((await p.goto(url)).status(), 200)
    await p.locator(selector).first().waitFor()
    const readyMs = Math.round(performance.now() - start)
    const data = await p.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
      const resources = performance.getEntriesByType("resource")
      const js = resources.filter((r) => r.name.split("?")[0].endsWith(".js"))
      return {
        ...window.lab,
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        ttfb: Math.round(
          performance.getEntriesByType("navigation")[0].responseStart
        ),
        jsKiB: Math.round(js.reduce((s, r) => s + r.transferSize, 0) / 1024),
        scripts: js.length,
        duplicates: js.length - new Set(js.map((r) => r.name)).size,
        heapMiB: Math.round(performance.memory.usedJSHeapSize / 1048576),
      }
    })
    console.log("FRONT", JSON.stringify({ label, readyMs, ...data }))
  }
  for (const lang of ["en", "fr", "ar"]) {
    await mobile
      .context()
      .addCookies([{ name: "clickmenu-language", value: lang, url: baseURL }])
    await visit(mobile, lang, "/menu", "#menu article")
  }
  const cdp = await mobile.context().newCDPSession(mobile)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 })
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 80,
    downloadThroughput: 600000,
    uploadThroughput: 200000,
  })
  await visit(mobile, "QR constrained", "/t/" + tables[25], "#menu article")
  await cdp.detach()
  await visit(
    mobile,
    "tracking",
    "/track/" + receipt.orderId + "#" + receipt.trackingToken,
    '[aria-current="step"]'
  )
  await visit(member, "wallet", "/club", "[data-material]")
  await visit(
    desktop,
    "orders",
    "/admin/orders",
    "main li:has-text('Mint tea')"
  )
  // ServiceGrid cancels superseded overview requests and aborts on unmount.
  let cancellations = 0
  const cancelled = (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname === "/api/admin/tables/overview" &&
      request.failure()?.errorText === "net::ERR_ABORTED"
    )
      cancellations++
  }
  desktop.on("requestfailed", cancelled)
  await visit(desktop, "tables", "/admin/tables", "[data-service-table]")
  const bill = performance.now()
  const ticket = desktop.waitForResponse(
    (r) => r.url().includes("/api/admin/settlement?") && r.ok()
  )
  await desktop
    .locator("[data-service-table]")
    .filter({ hasText: "Table 25" })
    .click()
  await (await ticket).finished()
  await desktop
    .getByRole("dialog")
    .last()
    .getByText("Mint tea", { exact: true })
    .first()
    .waitFor()
  console.log("TAB Settlement", Math.round(performance.now() - bill))
  const history = desktop.waitForResponse(
    (r) => r.url().includes("/api/admin/history") && r.ok()
  )
  await visit(desktop, "history", "/admin/history", "main")
  await (await history).finished()
  desktop.off("requestfailed", cancelled)
  await visit(desktop, "club", "/admin/club", "[name=brand]")
  // Campaigns first loads the workspace, then its own directory. Leaving
  // on the workspace response aborts the directory request.
  for (const [tab, endpoint] of [
    ["Customers", "/api/admin/club"],
    ["Campaigns", "/api/admin/club/campaigns"],
    ["Overview", "/api/admin/club/analytics"],
  ]) {
    const t = performance.now()
    const done = desktop.waitForResponse(
      (r) => new URL(r.url()).pathname === endpoint && r.ok()
    )
    await desktop.getByRole("button", { name: tab, exact: true }).click()
    assert.equal(await (await done).finished(), null)
    if (tab === "Overview") await desktop.locator("[data-report]").waitFor()
    console.log("TAB", tab, Math.round(performance.now() - t))
  }
  return cancellations
}
