import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { writeFile } from "node:fs/promises"
import { holdDecoded } from "./customer-reads.mjs"
import { servedVisit } from "./accounting.mjs"

export async function corrective(p, pool, scenario, shot, output) {
  const button = (name) => p.getByRole("button", { name, exact: true }).first()
  const rows = p.locator("[data-customer]")
  const search = p.locator("[name=q]")
  const reads = []
  let posts = 0,
    reports = 0
  const endpoint = "**/api/admin/settlement"
  const review = endpoint + "?tableId=*"
  const nav = (name) =>
    p
      .locator('#admin-nav a[href$="/' + name + '"]')
      .first()
      .click()
  const club = async () => {
    await nav("club")
    await expect(p.locator("[name=brand]")).toBeVisible()
    await button("Customers").click()
  }
  p.on("request", (r) => {
    if (r.url().includes("/api/admin/club/analytics?")) reports++
    if (r.url().endsWith("/api/admin/club") && r.postDataJSON()?.section === "customers")
      reads.push(r.postDataJSON())
    if (r.url().endsWith("/api/admin/settlement") && r.method() === "POST") posts++
  })
  const submit = async (text) => {
    await search.fill(text)
    await search.press("Enter")
  }
  const record = async (metrics) => {
    console.log("PASS", scenario, metrics)
    await writeFile(output + "/scenario.json", JSON.stringify({ scenario, ...metrics }))
  }
  assert.match(
    scenario,
    /^(filter|cursor|pending|lost|overview|recover|recover-lock|recover-catch|late-denial|replacement|conflict|deny-(review|lookup|link|reset|precheck|submit|history)(401|403))$/
  )
  if (scenario === "filter") {
    const open = p
      .locator("button[aria-haspopup=dialog]")
      .filter({ has: p.locator(".lucide-sliders-horizontal") })
      .first()
    const level = p.locator("[name=level]")
    const apply = p.locator("form:has([name=level]) button[type=submit]")
    await button("More filters").click()
    await expect(level).toHaveValue("")
    await expect(level.locator("option")).toHaveCount(4)
    const wanted = await level.locator("option").nth(1).getAttribute("value")
    await level.selectOption(wanted)
    await apply.click()
    await expect(rows).toHaveCount(20)
    await expect.poll(() => reads.at(-1)?.level).toBe(wanted)
    const durations = []
    for (const [i, locale] of ["en", "fr", "ar"].entries()) {
      if (i) await p.setViewportSize({ width: 390, height: 844 })
      const text = "Amal " + (i + 1)
      if (!i) {
        await p.route("**/api/admin/club", (r) => r.fulfill({ status: 503, json: {} }), { times: 1 })
        await submit(text)
        await expect(button("Reload")).toBeVisible()
        await open.press("Enter")
        await expect(apply).toBeDisabled()
        await p.keyboard.press("Escape")
        await button("Settings").click()
        await expect(p.locator("[name=brand]")).toBeVisible()
      }
      const gate = Promise.withResolvers()
      const arrived = Promise.withResolvers()
      await p.route(
        "**/api/admin/club",
        async (route) => {
          arrived.resolve()
          await gate.promise
          if (i === 2) {
            const response = await route.fetch()
            const json = await response.json()
            json.tiers.find((t) => t.level === wanted).archived = true
            await route.fulfill({ response, json })
          } else await route.continue()
        },
        { times: 1 }
      )
      if (i) await submit(text)
      else await button("Customers").click()
      await arrived.promise

      await p.locator("header select").first().selectOption(locale)
      const start = performance.now()
      await open.press("Enter")
      await expect(level).toBeDisabled()
      await expect(apply).toBeDisabled()
      durations.push(performance.now() - start)
      const month = p.locator("[name=month]")
      const picked = i === 1 ? "" : "2"
      await month.selectOption(picked)
      await p.locator("[name=stamps]").fill("0")
      await shot(locale + "-loading")
      gate.resolve()
      await expect(level).toBeEnabled()
      await expect(level).toHaveValue(wanted)
      await expect(month).toHaveValue(picked)
      const beforeApply = reads.length
      await shot(locale + "-loaded")
      await apply.press("Enter")
      await expect(rows).toHaveCount(20)
      assert.equal(reads.length, beforeApply + 1)
      assert.equal(reads.at(-1).level, wanted)
      await open.press("Enter")
      await level.selectOption("")
      await p.keyboard.press("Escape")
      await expect(level).toHaveCount(0)
      await open.press("Enter")
      await expect(level).toHaveValue(wanted)
      await p.keyboard.press("Escape")
      await p.locator("header select").first().selectOption("en")
    }
    await button("Clear filters").click()
    await expect(rows).toHaveCount(20)
    await open.press("Enter")
    await expect(level).toHaveValue("")
    return record({ durations })
  }
  await pool.query("update members set full_name='Boundary '||substr(id,5) where substr(id,5)::int<=21")
  const zero = scenario.startsWith("recover") || scenario.includes("history")
  const id = await servedVisit(
    pool,
    "Patio",
    zero ? 0 : 23200,
    zero ? "page1" : "page9",
    "00000000-0000-4000-8000-000000000009"
  )
  const verifyClose = async () => {
    assert.equal(posts, 1)
    const check = await pool.query(
      `select kind,tender::int,
      (select count(*)::int from payments where visit_id=$1) payments,
      (select count(*)::int from command_receipts where resource_id=$1 and operation='staff.settle') receipts,
      (select count(*)::int from loyalty_entries where visit_id=$1) earnings,
      (select coalesce(sum(stamps),0)::int from loyalty_entries where visit_id=$1) stamps,
      (select count(*)::int from points_credits c join loyalty_entries e on e.id=c.entry where e.visit_id=$1) credits
      from visit_settlements where visit_id=$1 and award is null
      and exists(select from visit_tables where visit_id=$1 and released_at is not null)
      and exists(select from table_visits where id=$1 and state='closed')`,
      [id]
    )
    const earned = Number(!zero)
    assert.deepEqual(check.rows, [
      {
        kind: zero ? "zero" : "paid",
        tender: zero ? 0 : 23200,
        payments: earned,
        receipts: 1,
        earnings: earned,
        stamps: earned,
        credits: earned,
      },
    ])
    return check.rows[0]
  }
  await submit("Boundary")
  await expect(rows.first()).toContainText("Boundary 21")
  await p.selectOption("[name=sort]", "spend")
  await expect(rows.first().locator("bdi")).toHaveText("Boundary 1")
  if (scenario === "cursor") {
    await button("Next").click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText("Boundary 9")
  }
  if (scenario === "overview" || scenario.startsWith("deny-")) {
    await button("Overview").click()
    await expect(p.locator("[data-report] dd").first()).toBeVisible()
    await button("Customers").click()
    await expect(rows).toHaveCount(20)
  }
  const before = reads.length
  const toggle = () => p.locator("[data-service-table]").filter({ hasText: "Patio" }).press("Enter")
  const dismiss = async () => {
    await p.keyboard.press("Escape")
    await expect(p.locator('[data-slot="sheet-content"]')).toHaveCount(0)
  }
  await nav("tables")
  const confirm = async () => {
    await button(zero ? "Close zero balance" : "Card").click()
    await p.locator('[data-slot="dialog-content"]').getByRole("button").last().click()
  }
  if (scenario === "late-denial") {
    const held = Promise.withResolvers(),
      release = Promise.withResolvers()
    await p.route(review, async (r) => {
      held.resolve()
      await release.promise
      await r.fulfill({ status: 401, json: {} })
    })
    await toggle()
    await held.promise
    await dismiss()
    const pending = await holdDecoded(p)
    await p.clock.setFixedTime(new Date(await p.evaluate(() => Date.now() + 16000)))
    await club()
    await pending.started()
    await expect(rows).toHaveCount(20)
    release.resolve()
    await expect(button("Reload")).toBeVisible()
    await pending.finish()
    await expect(rows).toHaveCount(0)
    await p.goBack()
    await p.goForward()
    await expect(rows).toHaveCount(0)
    return record({ posts })
  }
  if (scenario.startsWith("deny-") || scenario === "conflict") {
    const path = scenario.slice(5, -3)
    const code = scenario === "conflict" ? 409 : Number(scenario.slice(-3))
    const denied = (r) => r.fulfill({ status: code, json: { error: "forbidden" } })
    const member = endpoint + "/member"
    const history = endpoint + "?visitId=*"
    const reset = "**/api/admin/ownership/reset?*"
    const preview = { initials: "S", suffix: "123", match: "opaque" }
    if (path !== "review") {
      if (path === "link" || path === "lookup")
        await p.route(review, async (r) => {
          const response = await r.fetch()
          await r.fulfill({ response, json: { ...(await response.json()), membership: null } })
        })
      await toggle()
      await expect(p.getByText("Garden lunch").first()).toBeVisible()
    }
    if (path === "precheck") {
      await p.route(endpoint, (r) => r.abort("failed"), { times: 1 })
      await confirm()
      await expect(button("Retry confirmation")).toBeVisible()
    }
    const target =
      { review, precheck: review, lookup: member, link: member, history, reset }[path] ?? endpoint
    await p.route(target, denied)
    if (path === "link") await p.route(member, (r) => r.fulfill({ json: preview }), { times: 1 })
    const arrival = p.waitForResponse((r) => r.status() === code && r.url().includes("/api/admin/"))
    if (path === "review") await toggle()
    else if (path === "precheck") await button("Retry confirmation").click()
    else if (path === "reset") {
      await p.locator("summary").filter({ hasText: "Reset ordering device" }).click()
      await button("Reset ordering device").click()
    } else if (path === "lookup" || path === "link") {
      await button("Add a member").click()
      await p.locator("[data-visit-member] input").fill("ABCDEFGH")
      await button("Find member").click()
      if (path === "link") await button("Link member").click()
    } else {
      if (path === "history") await p.route(endpoint, (r) => r.abort("failed"))
      await confirm()
    }
    await arrival
    await dismiss()
    if (code === 409) {
      await club()
      await expect(rows).toHaveCount(20)
      assert.equal(reads.length, before)
    } else {
      const protectedReads = reports
      await nav("club")
      await expect(button("Reload")).toBeVisible()
      await expect(rows).toHaveCount(0)
      await expect(p.locator("[data-report]")).toHaveCount(0)
      assert.equal(reports, protectedReads)
      await shot("denied")
      if (["precheck", "history", "submit"].includes(path))
        assert.equal(
          await p.evaluate(() =>
            Object.keys(sessionStorage).some((k) => k.startsWith("clickmenu:settlement:"))
          ),
          true
        )
      await button("Reload").click()
      await expect(p.locator("[name=brand]")).toBeVisible()
      await button("Customers").click()
      await expect(rows).toHaveCount(20)
      assert.equal(reads.length, before + 1)
    }
    return record({ posts })
  }
  await toggle()
  await expect(p.getByText("Garden lunch").first()).toBeVisible()
  if (scenario === "recover-lock" || scenario === "recover-catch") {
    // Keep the real server transaction alive while the browser observes a timeout.
    const blocker = await pool.connect()
    const history = endpoint + "?visitId=*"
    const caught = scenario === "recover-catch"
    const historyStarted = Promise.withResolvers(),
      releaseHistory = Promise.withResolvers()
    if (caught)
      await p.route(
        history,
        async (route) => {
          historyStarted.resolve()
          await releaseHistory.promise
          await route.continue()
        },
        { times: 1 }
      )
    await p.evaluate(() => {
      const send = window.fetch
      const timeout = Promise.withResolvers()
      window.loseConfirmation = () => timeout.reject(new DOMException("Timeout", "TimeoutError"))
      window.fetch = (url, init) => {
        if (url !== "/api/admin/settlement" || init?.method !== "POST") return send(url, init)
        window.confirmationStatus = send(url, init).then((r) => r.status)
        return timeout.promise
      }
    })
    const visits = () => rows.first().locator("xpath=ancestor::tr").locator("td").nth(3)
    const start = performance.now()
    try {
      await blocker.query("BEGIN")
      await blocker.query("SELECT id FROM table_visits WHERE id=$1 FOR UPDATE", [id])
      await confirm()
      await expect
        .poll(
          async () =>
            (
              await blocker.query(
                "select from pg_stat_activity where pg_backend_pid()=any(pg_blocking_pids(pid))"
              )
            ).rowCount
        )
        .toBeGreaterThan(0)
      await p.evaluate(() => window.loseConfirmation())
      if (caught) await historyStarted.promise
      else await expect(button("Retry confirmation")).toBeVisible()
      await dismiss()
      await club()
      await expect(rows).toHaveCount(20)
      assert.equal(reads.length, before + 1)
      await expect(visits()).toContainText("0")
      assert.equal(
        (await pool.query("select from visit_settlements where visit_id=$1", [id])).rowCount,
        0
      )
      await shot("before-commit")
    } finally {
      await blocker.query("COMMIT")
      blocker.release()
    }
    assert.equal(await p.evaluate(() => window.confirmationStatus), 200)
    const committed = performance.now()
    releaseHistory.resolve()
    if (!caught) {
      await nav("tables")
      await toggle()
      await expect(p.getByText("Session closed", { exact: true })).toBeVisible()
      await shot("recovery")
      await dismiss()
      await club()
    }
    await expect.poll(() => reads.length).toBe(before + 2)
    await expect(rows).toHaveCount(20)
    await expect(visits()).toContainText("1")
    const ms = performance.now() - committed
    await shot("after-commit")
    return record({
      posts,
      reads: reads.length - before,
      ms,
      total: performance.now() - start,
      ...(await verifyClose()),
    })
  }
  const held = Promise.withResolvers(),
    release = Promise.withResolvers()
  const done = Promise.withResolvers()
  await p.route(endpoint, async (route) => {
    const response = await route.fetch()
    held.resolve(response.status())
    await release.promise
    if (["cursor", "overview", "pending", "replacement"].includes(scenario))
      await route.fulfill({ response })
    else await route.abort("failed")
    done.resolve()
  })
  await confirm()
  assert.equal(await held.promise, 200)
  if (scenario === "replacement") {
    await p.evaluate(() => window.dispatchEvent(new Event("clickmenu:admin-session-change")))
    release.resolve()
    await done.promise
    await expect(p.locator("section[aria-busy=true]")).toHaveCount(0)
    await expect(p.getByText("Session closed", { exact: true })).toHaveCount(0)
    assert.equal(
      await p.evaluate(() =>
        Object.keys(sessionStorage).some((k) => k.startsWith("clickmenu:settlement:"))
      ),
      true
    )
    await dismiss()
    await nav("club")
    await expect(button("Reload")).toBeVisible()
    await expect(rows).toHaveCount(0)
    return record({ posts, ...(await verifyClose()) })
  }
  if (zero) {
    await p.route(endpoint + "?visitId=*", (r) => r.fulfill({ status: 503, json: {} }), { times: 1 })
    release.resolve()
    await expect(button("Retry confirmation")).toBeVisible()
  }
  await dismiss()
  await club()
  await expect(rows).toHaveCount(scenario === "cursor" ? 1 : 20)
  assert.equal(reads.length, before + Number(zero))
  const pending = scenario === "pending" ? await holdDecoded(p) : null
  if (pending) {
    await button("Next").click()
    await pending.started()
  }
  const prior = reads.length
  await search.fill("unfinished")
  await shot("pending")
  const start = performance.now()
  release.resolve()
  await done.promise
  await expect.poll(() => reads.length).toBe(prior + Number(!zero))
  await pending?.finish()
  assert.equal(reads.at(-1).cursor, undefined)
  assert.equal(reads.at(-1).page, undefined)
  assert.equal(reads.at(-1).sort, "spend")
  assert.equal(reads.at(-1).q, "Boundary")
  await expect(rows.first().locator("bdi")).toHaveText(zero ? "Boundary 1" : "Boundary 9")
  await expect(search).toHaveValue("unfinished")
  await shot("reconciled")
  const ms = performance.now() - start
  if (zero) {
    await nav("tables")
    await toggle()
    await expect(p.getByText("Session closed", { exact: true })).toBeVisible()
    await shot("confirmed")
    await dismiss()
    await club()
    await expect(rows).toHaveCount(20)
    assert.equal(reads.length, before + 2)
  }
  if (scenario === "overview") {
    const initial = reports
    await button("Overview").click()
    await expect(p.locator("[data-report] dd").first()).toBeVisible()
    await expect.poll(() => reports).toBe(initial + 1)
  }
  return record({ posts, reads: reads.length - before, ms, ...(await verifyClose()) })
}
