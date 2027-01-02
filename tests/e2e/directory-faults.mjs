import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { holdDecoded } from "./customer-reads.mjs"

export async function directoryFaults(page) {
  const path = "**/api/admin/club"
  const button = (name) => page.getByRole("button", { name, exact: true }).first()
  const rows = page.locator("[data-customer]")
  const query = page.locator("[name=q]")
  const search = async (q) => {
    await query.fill(q)
    await query.press("Enter")
  }
  const retry = button("Reload")
  let reads = 0
  page.on("request", (r) => {
    if (r.url().endsWith("/api/admin/club") && r.postDataJSON().section === "customers") reads++
  })
  await page.clock.install()
  await page.reload()
  await expect(rows).toHaveCount(20)
  await button("Settings").click()
  await expect(page.locator("[name=brand]")).toBeVisible()
  await page.clock.fastForward(50000)
  const held = await holdDecoded(page)
  const before = reads
  await button("Customers").click()
  await held.started()
  await expect(rows).toHaveCount(20)
  await page.clock.fastForward(10500)
  await expect(rows).toHaveCount(0)
  await expect(query).toBeEditable()
  assert.equal(reads, before + 1)
  await held.finish(false)
  await expect(rows).toHaveCount(20)
  assert.equal(reads, before + 1)
  console.log("PASS hard expiry does not restart pending refresh")

  for (const [index, fault] of [
    (route) => route.fulfill({ status: 500 }),
    (route) => route.abort("internetdisconnected"),
    (route) => route.fulfill({ status: 200, json: { people: [] } }),
    (route) => route.fulfill({ status: 429, headers: { "Retry-After": "7" } }),
  ].entries()) {
    await page.route(path, fault, { times: 1 })
    const id = 9900 + index
    await search("page+" + id + "@test")
    await expect(retry).toBeVisible()
    await expect(rows).toHaveCount(0)
    if (index === 3) {
      await expect(retry).toBeDisabled()
      const start = reads
      await page.clock.fastForward(7100)
      await expect(retry).toBeEnabled()
      assert.equal(reads, start)
    }
    await retry.click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first().locator("bdi")).toHaveText("Amal " + id)
  }
  console.log("PASS cold failure, offline, malformed response and Retry-After")
  const gate = await holdDecoded(page)
  await search("page+48@test")
  await gate.started()
  await search("page+47@test")
  await expect(rows.first().locator("bdi")).toHaveText("Amal 47")
  await search("page+48@test")
  await expect(rows.first().locator("bdi")).toHaveText("Amal 48")
  await gate.finish()
  await expect(rows.first().locator("bdi")).toHaveText("Amal 48")
  const privateState = await page.evaluate(() =>
    JSON.stringify([location.href, history.state, localStorage, sessionStorage])
  )
  assert.doesNotMatch(privateState, /Amal|page\+|@test/)
  await page.route(path, (r) => r.fulfill({ status: 403 }), { times: 1 })
  await search("page+49@test")
  await expect(retry).toBeVisible()
  await expect(query).toHaveCount(0)
  await expect(rows).toHaveCount(0)
  await page.goBack()
  await expect(rows).toHaveCount(0)
  await page.goForward()
  await expect(rows).toHaveCount(0)
  console.log("PASS reordered A B A, privacy and terminal denial")
}
