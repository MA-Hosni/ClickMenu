import { expect } from "@playwright/test"

export async function verifyOwnerMenu(page, initial = false) {
  if (initial) await expect(page.locator('footer a[href="tel:+12025550147"]')).toHaveCount(1)
  await expect(page.locator("#menu article .money").filter({ hasText: "Free" }).first()).toBeAttached()
  await page
    .locator("#menu article button:enabled")
    .first()
    .waitFor({ timeout: 15000 })
  await page
    .locator("#menu article img")
    .first()
    .evaluate((img) => img.decode(), undefined, { timeout: 10000 })
}
