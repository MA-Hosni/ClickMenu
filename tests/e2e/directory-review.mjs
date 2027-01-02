import { expect } from "@playwright/test"
import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { holdDecoded } from "./customer-reads.mjs"

export async function reviewDirectory(p, base, password, shot, output, baseline) {
  const btn = (name) => p.getByRole("button", { name, exact: true }).first()
  const input = p.locator("[name=q]")
  const rows = p.locator("[data-customer]")
  const values = []
  let count = 0
  const directory = (r) =>
    r.url().endsWith("/api/admin/club") && r.postDataJSON()?.section === "customers"
  p.on("request", (r) => {
    if (directory(r)) count++
  })
  const sample = async (name, action, ready) => {
    const before = count,
      start = performance.now()
    await action()
    await ready()
    values.push({ name, ms: performance.now() - start, reads: count - before })
  }
  const search = async (value) => {
    await input.fill(value)
    await input.press("Enter")
  }
  const first = () => expect(rows.first()).toContainText("Amal 10000")
  await sample(
    "search",
    () => search("Amal 10000"),
    () => expect(rows).toHaveCount(1)
  )
  await shot("search")
  await sample(
    "repeat",
    () => search("Amal 10000"),
    () => expect(rows).toHaveCount(1)
  )
  await sample(
    "different",
    () => search("Amal 9999"),
    () => expect(rows.first()).toContainText("Amal 9999")
  )
  await search("absent")
  await expect(p.getByText("No customers match this search.")).toBeVisible()
  await shot("no-results")
  await btn("Clear search").click()
  await first()
  await btn("More filters").click()
  await p.selectOption("[name=month]", "2")
  await p.fill("[name=spend]", "0")
  await sample("filters", () => btn("Apply filters").click(), first)
  await shot("filters")
  await sample(
    "sort",
    () => p.selectOption("[name=sort]", "name"),
    () => expect(rows.first().locator("bdi")).toHaveText("Amal 1")
  )
  await sample(
    "next",
    () => btn("Next").click(),
    () => expect(btn("Previous")).toBeEnabled()
  )
  await shot("page-two")
  await sample(
    "previous",
    () => btn("Previous").click(),
    () => expect(rows.first().locator("bdi")).toHaveText("Amal 1")
  )
  await btn("Clear filters").click()
  await expect(rows).toHaveCount(20)
  await p.selectOption("[name=sort]", "recent")
  await first()
  if (!baseline) {
    await input.fill("not submitted")
    await rows.first().press("Enter")
    await expect(p.locator("[data-profile]")).toBeVisible()
    await p.goBack()
    await expect(rows.first()).toBeFocused()
    await expect(input).toHaveValue("")
    await btn("Overview").click()
    await expect(p.locator("[data-report]")).toBeVisible()
    await btn("Customers").click()
    await first()
  }
  console.log("search, filters and paging")
  for (const delay of [100, 300, 1000, 3000]) {
    await btn("Settings").click()
    await expect(p.locator("[name=brand]")).toBeVisible()
    await p.clock.setFixedTime(new Date(await p.evaluate(() => Date.now() + 16000)))
    const before = count
    await p.route(
      "**/api/admin/club",
      async (route) => {
        const response = await route.fetch()
        await new Promise((resolve) => setTimeout(resolve, delay))
        await route.fulfill({ response })
      },
      { times: 1 }
    )
    const done = p.waitForResponse((r) => directory(r.request()))
    const start = performance.now()
    await btn("Customers").evaluate((el) => el.click())
    if (!baseline) await first()
    const restored = performance.now() - start
    if (!baseline && delay === 3000) {
      await expect(p.getByText("Updating customers…")).toBeVisible()
      await shot("refresh")
    }
    await (await done).finished()
    await first()
    await expect(p.getByText("Updating customers…")).toHaveCount(0)
    assert.equal(count - before, 1)
    values.push({
      name: "delay",
      delay,
      restored: baseline ? null : restored,
      ms: performance.now() - start,
      reads: 1,
    })
  }
  console.log("delays")
  if (!baseline) {
    await btn("Settings").click()
    await expect(p.locator("[name=brand]")).toBeVisible()
    await p.clock.setFixedTime(new Date(await p.evaluate(() => Date.now() + 16000)))
    await p.route("**/api/admin/club", (r) => r.fulfill({ status: 503 }), { times: 1 })
    await btn("Customers").click()
    await expect(btn("Reload")).toBeVisible()
    await first()
    await shot("failed")
    await btn("Reload").click()
    await expect(btn("Reload")).toHaveCount(0)
    await first()
  }
  await rows.first().click()
  await btn("Birthday").click()
  await btn("Correct birthday").click()
  await p.fill("[name=birthday]", "2000-03-08")
  await p.fill("[name=reason]", "Verified date")
  await btn("Review correction").click()
  await p.getByRole("dialog").getByRole("button", { name: "Correct birthday" }).click()
  await expect(p.getByText("Changes saved", { exact: true })).toBeVisible()
  await shot("correction")
  await sample("correction", () => btn("Back to customers").click(), first)
  assert.equal(values.at(-1).reads, 1)
  await rows.first().click()
  await btn("Give reward").click()
  await btn("Choose reward").click()
  const dialog = p.getByRole("dialog")
  await dialog.getByRole("button", { name: /Olive credit/ }).click()
  await btn("Review gift").click()
  await dialog.getByRole("button", { name: "Add to wallet" }).click()
  await expect(p.getByText("Gift added to wallet", { exact: true })).toBeVisible()
  await shot("gift")
  await sample("gift", () => btn("Back to customers").click(), first)
  assert.equal(values.at(-1).reads, 1)
  await writeFile(output + "/journeys.json", JSON.stringify(values))
  console.log("correction")
  if (baseline) return
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await shot("dark-preference")
  await p.setViewportSize({ width: 390, height: 844 })
  await shot("mobile")
  const language = p.locator("header select").first()
  await language.selectOption("fr")
  await expect(btn("Clients")).toBeVisible()
  await shot("french")
  await language.selectOption("ar")
  await expect(p.locator("[data-admin-root]")).toHaveAttribute("dir", "rtl")
  await btn("العملاء").click()
  await first()
  await shot("arabic")
  await language.selectOption("en")
  await p.setViewportSize({ width: 1440, height: 960 })
  const peer = await p.context().newPage()
  await peer.goto(base + "/admin/club")
  await peer.getByRole("button", { name: "Account", exact: true }).click()
  const gate = await holdDecoded(p)
  await search("Amal 7654")
  await gate.started()
  await peer.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(btn("Reload")).toBeVisible()
  await gate.finish()
  await expect(rows).toHaveCount(0)
  await shot("expired")
  await peer.close()
  await btn("Reload").click()
  await p.locator("input[type=password]").fill(password)
  await btn("Sign in").click()
  await expect(p.locator("#admin-nav")).toBeVisible()
  await p.goto(base + "/admin/club?section=customers")
  await first()
  await expect(input).toHaveValue("")
  await shot("restored")
  console.log("logout and clean reauthentication")
}
