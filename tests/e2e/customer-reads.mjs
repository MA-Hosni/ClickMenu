import assert from "node:assert/strict"
import { expect } from "@playwright/test"

// Hold exactly one decoded Club response. Aborting fetch cannot cancel a
// continuation already awaiting json(), so the ownership check must reject it.
export async function holdDecoded(page, section = "customers") {
  await page.evaluate(section => {
    const original = window.fetch
    const release = Promise.withResolvers()
    const returned = Promise.withResolvers()
    window.clubBarrier = { release, returned, decoded: false }
    window.fetch = async (url, init) => {
      if (url !== "/api/admin/club" || JSON.parse(init.body).section !== section)
        return original(url, init)
      window.fetch = original
      const response = await original(url, init)
      const read = response.json.bind(response)
      response.json = async () => {
        const data = await read()
        window.clubBarrier.decoded = true
        await release.promise
        returned.resolve(init.signal.aborted)
        return data
      }
      return response
    }
  }, section)
  return {
    started: () => page.waitForFunction(() => window.clubBarrier.decoded),
    finish: async (expectedAbort = true) => {
      const aborted = await page.evaluate(async () => {
        const { release, returned } = window.clubBarrier
        release.resolve()
        const cancelled = await returned.promise
        // Cross the continuation's microtask checkpoint and the ensuing paint.
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
        delete window.clubBarrier
        return cancelled
      })
      assert.equal(aborted, expectedAbort)
    },
  }
}

export async function delayedSearch(p, search, first, second, expected) {
  const rows = p.locator("[data-customer]")
  const query = p.locator("[name=q]")
  const delayed = Promise.withResolvers()
  const started = Promise.withResolvers()
  const finished = Promise.withResolvers()
  await p.route("**/api/admin/club", async route => {
    try {
      const response = await route.fetch()
      assert.match(response.headers()["cache-control"], /no-store/)
      started.resolve()
      await delayed.promise
      await route.fulfill({ response })
      finished.resolve()
    } catch (error) {
      started.reject(error)
      finished.resolve(error)
    }
  }, { times: 1 })
  const cancelled = p.waitForEvent("requestfailed", request =>
    request.url().endsWith("/api/admin/club") && request.postDataJSON()?.q === first)
  await search(first)
  await started.promise
  try {
    await search(second)
    await expect(rows).toHaveCount(1)
  } finally {
    delayed.resolve()
  }
  const [error] = await Promise.all([finished.promise, cancelled])
  if (error) throw error
  await expect(rows).toContainText(expected)
  await expect(query).toHaveValue(second)

  const barrier = await holdDecoded(p)
  await search(first)
  await barrier.started()
  await search(second)
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText(expected)
  await barrier.finish()
  assert.equal(await rows.count(), 1)
  assert.ok((await rows.innerText()).includes(expected))
  assert.equal(await query.inputValue(), second)
}

export async function emptyPage(p) {
  const button = name => p.getByRole("button", { name, exact: true }).first()
  const rows = p.locator("[data-customer]")
  const first = await rows.allTextContents()
  await p.route("**/api/admin/club", async route => {
    const response = await route.fetch()
    const result = await response.json()
    assert.ok(route.request().postDataJSON().cursor)
    await route.fulfill({ response, json: { ...result, people: [], next: null } })
  }, { times: 1 })
  await button("Next").click()
  await expect(p.getByText("No more results on this page.")).toBeVisible()
  await expect(button("Previous")).toBeEnabled()
  await expect(button("Next")).toBeDisabled()
  await expect(p.getByText("21–20")).toHaveCount(0)
  await button("Previous").click()
  await expect(rows).toHaveCount(first.length)
  assert.deepEqual(await rows.allTextContents(), first)
}
export async function reservedLastReward(p, pool) {
  // This member has no other grants. The reservation changes the matching
  // set after Next is requested and before its offset query executes.
  const member = "page20"
  const button = name => p.getByRole("button", { name, exact: true }).first()
  const grants = p.locator("main article")
  const filter = p.locator("fieldset select").last()
  const reward = (await pool.query("select id from reward_versions where kind='fixed' and labels->>'en'='Olive fixed' limit 1")).rows[0]
  const { rows } = await pool.query(
    "select issue_gift($1,$2,'manual','pagination-'||i,now(),'Africa/Tunis') id from generate_series(1,21)i",
    [member, reward.id]
  )
  await button("Customers").click()
  await p.locator("[name=q]").fill("Amal 20")
  await p.locator("[name=q]").press("Enter")
  await p.locator("[data-customer]").click()
  await button("Reward history").click()
  await filter.selectOption("available")
  await expect(grants).toHaveCount(20)
  await p.route("**/api/admin/club", async route => {
    const body = route.request().postDataJSON()
    assert.deepEqual([body.member, body.page, body.state], [member, "1", "available"])
    await pool.query(
      `insert into reward_holds(award,member_id,token,draft,created_at,lease_end)
       values ($1,$2,'pagination-hold','{}',$3,$4)`,
      [rows[0].id, member, Date.now(), Date.now()+60000]
    )
    await route.continue()
  }, { times: 1 })
  try {
    await button("Next").click()
    await expect(p.getByText("No more results on this page.")).toBeVisible()
    await expect(p.getByText("21–20")).toHaveCount(0)
    await expect(button("Next")).toBeDisabled()
    await button("Previous").click()
    await expect(grants).toHaveCount(20)
    await expect(filter).toHaveValue("available")
    await expect(p.locator("[data-profile]")).toHaveText("Amal 20")
    console.log("PASS empty offset after live reward reservation and Previous")
  } finally {
    await pool.query("delete from reward_holds where token='pagination-hold'")
  }
}
