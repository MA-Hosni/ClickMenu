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

// A second cashier tab controls HTTP completion order independently of the
// real visit. Neither of these simulated requests reaches the payment writer.
async function delayedReviews(staff, baseURL) {
  const tab = await staff.context().newPage()
  const ids = [
    "00000000-0000-4000-8000-000000000001",
    "00000000-0000-4000-8000-000000000002",
  ]
  let generation = 1
  const button = (name) => tab.getByRole("button", { name, exact: true })
  const toggle = (index) =>
    tab.locator("[data-service-table]").nth(index).click()
  const panel = tab.locator("[data-visit-member]")
  await tab.route("**/api/admin/tables/overview*", (route) =>
    route.fulfill({
      json: {
        serverTime: Date.now(),
        nextCursor: null,
        tables: ids.map((tableId, i) => ({
          tableId,
          label: String(5 + i),
          qrStatus: "active",
          occupied: true,
          accepted: 10000,
          count: 1,
          unfinished: 0,
          startedAt: null,
          visitId: ids[i],
        })),
      },
    })
  )
  await tab.route("**/api/admin/settlement?*", (route) => {
    const tableId = new URL(route.request().url()).searchParams.get("tableId")
    return route.fulfill({
      headers: {
        "x-settlement-scope": "a".repeat(32),
        "x-settlement-key": Buffer.alloc(32, 1).toString("base64"),
      },
      json: {
        tableId,
        visitId: generation === 1 ? tableId : ids[1],
        generation: String(generation),
        label: tableId === ids[0] ? "5" : "6",
        expectedRevision: "7",
        billRevision: "5",
        membership: null,
        pending: 0,
        outstanding: 10000,
        accepted: 10000,
        eligible: true,
        rounds: [],
        page: 0,
        count: 1,
      },
    })
  })
  const endpoint = "**/api/admin/settlement/member"
  const enter = async () => {
    await button("Add a member").click()
    await panel.locator("input").fill("ABCDEFGH")
    await button("Find member").click()
  }
  try {
    await tab.goto(baseURL + "/admin/tables")
    await toggle(0)
    for (const confirm of [false, true]) {
      const held = Promise.withResolvers(),
        resume = Promise.withResolvers()
      await tab.route(endpoint, async (route) => {
        const isConfirmation = route.request().postDataJSON().confirmed === true
        if (confirm === isConfirmation) {
          held.resolve()
          await resume.promise
        }
        await route.fulfill({
          json: isConfirmation
            ? { resourceId: ids[0], revision: "8" }
            : { initials: "Q…", suffix: "432", match: "opaque" },
        })
      })
      await enter()
      if (confirm) await button("Link member").click()
      await held.promise
      if (confirm) generation++
      else {
        await tab.keyboard.press("Escape")
        await toggle(1)
        await expect(button("Add a member")).toBeVisible()
      }
      const arrived = tab.waitForResponse(endpoint)
      resume.resolve()
      await arrived
      if (confirm) await expect(button("Review bill")).toBeVisible()
      else {
        await expect(panel).not.toContainText("432")
        await tab.keyboard.press("Escape")
        await toggle(0)
      }
      await tab.unroute(endpoint)
    }
    await expect(tab.getByText("Member linked")).toHaveCount(0)
    console.log(
      "PASS pending lookup across table switch and delayed confirmation after turnover"
    )
  } finally {
    await tab.close()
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
    await delayedReviews(staff, baseURL)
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
