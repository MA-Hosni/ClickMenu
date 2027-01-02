import { expect } from "@playwright/test"
import assert from "node:assert/strict"

export async function workspace(browser, base, pool, password) {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1000 } })
  await p.goto(base + "/admin/login")
  await p.locator("input[type=password]").fill(password)
  await p.getByRole("button", { name: "Sign in" }).click()
  await p.locator("#admin-nav").waitFor()
  await p.goto(base + "/admin/club?source=review&section=overview")
  const main = p.locator("#admin-content")
  await main.locator("section").first().waitFor()
  const width = await main.locator("section").first().boundingBox()
  console.log("Workspace width", width?.width)
  assert.ok(width.width >= (await main.boundingBox()).width - 70)
  await expect(p.getByRole("heading", { name: "Welcome to your Club" })).toBeVisible()
  await p.getByRole("button", { name: "View full report" }).click()
  await expect(p.locator("#report-finance")).toBeVisible()
  await p.locator('label select:has(option[value="custom"])').selectOption("custom")
  await p.locator("input[type=date]").first().fill("0999-01-01")
  await expect(main.getByRole("alert")).toBeVisible()
  await expect(p.getByRole("button", { name: "Apply" })).toBeDisabled()
  // An unapplied range hides the confirmed report, including its invitation.
  await expect(main.locator("[data-report]")).toHaveCount(0)
  await p.locator('label select:has(option[value="custom"])').selectOption("month")
  await p.getByRole("button", { name: "Get membership QR code" }).click()
  await expect(p.locator("[name=brand]")).toBeVisible()
  assert.equal(new URL(p.url()).searchParams.get("source"), "review")
  assert.equal(new URL(p.url()).searchParams.get("section"), "settings")
  // Keep a real Forward destination beyond the draft, including across reload.
  await main.getByRole("button", { name: "Rewards", exact: true }).click()
  await expect(p).toHaveURL(/section=rewards/)
  await p.goBack()
  await expect(p.locator("[name=brand]")).toBeVisible()
  await p.reload()
  await p.locator("[name=brand]").fill("Unsaved")
  p.once("dialog", (d) => d.dismiss())
  await p.goBack()
  await expect(p.locator("[name=brand]")).toHaveValue("Unsaved")
  await expect(p).toHaveURL(/section=settings/)
  p.once("dialog", (d) => d.dismiss())
  await p.goForward()
  await expect(p).toHaveURL(/section=settings/)
  await expect(p.locator("[name=brand]")).toHaveValue("Unsaved")
  p.once("dialog", (d) => d.accept())
  await p.goBack()
  await expect(p.locator("[data-report]")).toBeVisible()
  await p.goForward()
  await expect(p.locator("[data-club-qr] svg")).toBeVisible()
  await p.goForward()
  await expect(p).toHaveURL(/section=rewards/)
  await expect(main.getByRole("button", { name: "Rewards", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  )
  const staff = await p.context().cookies()
  await p.context().close()
  if (process.env.CLUB_WORKSPACE_DIR) {
    const { review } = await import("./workspace-review.mjs")
    await review(browser, base, pool, staff, process.env.CLUB_WORKSPACE_DIR)
  }
}
