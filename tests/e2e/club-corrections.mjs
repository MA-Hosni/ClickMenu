import assert from "node:assert/strict"
import { expect } from "@playwright/test"

const section = (page, name) => page.locator("[data-section=" + name + "]")
export async function traversal(page, fallback = false) {
  if (fallback)
    await page.addInitScript(() =>
      Object.defineProperty(window, "navigation", { value: undefined })
    )
  await page.goto("/club?source=test#member")
  await section(page, "profile").press("Enter")
  await section(page, "rewards").click()
  await page.goBack()
  await page.locator("[data-club-edit]").click()
  const length = await page.evaluate(() => history.length)
  const field = page.locator("input[name=fullName]")
  await field.fill("Draft")
  for (const direction of ["back", "forward", "back"]) {
    const dismissed = { done: false }
    page.once("dialog", async (d) => {
      await d.dismiss()
      dismissed.done = true
    })
    // WebKit can report the old URL while a traversal is still being undone.
    // Observe the compensating popstate before issuing the next command.
    await page.evaluate((dir) => {
      const origin = location.href
      window.restoredDraft = false
      function restored() {
        if (location.href !== origin) return
        window.removeEventListener("popstate", restored)
        window.restoredDraft = true
      }
      window.addEventListener("popstate", restored)
      history[dir]()
    }, direction)
    await expect.poll(() => dismissed.done).toBe(true)
    await expect.poll(() => page.evaluate(() => window.restoredDraft)).toBe(true)
    await expect(page).toHaveURL(/section=profile#member$/)
    await expect(field).toHaveValue("Draft")
    assert.equal(
      await page.evaluate(() => history.length),
      length,
      "preserve Forward entries"
    )
  }
  page.once("dialog", (d) => d.accept())
  await page.goForward()
  await expect(section(page, "rewards")).toHaveAttribute("aria-current", "page")
  assert.equal(new URL(page.url()).searchParams.get("source"), "test")
  await page.goBack()
  await expect(page.locator("[data-club-edit]")).toBeVisible()
  await page.reload()
  await expect(section(page, "profile")).toHaveAttribute("aria-current", "page")
}

// Hold a real authenticated response taken between logout start and acknowledgement.
// Keep the real fixture cookie for subsequent tests by simulating the logout reply.
export async function logoutBoundary(page) {
  await page.goto("/club")
  await page.locator("[data-account]").click()
  const started = Promise.withResolvers(),
    ack = Promise.withResolvers()
  const blocked = Promise.withResolvers(),
    release = Promise.withResolvers()
  let requests = 0
  await page.route("**/api/club/logout", async (route) => {
    started.resolve()
    await ack.promise
    await route.fulfill({ json: {} })
  })
  await page.route("**/api/club/session", async (route) => {
    if (++requests > 1) return route.fulfill({ json: { member: null } })
    const old = await route.fetch()
    blocked.resolve()
    await release.promise
    await route.fulfill({ response: old })
  })
  try {
    await page.getByRole("menuitem").last().click()
    await started.promise
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange"))
    )
    await blocked.promise
    ack.resolve()
    await expect.poll(() => requests).toBe(2)
    await expect(page.locator('a[href="#join"]').first()).toBeVisible()
  } finally {
    ack.resolve()
    release.resolve()
  }
  await expect(page.locator("[data-account]")).toHaveCount(0)
}

export async function leaveDuringSave(page, sibling, lost = false) {
  const name = lost ? "Nadia Olive" : "Dalia Olive"
  await sibling.goto("/club")
  await sibling.locator("[data-account]").waitFor()
  await page.goto("/club?section=profile")
  await page.locator("[data-club-edit]").click()
  const gate = Promise.withResolvers(),
    entered = Promise.withResolvers()
  let posts = 0,
    refreshed = 0
  page.on("request", (r) => {
    if (r.url().endsWith("/api/club/session")) refreshed++
  })
  await page.route("**/api/club/account", async (route) => {
    if (!("revision" in route.request().postDataJSON())) return route.continue()
    posts++
    entered.resolve()
    await gate.promise
    const response = await route.fetch()
    assert.equal(response.status(), 200)
    if (lost) return route.abort()
    await route.fulfill({ response })
  })
  try {
    await page.locator("input[name=fullName]").fill(name)
    await page.locator("input[name=phone]").fill("12345678")
    await page.locator("form [type=submit]").click()
    await entered.promise
    page.once("dialog", (d) => d.accept())
    await section(page, "overview").click()
    await expect(page.locator("[data-club-contact]")).toHaveCount(0)
    gate.resolve()
    for (const target of [page, sibling])
      await expect(target.locator("h1")).toContainText(name)
    assert.equal(posts, 1)
    assert.equal(refreshed, 1)
  } finally {
    gate.resolve()
  }
}

export async function interruptReward(page, button) {
  const gate = Promise.withResolvers(),
    started = Promise.withResolvers()
  let reads = 0,
    writes = 0
  await page.route("**/api/club/wallet", async (route) => {
    if ("award" in route.request().postDataJSON()) {
      writes++
      started.resolve()
      await gate.promise
    } else reads++
    await route.continue()
  })
  try {
    await button.click()
    await started.promise
    await page.evaluate(async () => {
      for (const hidden of [true, false, true, false]) {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: hidden,
        })
        document.dispatchEvent(new Event("visibilitychange"))
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
      }
      delete document.hidden
      window.dispatchEvent(new Event("focus"))
    })
    await expect(
      page.getByRole("button", { name: "Place dine-in order" })
    ).toBeDisabled()
    assert.equal(
      reads,
      0,
      "no foreground read may race the pending reservation"
    )
    gate.resolve()
    await expect(page.locator("[data-selected-reward]")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Place dine-in order" })
    ).toBeEnabled()
    assert.equal(writes, 1)
    assert.equal(reads, 1)
  } finally {
    gate.resolve()
    await page.unrouteAll({ behavior: "wait" })
  }
}
