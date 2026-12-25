import assert from "node:assert/strict"
import { expect as base } from "@playwright/test"
import { capture, digits } from "../support/smtp.mjs"
const expect = base.configure({ timeout: 25000 })

export async function associationFixture(pool, mode, key) {
  const sink = await capture()
  await pool.query(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('fixture',1,'guest@example.org','guest@example.org','Sam Olive','12345678','2000-01-01','en','ABCDEFGH',1)`)
  return {
    mode,
    close: sink.close,
    env: {
      CLICKMENU_TEST_ASSOCIATION: "1",
      MEMBER_OTP_KEY: key(),
      CLUB_SMTP_CAPTURE_PORT: sink.port,
    },
    async login(page, shot) {
      await page.goto("/club", { waitUntil: "domcontentloaded" })
      console.log("Club login")
      await page.getByText("Sign in", { exact: true }).first().click()
      console.log("Club sign in form")
      await page.locator('[name="email"]').fill("guest@example.org")
      await page.locator("form button").click()
      await expect.poll(() => sink.messages.length).toBe(1)
      console.log("Club verification")
      await page.addStyleTag({
        content:
          "input[name=code]{-webkit-text-security:disc!important;color:transparent!important}",
      })
      await page.locator('[name="code"]').fill(digits(sink.messages[0]))
      await page.locator("form button").click()
      await expect(page.locator("h1")).toContainText("Sam Olive")
      await shot(page, "member-card")
    },
    async review({ staff, shot, click, button, baseURL }) {
      const panel = staff.locator("[data-visit-member]")
      if (mode === "cashier")
        await cashier({ staff, shot, click, button, baseURL, panel, pool })
      await expect(panel).toContainText("Member linked")
      await expect(panel).toContainText("678")
      await expect(panel.locator("button")).toHaveCount(0)
      await shot(staff, mode + "-linked")
    },
  }
}

async function cashier({ staff, shot, click, button, baseURL, panel, pool }) {
  await shot(staff, "guest")
  const open = async (locale, width, height, dark = false) => {
    await staff
      .context()
      .addCookies([
        { name: "clickmenu-admin-language", value: locale, url: baseURL },
      ])
    await staff.emulateMedia({ colorScheme: dark ? "dark" : "light" })
    await staff.setViewportSize({ width, height })
    await staff.reload()
    await staff.locator("[data-service-table]").press("Enter")
    await panel.locator("button").first().click()
    await expect(panel.locator("input")).toHaveAttribute("dir", "ltr")
  }
  const lookup = async (code = "abcd efgh") => {
    await panel.locator("input").fill(code)
    await panel.locator("input").press("Enter")
  }
  for (const [locale, w, h, dark] of [
    ["fr", 1280, 900, false],
    ["ar", 820, 1000, true],
    ["en", 390, 600, false],
    ["en", 1280, 900, false],
  ]) {
    await open(locale, w, h, dark)
    await shot(staff, "entry-" + locale + "-" + w)
    await lookup()
    await expect(panel).toContainText("678")
    await shot(staff, "preview-" + locale + "-" + w)
  }
  await click(staff, "Change code")
  if (process.argv.includes("--acknowledged")) {
    await lookup()
    await click(staff, "Link member")
    await expect(panel).toContainText("Member linked")
    await shot(staff, "acknowledged")
    await staff.reload()
    await staff.locator("[data-service-table]").press("Enter")
    return
  }
  const held = Promise.withResolvers()
  const release = Promise.withResolvers()
  await staff.route(
    "**/api/admin/settlement/member",
    async (route) => {
      const response = await route.fetch()
      held.resolve()
      await release.promise
      await route.fulfill({ response })
    },
    { times: 1 }
  )
  await lookup()
  await held.promise
  await panel.locator("input").fill("ABCDEFGJ")
  const arrived = staff.waitForResponse("**/api/admin/settlement/member")
  release.resolve()
  await arrived
  await lookup("ABCDEFGJ")
  await expect(panel).toContainText("Check the eight")
  await shot(staff, "invalid")
  await lookup()
  await expect(button(staff, "Link member")).toBeVisible()
  await pool.query(
    "UPDATE table_visits SET revision=revision+1 WHERE state='open'"
  )
  await click(staff, "Link member")
  await expect(button(staff, "Review bill")).toBeVisible()
  await shot(staff, "stale")
  await click(staff, "Review bill")
  await click(staff, "Add a member")
  await lookup()
  await expect(button(staff, "Link member")).toBeVisible()
  await staff.route(
    "**/api/admin/settlement/member",
    async (route) => {
      const response = await route.fetch()
      assert.ok(response.ok())
      await route.abort()
    },
    { times: 1 }
  )
  await click(staff, "Link member")
  await expect(staff.getByText(/Link not confirmed/)).toBeVisible()
  await shot(staff, "uncertain")
  await staff.reload()
  await staff.locator("[data-service-table]").press("Enter")
}
