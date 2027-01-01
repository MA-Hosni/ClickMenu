import { traversal, logoutBoundary, leaveDuringSave } from "./club-corrections.mjs"
import { outsideClub, pendingProfile } from "./club-lifecycle.mjs"
import assert from "node:assert/strict"
import { expect } from "@playwright/test"

// Run with a real member cookie in an independent browser context. Delivery
// gates prove what the member sees while the replacement is still in flight.
export async function clubNavigation(browser, baseURL, cookie) {
  for (const check of [
    page => outsideClub(page),
    page => outsideClub(page, true, true),
    page => outsideClub(page, true, false, true),
    async page => pendingProfile(page, await page.context().newPage()),
    page => traversal(page),
    page => traversal(page, true),
    page => logoutBoundary(page),
    async page => leaveDuringSave(page, await page.context().newPage()),
    async page => leaveDuringSave(page, await page.context().newPage(), true),
  ]) {
    const isolated = await browser.newContext({ baseURL })
    try {
      await isolated.addCookies([cookie])
      await check(await isolated.newPage())
    } finally {
      await isolated.close()
    }
  }
  const ctx = await browser.newContext({ baseURL })
  try {
    await ctx.addCookies([cookie])
    const page = await ctx.newPage()
    await page.clock.install()
    const reads = []
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname
      if (path.startsWith("/api/club/")) reads.push(path)
    })
    const go = async (id) => {
      const link = page.locator("[data-section=" + id + "]")
      await link.click()
      await expect(link).toHaveAttribute("aria-current", "page")
    }
    await page.goto("/club?section=invalid")
    await expect(page.locator("[data-section=overview]")).toHaveAttribute(
      "aria-current",
      "page"
    )
    const wallet = page.locator("[data-wallet] p").first()
    await expect(wallet).toBeVisible()
    await expect(page.getByText("No settled visits yet.")).toBeVisible()
    reads.length = 0
    for (const id of ["card", "profile", "history", "rewards", "overview"])
      await go(id)
    await page.goBack()
    await expect(page.locator("[data-section=rewards]")).toHaveAttribute(
      "aria-current",
      "page"
    )
    await page.goForward()
    await expect(wallet).toBeVisible()
    assert.deepEqual(reads, [])
    for (const delay of [100, 300, 1000, 3000]) {
      await go("card")
      await page.clock.fastForward(11000)
      const blocked = Promise.withResolvers()
      const release = Promise.withResolvers()
      await page.route(
        "**/api/club/wallet",
        async (route) => {
          const response = await route.fetch()
          blocked.resolve()
          await release.promise
          await route.fulfill({ response })
        },
        { times: 1 }
      )
      const response = page.waitForResponse("**/api/club/wallet")
      try {
        await go("rewards")
        await Promise.race([
          blocked.promise,
          response.then(() => {
            throw Error("Expected a gated wallet read")
          }),
        ])
        await expect(wallet).toBeVisible()
        await page.clock.fastForward(delay)
        await expect(wallet).toBeVisible()
      } finally {
        release.resolve()
      }
      assert.equal((await response).status(), 200)
      await expect(wallet).toBeVisible()
    }
    assert.equal(reads.filter((path) => path.endsWith("/wallet")).length, 4)
    console.log(
      "PASS Club section reuse, Back, Forward and four gated wallet refreshes"
    )
  } finally {
    await ctx.close()
  }
}
