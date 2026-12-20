import { expect } from "@playwright/test"

export async function verifyOwnerMenu(page, initial = false) {
  const dishes = page.locator("#menu article")
  let expectEnabled = true
  let expectPhoto = true
  if (initial) {
    await expect(page.locator('footer a[href="tel:+12025550147"]')).toHaveCount(1)
    await expect(dishes.locator(".money").filter({ hasText: "Free" }).first()).toBeAttached()
  } else {
    // Distinguish intentional edits from missing controls or failed image loads.
    const published = await page.evaluate(async () => {
      const response = await fetch("/api/catalog", { cache: "no-store", signal: AbortSignal.timeout(10000) })
      if (!response.ok) throw Error("Cannot verify published menu")
      const { items } = await response.json()
      return {
        count: items.length,
        available: items.some(item => item.available),
        uploaded: items.some(item => item.image?.kind === "uploaded"),
      }
    })
    await expect(dishes).toHaveCount(published.count)
    if (!published.count) {
      await expect(page.locator('#menu h3[role="status"]')).toBeVisible()
      return
    }
    expectEnabled = published.available
    // The launcher blocks off-origin image requests.
    expectPhoto = published.uploaded
  }

  const buttons = dishes.locator("button:enabled")
  if (expectEnabled) await buttons.first().waitFor({ timeout: 15000 })
  else {
    await expect(dishes.locator("button:disabled").first()).toBeVisible()
    await expect(buttons).toHaveCount(0)
  }
  if (expectPhoto) {
    await dishes.locator(initial ? "img" : 'img[src^="/api/images/"]').first()
      .evaluate(img => img.decode(), undefined, { timeout: 10000 })
  } else {
    await expect(dishes.getByRole("img").first()).toBeVisible()
  }
}
