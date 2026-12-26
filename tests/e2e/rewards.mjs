import assert from "node:assert/strict"
import { expect as base } from "@playwright/test"
const expect = base.configure({ timeout: 30000 })

export async function seedRewards(pool) {
  await pool.query(`INSERT INTO reward_versions(id,definition,version,kind,value,target,days) VALUES
    ('p','p',1,'percent',1500,NULL,7),('f','f',1,'fixed',30000,NULL,7),
    ('d','d',1,'dish',NULL,'test-dish',7),('c','c',1,'category',NULL,'test-category',7),
    ('a','a',1,'choice',NULL,NULL,7);
    UPDATE members SET birthday=(current_date-interval '24 years')::date WHERE id='fixture';
    INSERT INTO birthday_policies(id,reward,prior,following) VALUES ('global','d',1,1);
    INSERT INTO issued_rewards(id,member_id,reward,created_at,starts,expires_at,zone,origin,source)
      SELECT id,'fixture',id,1,extract(epoch FROM now()-interval '1 day')*1000,extract(epoch FROM now()+interval '5 days')*1000,'Africa/Tunis',
        CASE WHEN id='c' THEN 'campaign' ELSE 'manual' END,id FROM reward_versions WHERE id<>'d'`)
  if (process.argv.includes("--cycle")) {
    await pool.query(`INSERT INTO loyalty_policies(id,goal,reward) VALUES ('cycle',1,'p');
      INSERT INTO tier_versions(id,policy,rank,threshold,bps)
        SELECT 'cycle'||id,'cycle',rank,threshold,bps FROM tier_versions WHERE policy='initial';
      UPDATE club_settings SET policy='cycle',revision=revision+1`)
  }
}
export async function portal(page, shot, go, baseURL) {
  for (const [l, width] of [
    ["ar", 320],
    ["fr", 375],
    ["en", 430],
    ["ar", 768],
    ["fr", 1024],
    ["en", 1280],
    ["en", 1440],
    ["en", 390],
  ]) {
    await page.context().addCookies([{ name: "clickmenu-language", value: l, url: baseURL }])
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ colorScheme: l === "ar" ? "dark" : "light" })
    await go(page, "/club")
    const wallet = page.locator("[data-wallet]")
    await expect(wallet.locator("details")).toHaveCount(5)
    const first = wallet.locator("summary").first()
    await first.focus()
    await page.keyboard.press("Enter")
    await expect(wallet.locator("details[open]")).toHaveCount(1)
    await wallet.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await shot(page, "wallet-" + l + "-" + width)
  }
}
export async function select(page, shot, pool) {
  for (const [label, name] of [
    [/Apply.*15%/, "percent"],
    [/Apply.*30.000/, "voucher"],
    [/Apply.*One dish from/, "category"],
    [/Apply.*Any one dish/, "choice"],
    [/Apply.*Birthday/, "birthday"],
  ]) {
    const button = page.getByRole("button", { name: label }).first()
    const posted = page.waitForRequest(r => r.url().endsWith("/api/club/wallet") && r.postDataJSON().award)
    await button.click()
    const body = (await posted).postDataJSON()
    const chosen = page.locator("button[aria-pressed=true]").filter({ hasText: "Selected" })
    await expect(chosen).toHaveCount(1)
    await chosen.scrollIntoViewIfNeeded()
    await shot(page, "cart-" + name)
    if (name === "category") {
      const [{ token }] = (await pool.query("SELECT token FROM reward_holds WHERE award='c'")).rows
      const send = (payload) => page.evaluate(async data => {
        const response = await fetch("/api/club/wallet", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
        })
        return { status: response.status, data: await response.json() }
      }, payload)
      // A stale tab or invalid replacement must not destroy the valid selection.
      assert.equal((await send(body)).status, 409)
      assert.equal((await send({ ...body, previous: token, discount: 1 })).status, 409)
      const missing = { ...body, previous: token, items: [{ ...body.items[0], productId: "retired-dish" }] }
      assert.equal((await send(missing)).status, 409)
      assert.equal((await send({ ...missing, items: [] })).status, 400)
      const read = { ...body, award: undefined }
      assert.equal((await send(read)).data.draft.token, token)
      // A retired target must still expose the handle for explicit replacement.
      await pool.query("UPDATE reward_targets SET retired=true WHERE reward='c'")
      const changed = (await send(read)).data
      assert.equal(changed.awards.find(a => a.id === "c").state, "target")
      assert.equal(changed.draft?.token, token)
    }
  }
  await expect(page.getByText(/After reward/).first()).toContainText("12.200")
}
export async function redeem(staff, pool, shot, click) {
  const sheet = staff.locator('[data-slot="sheet-content"]')
  await expect(sheet).toContainText("Customer selection")
  const later = process.argv.includes("--later")
  await expect(sheet).toContainText(later ? "19.000" : "16.400")
  await shot(staff, "review-customer")
  const free = process.argv.includes("--voucher")
  const direct = process.argv.includes("--direct")
  if (direct) await pool.query("DELETE FROM member_sessions WHERE member_id='fixture'")
  if (free || direct) {
    await sheet.getByRole("radio", { name: free ? /30.000/ : /15%/ }).check()
    await shot(staff, "staff-alternative")
  }
  await click(staff, free ? "Close fully discounted bill" : "Card")
  const panel = staff.locator('[data-slot="dialog-content"]')
  await expect(panel).toBeVisible()
  await shot(staff, "reward-confirm")
  await staff.route(
    "**/api/admin/settlement",
    async (route) => {
      const result = await route.fetch()
      assert.ok(result.ok(), String(result.status()))
      await route.abort()
    },
    { times: 1 }
  )
  await panel.getByRole("button").last().click()
  await expect(sheet).toContainText("Settlement unconfirmed")
  await shot(staff, "reward-recovery")
  await click(staff, "Retry confirmation")
  await expect(sheet).toContainText("Session closed")
  await shot(staff, "reward-closed")
  const tender = free ? 0 : direct ? 19720 : later ? 19000 : 16400
  assert.deepEqual(
    (
      await pool.query(`SELECT gross::int,discount::int,tender::int,
    (SELECT count(*)::int FROM reward_holds) holds,(SELECT count(*)::int FROM payments) payments,
    (SELECT count(*)::int FROM reward_events WHERE action='redeem') uses,
    (SELECT count(*)::int FROM visit_tables WHERE released_at IS NOT NULL) releases,
    (SELECT count(*)::int FROM command_receipts WHERE operation='staff.settle') receipts,
    (SELECT count(*)::int FROM settlement_lines WHERE selected_unit=1) units
    FROM visit_settlements`)
    ).rows,
    [
      {
        gross: 23200,
        discount: 23200 - tender,
        tender,
        holds: 0,
        payments: +!!tender,
        uses: 1,
        releases: 1,
        receipts: 1,
        units: +(!free && !direct),
      },
    ]
  )
  if (later) {
    const { rows } = await pool.query(`SELECT s.award, i.product_name_snapshot AS dish FROM reward_selections s
      JOIN dine_in_order_items i ON i.id=s.line_id WHERE s.action='consume'`)
    assert.deepEqual(rows, [{ award: "a", dish: "Mint tea" }])
  }
  console.log("PASS real reward selection and exact settlement replay", tender)
}

export async function cycle({ pool, staff, customer, go, click, shot, tea }) {
  assert.equal((await pool.query("SELECT id FROM issued_rewards WHERE origin='stamp'")).rowCount, 1)
  await go(customer, "/club")
  const wallet = customer.locator("[data-wallet]")
  await expect(wallet).toContainText("Completed card")
  await wallet.scrollIntoViewIfNeeded()
  await shot(customer, "cycle-award")
  // Use a fresh table token for a genuinely subsequent visit.
  const { randomUUID, randomBytes } = await import("node:crypto")
  const { createRequire } = await import("node:module")
  const { hashTableToken } = createRequire(import.meta.url)("../../features/tables/table-operations.ts")
  const token = randomBytes(32).toString("base64url")
  await pool.query(
    "INSERT INTO restaurant_tables(id,label,qr_token_hash,qr_status,created_at,updated_at) VALUES ($1,'6',$2,'active',1,1)",
    [randomUUID(), hashTableToken(token)]
  )
  await go(customer, "/t/" + token)
  await expect(customer.getByRole("button", { name: /Choose your free dish/ }).first()).toBeVisible()
  await tea(customer)
  await click(customer, /View order/)
  await click(customer, /Apply.*Completed card/)
  await expect(customer.getByText(/After reward/).first()).toContainText("3.570")
  await shot(customer, "cycle-order")
  await click(customer, "Place dine-in order")
  await expect(customer.getByRole("heading", { name: "Order received" })).toBeVisible()
  await go(staff, "/admin/orders")
  for (const action of ["Confirm order", "Start preparing", "Mark as done"]) await click(staff, action)
  await expect(staff.getByRole("button", { name: "Mark as done" })).toHaveCount(0)
  await go(staff, "/admin/tables")
  await staff.locator("[data-service-table]").filter({ hasText: "6" }).first().press("Enter")
  await expect(staff.locator('[data-slot="sheet-content"]')).toContainText("Completed card")
  await click(staff, "Card")
  await staff.locator('[data-slot="dialog-content"]').getByRole("button").last().click()
  await expect(staff.locator('[data-slot="sheet-content"]')).toContainText("Session closed")
  assert.equal(
    (
      await pool.query(
        "SELECT FROM visit_settlements s JOIN issued_rewards r ON r.id=s.award WHERE r.origin='stamp' AND s.tender=3570 AND s.visit_id<>r.visit_id"
      )
    ).rowCount,
    1
  )
  await shot(staff, "cycle-paid")
}
