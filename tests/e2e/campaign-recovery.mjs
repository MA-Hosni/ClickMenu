import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import { expect, firefox, webkit } from "@playwright/test"
import { capture } from "../support/smtp.mjs"

const marker = "clickmenu.campaign.pending"
const api = "/api/admin/club/campaigns"
const button = (p, name) => p.getByRole("button", { name, exact: true }).first()
const click = (p, name) => button(p, name).click()
const shot = async (p, name) => {
  const dir = process.env.M06_REVIEW_DIR
  if (!dir) return
  await p.waitForTimeout(1200)
  await p.screenshot({ path: dir + "/" + name + ".png" })
}
const action = (req) => req.url().endsWith(api) && req.postDataJSON().action
async function request(p, kind, run) {
  const [response] = await Promise.all([
    p.waitForResponse((r) => action(r.request()) === kind),
    run(),
  ])
  assert.equal(response.status(), 200)
  return response.json()
}
async function warning(p, sink, mode) {
  const before = sink.messages.length
  let transmissions = 0
  p.on("request", (r) => {
    if (action(r) === "test") transmissions++
  })
  const capture = async (name) => {
    if (mode === "denied") await shot(p, name)
  }
  await click(p, "Edit draft")
  await click(p, "Continue")
  await click(p, "Continue")
  await expect(
    p.frameLocator("iframe[title='Preview email']").locator("h1")
  ).toHaveText("Sunday at Café Olive")
  await p.getByLabel("Test email address").fill("olive@example.org")
  await expect(p.getByLabel("Test email address")).toHaveValue(
    "olive@example.org"
  )
  await click(p, "Send test")
  await expect(p.getByRole("dialog")).toContainText("olive@example.org")
  await p.evaluate(
    ({ mode, marker }) => {
      const storage = sessionStorage
      const blocked =
        {
          denied: ["getItem", "setItem"],
          write: ["setItem"],
          read: ["getItem"],
          remove: ["removeItem"],
        }[mode] ?? []
      for (const method of blocked) {
        const original = Storage.prototype[method]
        Object.defineProperty(Storage.prototype, method, {
          value(...args) {
            if (this === storage)
              throw new DOMException("Blocked", "SecurityError")
            return original.apply(this, args)
          },
          configurable: true,
        })
        try {
          storage[method]("probe", "ok")
          throw Error("Storage should throw")
        } catch (e) {
          if (e.name !== "SecurityError") throw e
        }
      }
      if (mode === "missing") {
        const original = Storage.prototype.setItem
        Object.defineProperty(Storage.prototype, "setItem", {
          value(...args) {
            if (this !== storage) return original.apply(this, args)
          },
          configurable: true,
        })
        storage.setItem("probe", "ok")
        if (storage.getItem("probe") !== null)
          throw Error("Storage write persisted")
      }
      if (
        !["denied", "read"].includes(mode) &&
        storage.getItem(marker) !== null
      )
        throw Error("stale marker")
    },
    { mode, marker }
  )
  const control = mode === "sent" || mode === "rejected"
  sink.replies.push(
    mode === "sent" ? 250 : mode === "rejected" ? 550 : "disconnect"
  )
  const result = await request(p, "test", () =>
    p.getByRole("dialog").getByRole("button", { name: "Confirm" }).click()
  )
  assert.equal(result.outcome, control ? mode : "uncertain")
  assert.equal(sink.messages.length, before + 1)
  const alert = p.getByRole("alert").filter({
    hasText:
      /Test outcome unknown|Résultat du test inconnu|نتيجة الاختبار غير معروفة/,
  })
  if (control) {
    await expect(button(p, "Send test")).toBeEnabled()
    await expect(alert).toHaveCount(0)
    await click(p, "Back to campaigns")
    await expect(button(p, "Create campaign")).toBeEnabled()
    assert.equal(sink.messages.length, before + 1)
    assert.equal(transmissions, 1)
    console.log("PASS", mode, "one SMTP submission")
    return
  }
  if (["write", "missing"].includes(mode))
    assert.equal(
      await p.evaluate((key) => sessionStorage.getItem(key), marker),
      null
    )
  await expect(alert).toBeVisible()
  await expect(button(p, "Send test")).toBeDisabled()
  await expect(button(p, "Retry original request")).toHaveCount(0)
  await capture("02-editor")
  await request(p, "list", () => click(p, "Back to campaigns"))
  await expect(button(p, "Edit draft")).toBeVisible()
  console.log(
    mode,
    "SMTP",
    sink.messages.length - before,
    "directory warning",
    await alert.isVisible()
  )
  await capture("03-directory")
  await expect(alert).toBeVisible()
  await expect(button(p, "Create campaign")).toBeDisabled()
  await request(p, "list", () => click(p, "Refresh"))
  await expect(alert).toBeVisible()
  for (const [lang, label] of [
    ["fr", "Résultat du test inconnu"],
    ["ar", "نتيجة الاختبار غير معروفة"],
    ["en", "Test outcome unknown"],
  ]) {
    await request(p, "list", () =>
      p.locator("header select").selectOption(lang)
    )
    await expect(alert).toContainText(label)
    await capture("04-" + lang)
  }
  await click(p, "Email activity")
  await click(p, "Back to campaigns")
  await expect(button(p, "Edit draft")).toBeVisible()
  await expect(alert).toBeVisible()
  if (mode === "normal" || mode === "late") {
    assert.equal(
      await p.evaluate((k) => sessionStorage.getItem(k), marker),
      "test"
    )
    if (mode === "late") {
      await p.evaluate(() => {
        const original = Storage.prototype.getItem
        Object.defineProperty(Storage.prototype, "getItem", {
          configurable: true,
          value(key) {
            if (this === sessionStorage)
              throw new DOMException("Denied", "SecurityError")
            return original.call(this, key)
          },
        })
      })
      await request(p, "list", () => click(p, "Refresh"))
      await expect(button(p, "Edit draft")).toBeVisible()
      await expect(alert).toBeVisible()
    }

    await p.reload()
    await expect(alert).toBeVisible()
    await expect(button(p, "Create campaign")).toBeDisabled()
  }
  await click(p, "I’ve checked")
  await request(p, "list", () => click(p, "Refresh"))
  await expect(button(p, "Create campaign")).toBeEnabled()
  await expect(alert).toHaveCount(0)
  await capture("05-checked")
  if (mode === "remove") {
    await p.reload()
    await expect(button(p, "Create campaign")).toBeEnabled()
  }
  assert.equal(sink.messages.length, before + 1)
  assert.equal(transmissions, 1)
  console.log(
    "PASS",
    mode,
    "one SMTP submission through acknowledgement and refresh"
  )
}

async function filters(p, mail) {
  const kind = mail ? "activity" : "list"
  const q = p.locator("input[name=q]").first()
  const form = p.locator("form").filter({ has: q }).first()
  const clear = button(p, "Clear filters")
  const fields = mail
    ? {
        q: "Élise",
        campaign: "Olive",
        purpose: "campaign",
        status: "queued",
        days: "7",
      }
    : { q: "Olive", state: "published" }
  const empty = Object.fromEntries(Object.keys(fields).map((k) => [k, ""]))
  const values = () => form.evaluate((f) => Object.fromEntries(new FormData(f)))
  const edit = async () => {
    for (const [key, value] of Object.entries(fields)) {
      const ctrl = form.locator("[name=" + key + "]")
      if (["q", "campaign"].includes(key)) await ctrl.fill(value)
      else await ctrl.selectOption(value)
    }
  }
  await expect(clear).toBeVisible()
  assert.deepEqual(await values(), empty)
  const calls = []
  p.on("request", (r) => {
    if (action(r) === kind) calls.push(r.postDataJSON())
  })
  const first = p
    .getByText(mail ? "Olive lunch 1" : "Olive lunch 0", { exact: true })
    .first()
  await expect(first).toBeVisible()
  const reset = async (keyboard = false) => {
    const rows = await request(p, kind, () =>
      keyboard ? clear.press("Enter") : clear.click()
    )
    const expected = mail ? empty : { q: "", filter: "" }
    assert.deepEqual(calls.at(-1), { action: kind, ...expected, page: 0 })
    assert.equal(rows.rows.length, 20)
    await expect(first).toBeVisible()
    assert.deepEqual(await values(), empty)
    if (keyboard) await expect(clear).toBeFocused()
  }
  await edit()
  await shot(p, kind + "-edited")
  await clear.click()
  console.log(kind, "visible after clear", await values())
  await shot(p, kind + "-cleared")
  assert.deepEqual(await values(), empty)
  await clear.press("Enter")
  await expect(clear).toBeFocused()
  assert.equal(calls.length, 0)
  await edit()
  const matches = await request(p, kind, () => q.press("Enter"))
  assert.deepEqual(calls.at(-1), {
    action: kind,
    ...(mail ? fields : { q: "Olive", filter: "published" }),
    page: 0,
  })
  assert.equal(matches.rows.length, 20)
  await shot(p, kind + "-applied")
  await q.fill("Not submitted")
  await reset(true)
  await shot(p, kind + "-reset")
  const search = mail ? form.locator("[name=campaign]") : q
  await search.fill("No such lunch")
  await request(p, kind, () => search.press("Enter"))
  await expect(
    p.getByText(mail ? "No matching emails" : "No matching campaigns", {
      exact: true,
    })
  ).toBeVisible()
  await reset()
  await request(p, kind, () => click(p, "Next"))
  assert.equal(calls.at(-1).page, 1)
  await expect(first).toHaveCount(0)
  await shot(p, kind + "-page2")
  await reset()
  await shot(p, kind + "-page1")
  // Hold the decoded response past cancellation to exercise the ownership
  // check after response.json(), even on engines that abort the transport.
  for (const again of [false, true]) {
    await p.evaluate((api) => {
      const original = window.fetch
      let release
      const gate = new Promise((resolve) => {
        release = resolve
      })
      let count
      window.late = { count: () => count, release }
      window.fetch = async (...args) => {
        const response = await original(...args)
        if (args[0] === api && args[1]?.body?.includes("Olive lunch 31")) {
          window.fetch = original
          const read = response.json.bind(response)
          response.json = async () => {
            const value = await read()
            count = value.rows.length
            await gate
            return value
          }
        }
        return response
      }
    }, api)
    await search.fill("Olive lunch 31")
    await search.press("Enter")
    await expect.poll(() => p.evaluate(() => window.late.count())).toBe(1)
    await reset()
    if (again) {
      await search.fill("Olive lunch 24")
      await request(p, kind, () => search.press("Enter"))
      await expect(p.getByText("Olive lunch 24", { exact: true })).toBeVisible()
    }
    await p.evaluate(async () => {
      window.late.release()
      delete window.late
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
    })
    await expect(
      again ? p.getByText("Olive lunch 24", { exact: true }) : first
    ).toBeVisible()
    await expect(p.getByText("Olive lunch 31", { exact: true })).toHaveCount(0)
    await shot(p, kind + "-late-" + again)
    if (again) await reset()
  }
  for (const [lang, label, width] of [
    ["fr", "Effacer les filtres", 390],
    ["ar", "مسح الفلاتر", 320],
  ]) {
    await p.setViewportSize({ width, height: 800 })
    await p.locator("header select").selectOption(lang)
    const localized = button(p, label)
    await expect(localized).toBeVisible()
    await edit()
    await localized.press("Enter")
    assert.deepEqual(await values(), empty)
    await expect(localized).toBeFocused()
    assert.ok(
      await form.evaluate((f) =>
        [...f.querySelectorAll("input,select")].every(
          (e) => e.labels.length > 0
        )
      )
    )
    assert.equal(
      await form.evaluate((f) => getComputedStyle(f).direction),
      lang === "ar" ? "rtl" : "ltr"
    )
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    )
    await shot(p, kind + "-" + lang)
  }
  await p.locator("header select").selectOption("en")
  await click(p, mail ? "Back to campaigns" : "Email activity")
  await click(p, mail ? "Email activity" : "Back to campaigns")
  await expect(first).toBeVisible()
  assert.deepEqual(await values(), empty)
  console.log(
    "PASS",
    kind,
    "reset, first page, two stale responses, keyboard and mobile FR/AR"
  )
}

export async function clubFixture(key) {
  const sink = await capture()
  return {
    env: { CLUB_SMTP_CAPTURE_PORT: sink.port, MEMBER_OTP_KEY: key() },
    close: sink.close,
    verify: (browser, base, pool, _table, password) =>
      campaignRecovery(browser, base, pool, password, sink),
  }
}

async function campaignRecovery(chrome, base, pool, password, sink) {
  const dir = process.env.M06_REVIEW_DIR
  if (dir) await mkdir(dir, { recursive: true })
  const engine = process.env.CAMPAIGN_ENGINE || "chromium"
  const page = await chrome.newPage()
  await page.goto(base + "/admin/login")
  await page.locator("input[type=password]").fill(password)
  await click(page, "Sign in")
  await expect(page.locator("#admin-nav")).toBeVisible()
  const cookies = await page.context().cookies()
  await page.context().close()
  const copy = {
    en: "Sunday at Café Olive",
    fr: "Dimanche au Café Olive",
    ar: "الأحد في مقهى الزيتون",
  }
  const draft = {
    name: "Sunday",
    subject: copy,
    message: copy,
    alt: copy,
    segment: "all",
    amount: 0,
    artwork: null,
    reward: null,
  }
  await pool.query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    values('olive',1,'club@example.org','club@example.org','Élise','123456','1996-02-29','fr','ABCDEF23',1)`)
  await pool.query(
    `insert into campaigns(id,created_at,revision,name,content,state,zone,due,cutoff)
 select 'olive-'||i,$1::bigint-i,1,'Olive lunch '||i,$2::jsonb||jsonb_build_object('name','Olive lunch '||i),
 case when i=0 then 'draft' else 'published' end,'Africa/Tunis',case when i>0 then $1::bigint end,case when i>0 then $1::bigint end from generate_series(0,41)i`,
    [Date.now(), draft]
  )
  await pool.query(`insert into mail_jobs(id,created_at,updated_at,member_id,purpose,language,status,attempts,campaign,due,priority)
 select c.id,c.created_at,c.created_at,m.id,'campaign','fr','queued',0,c.id,c.due,5 from campaigns c cross join members m where c.state='published' and m.email='club@example.org'`)
  const snapshot = async () =>
    (
      await pool.query(
        "select (select count(*) from issued_rewards) grants,(select count(*) from mail_jobs) jobs,(select count(*) from campaigns where state='published') publications"
      )
    ).rows
  const initial = await snapshot()
  const start = sink.messages.length
  const failures = []
  const browser =
    engine === "chromium" ? chrome : await { firefox, webkit }[engine].launch()
  try {
    // Each disposable run stays within the existing three-test IP budget.
    const modes =
      engine === "chromium"
        ? ["normal", "remove"]
        : engine === "firefox"
          ? ["read", "write"]
          : ["missing", "sent"]
    for (const mode of process.argv.includes("--controls")
      ? ["sent", "rejected", "late"]
      : ["denied", ...modes, "list", "activity"]) {
      const viewport = { width: 1360, height: 900 }
      const ctx = await browser.newContext({
        viewport,
        recordVideo:
          dir && ["denied", "list", "activity"].includes(mode)
            ? { dir, size: viewport }
            : undefined,
      })
      await ctx.addCookies(cookies)
      const p = await ctx.newPage()
      try {
        await p.goto(base + "/admin/club?section=campaigns")
        await expect(button(p, "Edit draft")).toBeEnabled()
        if (mode === "activity") await click(p, "Email activity")
        if (["list", "activity"].includes(mode))
          await filters(p, mode === "activity")
        else await warning(p, sink, mode)
      } catch (error) {
        console.log(
          "FAIL",
          mode,
          error.name,
          error.stack.match(/campaign-recovery.mjs:\d+/)?.[0]
        )
        failures.push(mode)
      } finally {
        const v = p.video()
        await ctx.close()
        if (v) {
          await v.saveAs(dir + "/" + mode + ".webm")
          await v.delete()
        }
      }
    }
    assert.equal(sink.messages.length - start, 3)
    console.log("SMTP tests", sink.messages.length - start, engine)
    assert.deepEqual(await snapshot(), initial)
    assert.deepEqual(failures, [])
  } finally {
    if (browser !== chrome) await browser.close()
  }
}
