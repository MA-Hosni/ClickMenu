import { createServer } from "node:http"
import { once } from "node:events"
import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import sharp from "sharp"
import { writeFile } from "node:fs/promises"

import { nextReply } from "../support/smtp.mjs"
let secret, capturePort
export async function campaignStorage() {
  const objects = new Map()
  const server = createServer(async (req, res) => {
    const path = req.url.split("?")[0]
    if (!/^\/uploads\/campaigns\/[a-f0-9-]{36}\.jpg$/.test(path))
      return res.writeHead(403).end()
    if (req.method === "PUT") {
      const data = []
      for await (const part of req) data.push(part)
      objects.set(path, Buffer.concat(data))
      return res.writeHead(200).end()
    }
    if (req.method === "DELETE") {
      objects.delete(path)
      return res.writeHead(204).end()
    }
    if (!objects.has(path)) return res.writeHead(404).end()
    res.writeHead(200, { "Content-Type": "image/jpeg" }).end(objects.get(path))
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return {
    env: {
      AWS_ACCESS_KEY_ID: "local",
      AWS_SECRET_ACCESS_KEY: "local",
      S3_BUCKET: "uploads",
      AWS_ENDPOINT_URL_S3: "http://127.0.0.1:" + server.address().port,
    },
    close: () => server.close(),
  }
}
export function cronKey(k, port) {
  capturePort = port
  secret = k
}
async function pickReward(p, name) {
  await p
    .getByRole("button", { name: /^(Choose|Change) reward$/ })
    .first()
    .click()
  const dialog = p.getByRole("dialog")
  await dialog.getByRole("textbox").fill(name)
  await dialog.getByRole("button", { name: new RegExp(name) }).click()
  await expect(dialog).toHaveCount(0)
}
async function review(p) {
  await p
    .getByRole("button", { name: /Review and send/ })
    .first()
    .click()
}
async function publish(p) {
  await p
    .getByRole("button", { name: /^Review (queue request|schedule)$/ })
    .last()
    .click()
  await p.getByRole("button", { name: "Confirm", exact: true }).click()
}
export async function publishVoucher(p, base, pool) {
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click()
  await click("Campaigns")
  await click("Create campaign")
  await p.locator('[name="name"]').fill("Holiday lunch")
  await click("Continue")
  await pickReward(p, "House voucher")
  for (const [k, title] of [
    ["EN", "Holiday lunch"],
    ["FR", "Déjeuner de fête"],
    ["AR", "غداء العيد"],
  ]) {
    await click(k)
    await p.locator('[name="subject"]').fill(title)
    await p.locator('[name="message"]').fill(title)
  }
  await click("Save draft")
  await expect(p.getByText("Draft saved")).toBeVisible()
  await expect(p.getByText(/Estimated audience/).first()).toBeVisible()
  await review(p)
  await publish(p)
  await expect(p.getByText(/Ready for processing/)).toBeVisible()
  const res = await fetch(base + "/api/maintenance/communications", {
    headers: { authorization: "Bearer " + secret },
  })
  assert.equal(res.status, 200)
  assert.equal(
    (
      await pool.query(
        "select from mail_jobs where purpose='campaign' and status='sent'"
      )
    ).rowCount,
    1
  )
  console.log("PASS published voucher via campaign UI and local SMTP")
}
export async function campaignJourney({ p, pool, id, base, shot, open }) {
  const dir = process.env.M06_REVIEW_DIR
  const button = (name, page = p) =>
    page.getByRole("button", { name, exact: true }).first()
  const click = async (name) => button(name).click({ timeout: 10000 })
  const shown = async (text) =>
    expect(p.getByText(text).first()).toBeVisible({ timeout: 20000 })
  const input = (name) => p.locator('[name="' + name + '"]').first()
  const frame = p.frameLocator("iframe[title='Preview email']")
  const preview = () =>
    expect(frame.locator("h1")).toBeVisible({ timeout: 15000 })
  p.on("response", (r) => {
    if (r.url().endsWith("/api/admin/club/campaigns") && !r.ok())
      console.log("Campaign HTTP", r.status())
  })
  const worker = base + "/api/maintenance/communications"
  assert.equal((await fetch(worker)).status, 404)
  const entry = base + "/admin/club?section=campaigns"
  await p.goto(entry + "&campaignView=activity")
  await shown(/Club notifications and campaigns only/)
  await p.goto(entry + "&campaignView=create")
  await expect(input("name")).toHaveValue("")
  await expect(p).toHaveURL(entry)
  await click("Back to campaigns")
  await click("Campaigns")
  await shown(/Your first campaign/)
  await shot("02-empty")
  await click("Create campaign")
  await input("name").fill("Winter lunch")
  await shot("03-create")
  const lose = async (action) => {
    const original = []
    const lifecycle = ["pause", "resume", "cancel"].includes(action)
    const release = Promise.withResolvers()
    const snapshot = () =>
      pool
        .query(
          "select revision,state,(select count(*) from mail_jobs where campaign=c.id) jobs,(select count(*) from issued_rewards where source=c.id and origin='campaign') grants from campaigns c where id=$1",
          [JSON.parse(original[0][1]).id]
        )
        .then((r) => r.rows)
    const intercept = async (route) => {
      const req = route.request()
      if (
        req.headers()["content-type"] !== "application/json" ||
        req.postDataJSON().action !== action
      )
        return route.fallback()
      original.push([req.headers()["idempotency-key"], req.postData()])
      if (original.length === 1) {
        const response = await route.fetch()
        assert.equal(response.status(), 200)
        return route.abort()
      }
      if (lifecycle) {
        if (action === "pause" && original.length === 2)
          return route.fulfill({ status: 503 })
        await release.promise
      }
      return route.fallback()
    }
    await p.route("**/api/admin/club/campaigns", intercept)
    return async () => {
      await shown("Retry original request")
      const before = lifecycle && (await snapshot())
      const translate = async (lang) => {
        const read = p.waitForResponse(
          (r) =>
            r.url() === base + "/api/admin/club/campaigns" &&
            r.request().postDataJSON().action === "list"
        )
        await p.locator("header select").selectOption(lang)
        assert.equal((await read).status(), 200)
      }
      if (lifecycle) {
        for (const lang of action === "pause"
          ? ["fr"]
          : action === "resume"
            ? ["fr", "ar"]
            : ["fr", "ar", "en"])
          await translate(lang)
        const retry = button(
          action === "pause"
            ? "Réessayer la demande initiale"
            : action === "resume"
              ? "إعادة إرسال الطلب الأصلي"
              : "Retry original request"
        )
        await expect(p.locator("article button").first()).toBeDisabled()
        await shot("lost-" + action)
        if (action === "pause") {
          await retry.click()
          await expect.poll(() => original.length).toBe(2)
          await expect(retry).toBeEnabled()
        }
        try {
          await retry.dblclick()
          await expect(retry).toBeDisabled()
        } finally {
          release.resolve()
        }
        await expect(retry).toHaveCount(0)
        assert.deepEqual(await snapshot(), before)
        if (action !== "cancel") await translate("en")
      } else {
        await click("Retry original request")
        await expect(button("Retry original request")).toHaveCount(0)
      }
      assert.equal(original.length, action === "pause" ? 3 : 2)
      for (const request of original) assert.deepEqual(request, original[0])
      await p.unroute("**/api/admin/club/campaigns", intercept)
    }
  }
  const saveAgain = await lose("save")
  await click("Customers")
  await expect(p.getByRole("dialog")).toBeVisible()
  await p.keyboard.press("Escape")
  await expect(input("name")).toHaveValue("Winter lunch")
  await click("Save draft")
  await saveAgain()
  await shown("Draft saved")
  await click("Back to campaigns")
  await click("Edit draft")
  await expect(input("name")).toHaveValue("Winter lunch")

  await click("Continue")
  await click("Continue")
  await p.getByLabel("Test email address").fill("staff@example.org")
  await click("Send test")
  await shown(/Check the audience/)
  await shot("40-validation")
  await p
    .getByRole("button", { name: /Audience/ })
    .first()
    .click()
  for (const k of [
    "all",
    "inactive",
    "birthdays",
    "stamps",
    "near",
    "tier",
    "spend",
    "new",
  ]) {
    console.log("segment", k)
    await p.locator(`[data-segment="${k}"]`).click({ timeout: 6000 })
    await shown(/Estimated audience/)
    await shot("06-" + k)
  }
  await click("Continue")
  await pickReward(p, "Olive fixed")
  const image = await sharp(
    Buffer.from(
      '<svg width="960" height="280" xmlns="http://www.w3.org/2000/svg"><rect width="960" height="280" fill="#214b38"/><circle cx="730" cy="130" r="115" fill="#ffebba"/><circle cx="730" cy="130" r="89" fill="#c55a33"/><path d="M685 126 Q700 20 795 120 Q710 181 685 126" fill="#426b45"/><text x="65" y="163" font-size="73" font-family="Georgia" fill="#fff4cf">Bon appétit</text></svg>'
    )
  )
    .png()
    .toBuffer()
  await p
    .locator("input[type=file]")
    .setInputFiles({ name: "lunch.png", mimeType: "image/png", buffer: image })
  await expect(input("alt")).toBeVisible({ timeout: 20000 })
  for (const [k, title, msg, alt] of [
    [
      "EN",
      "An invitation to lunch",
      "Take a break with us this week. Your Club voucher is ready for your next visit.",
      "A winter lunch",
    ],
    [
      "FR",
      "À table cet hiver",
      "Retrouvons-nous cette semaine autour d’un déjeuner. Votre bon vous attend au Club.",
      "Déjeuner d’hiver",
    ],
    [
      "AR",
      "دعوة إلى الغداء",
      "نتطلّع إلى لقائكم هذا الأسبوع. قسيمة النادي بانتظاركم في زيارتكم القادمة.",
      "غداء شتوي",
    ],
  ]) {
    await p
      .getByRole("button", { name: { EN: /^EN/, FR: /^FR/, AR: /^AR/ }[k] })
      .first()
      .click()
    await input("subject").fill(title)
    await input("message").fill(msg)
    await input("alt").fill(alt)
    await expect(frame.locator("h1")).toHaveText(title, { timeout: 15000 })
    await expect(frame.locator("img")).toHaveAttribute("alt", alt)
    await shot("08-editor-" + k)
    if (dir)
      await writeFile(
        dir + "/preview-" + k + ".html",
        await p.locator("iframe[title='Preview email']").getAttribute("srcdoc")
      )
  }
  await click("Continue")
  await click("Mobile")
  for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440]) {
    await p.setViewportSize({ width, height: 820 })
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      ),
      "Overflow " + width
    )
    if ([320, 390, 768].includes(width) && dir) {
      console.log("Preview viewport", width)
      await p
        .locator("iframe[title='Preview email']")
        .evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" })
        )
      await preview()
      await p.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => done(true))
              )
            )
          )
      )
      await p.screenshot({ path: dir + "/12-mobile-" + width + ".png" })
    }
  }
  await click("Desktop")
  await p.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await expect(p.locator("html")).toHaveClass(/dark/)
  await shot("38-dark")
  await p.emulateMedia({ colorScheme: "light" })
  await expect(p.locator("html")).not.toHaveClass(/dark/)
  await click("Save draft")
  await shown("Draft saved")
  await p.getByLabel("Test email address").fill("staff@example.org")
  await click("Send test")
  await shot("16-confirm")
  await click("Confirm")
  await shown("Accepted by provider")
  await shot("16-test")
  await lose("test")
  await click("Send test")
  await click("Confirm")
  await shown(/Test outcome unknown/)
  await expect(button("Retry original request")).toHaveCount(0)
  await expect(button("Send test")).toBeDisabled()
  await p.reload()
  await shown(/Test outcome unknown/)
  await expect(button("Create campaign")).toBeDisabled()
  await click("I’ve checked")
  await click("Edit draft")
  await expect(input("name")).toHaveValue("Winter lunch")
  const peer = await open()
  await button("Campaigns", peer).click()
  await button("Edit draft", peer).click()
  await peer.locator('[name="name"]').fill("Competing edit")
  // Recover the saved draft from a clean directory before the competing save.
  await p.reload()
  await click("Campaigns")
  await click("Edit draft")
  await expect(input("name")).toHaveValue("Winter lunch")
  await input("name").fill("Winter lunch ")
  const changed = p.waitForResponse(
    (r) =>
      r.url().endsWith("/campaigns") &&
      r.request().postDataJSON().action === "save"
  )
  await click("Save draft")
  assert.equal((await changed).status(), 200)
  await button("Save draft", peer).click()
  await expect(peer.getByText(/Club changed/)).toBeVisible()
  if (dir)
    await peer.screenshot({ path: dir + "/35-conflict.png", fullPage: true })
  const conflictVideo = peer.video()
  await peer.context().close()
  if (conflictVideo) {
    await conflictVideo.saveAs(dir + "/35-conflict.webm")
    await conflictVideo.delete()
  }
  await click("Continue")
  await preview()
  await review(p)
  await click("Schedule")
  await p.locator("input[type=datetime-local]").fill("2020-05-01T13:00")
  await shown(/Choose a future local time/)
  await p.locator("input[type=datetime-local]").fill("2035-05-01T13:00")
  await shot("18-time")
  const recoverSchedule = await lose("publish")
  await publish(p)
  await recoverSchedule()
  await shown("Scheduled")
  await shot("18-scheduled")
  const invoke = async () => {
    const r = await fetch(worker, {
      headers: { authorization: "Bearer " + secret },
    })
    assert.equal(r.status, 200)
  }
  await invoke()
  const lock = await pool.connect()
  try {
    await pool.query(
      "update rate_limits set count=1 where key='club:birthday:page'"
    )
    await lock.query("begin")
    await lock.query("select id from members order by id limit 1 for update")
    await invoke()
  } finally {
    await lock.query("rollback")
    lock.release()
  }
  assert.equal(
    (await pool.query("select from issued_rewards where origin='campaign'"))
      .rowCount,
    0
  )
  await p.locator("article summary").first().click()
  {
    const retry = await lose("cancel")
    await click("Cancel campaign")
    await click("Confirm")
    await retry()
  }
  await expect(
    p.getByRole("heading", { name: /Winter lunch · Canceled/ })
  ).toBeVisible()
  await shot("19-canceled")
  const publications = []
  await p.route("**/api/admin/club/campaigns", async (route) => {
    const req = route.request()
    if (
      req.headers()["content-type"] === "application/json" &&
      req.postDataJSON().action === "publish"
    ) {
      publications.push([req.headers()["idempotency-key"], req.postData()])
      if (publications.length === 1) {
        const result = await route.fetch()
        assert.equal(result.status(), 200)
        return route.abort()
      }
    }
    return route.continue()
  })
  await p.locator("article summary").first().click()
  await click("Duplicate")
  await input("name").fill("Club lunch")
  await click("Save draft")
  await shown("Draft saved")
  await click("Continue")
  await preview()
  await review(p)
  await publish(p)
  await expect(button("Retry original request")).toBeVisible()
  await shot("32-recovery")
  await click("Customers")
  await expect(button("Campaigns")).toHaveAttribute("aria-current", "page")
  await click("Retry original request")
  await shown("Ready for processing")
  assert.equal(publications.length, 2)
  assert.deepEqual(publications[0], publications[1])
  await shot("01-directory")
  await p.locator("article summary").first().click()
  {
    const retry = await lose("pause")
    await click("Pause")
    await click("Confirm")
    await retry()
  }
  await shown(/Club lunch · Paused/)
  await shot("25-paused")
  await invoke()
  await p.locator("article summary").first().click()
  {
    const retry = await lose("resume")
    await click("Resume")
    await click("Confirm")
    await retry()
  }
  await shown("Ready for processing")
  const reply = await fetch(worker, {
    headers: { authorization: "Bearer " + secret },
  })
  assert.equal(reply.status, 200)
  await click("Refresh")
  await shown("Finished")
  assert.equal(
    (
      await pool.query(
        "select id from issued_rewards where member_id=$1 and origin='campaign'",
        [id]
      )
    ).rowCount,
    1
  )
  await click("View results")
  await preview()
  await shot("21-results")
  await click("Back to campaigns")
  await click("Email activity")
  await p
    .locator("details summary")
    .filter({ hasText: "Club lunch" })
    .first()
    .click()
  await shown(/Attempts/)
  await shot("28-activity")
  await p.locator("select[name=status]").selectOption("uncertain")
  await click("Refresh")
  await shown("No matching emails")
  await click("Clear filters")
  await shown(/Club lunch/)
  await click("Back to campaigns")
  await input("q").fill("no-match")
  await click("Refresh")
  await shown("No matching campaigns")
  await click("Clear filters")
  // Directory and campaign requests share the same 180/minute IP budget.
  // Leave headroom for the four publications and recovery cases below.
  const { rows: [budget] } = await pool.query(
    "select count,window_start from rate_limits where key like 'clubAdmin:%' order by window_start desc,count desc limit 1"
  )
  const remaining = Number(budget.window_start) + 60000 - Date.now()
  if (budget.count >= 80 && remaining > 0) {
    console.log("Campaign fixture respecting Club minute window", budget.count)
    await new Promise(resolve => setTimeout(resolve, remaining))
  }
  for (const kind of ["dish", "category", "choice", "percent"]) {
    await p.locator("article summary").first().click()
    await click("Duplicate")
    await input("name").fill("Olive • " + kind)
    await click("Continue")
    await pickReward(p, "Olive " + kind)
    await preview()
    await shot("15-" + kind)
    await click("Save draft")
    await shown("Draft saved")
    await review(p)
    await publish(p)
    await shown("Ready for processing")
    if (kind === "dish") nextReply(capturePort, 450)
    await invoke()
    if (kind === "dish") {
      await click("Refresh")
      await shown("Ready for processing")
      await shot("23-retry")
      assert.equal(
        (
          await pool.query(
            "update mail_jobs set due=0 where purpose='campaign' and status='queued' and attempts=1"
          )
        ).rowCount,
        1
      )
      await invoke()
    }
    await click("Refresh")
    await expect(
      p.getByRole("heading", { name: "Olive • " + kind + " · Finished" })
    ).toBeVisible()
  }
  assert.equal(
    (
      await pool.query(
        "select distinct v.kind from issued_rewards r join reward_versions v on v.id=r.reward where r.origin='campaign' and r.member_id=$1",
        [id]
      )
    ).rowCount,
    5
  )
  await click("Customers")
  await p.locator("[name=q]").first().fill("Élise")
  await click("Search")
  await p.getByText("Élise", { exact: true }).click()
  await click("Email history")
  await shown(/Campaign · Accepted/)
  await shot("24-campaign-history")
  await click("Campaigns")
  await click("Create campaign")
  await input("name").fill("Winter gathering")
  await click("Continue")
  await p.getByText("Write your own or choose a starter").click()
  await shot("07-starters")
  await click("Use holiday invitation")
  await click("Lunch this weekend?")
  await p.keyboard.press("Escape")
  await expect(input("subject")).toHaveValue("A holiday invitation")
  await preview()
  await click("Save draft")
  await shown("Draft saved")
  await review(p)
  await shot("17-review")
  await expect(
    p.getByText(/25 attempts.*24 hours after the first slot is reserved/)
  ).toBeVisible()
  await publish(p)
  await shown("Ready for processing")
  await pool.query(
    "update rate_limits set count=24 where key like 'club:notifications:%:bulk'"
  )
  await invoke()
  await click("Refresh")
  await shown(/Daily sending allowance/)
  await shot("22-capacity")
  await p.locator("article summary").first().click()
  {
    const retry = await lose("cancel")
    await click("Cancel campaign")
    await click("Confirm")
    await retry()
  }
  await shown(/Winter gathering · Canceled/)
  await pool.query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
  values('birthday-sample',1,'birthday@example.org','birthday@example.org','Camille','123',
  to_date('2000-'||to_char((now() at time zone 'Africa/Tunis')::date,'MM-DD'),'YYYY-MM-DD'),'fr','PQRSMNAB',1);
  insert into birthday_policies(id,reward,prior,following)
  select 'global',id,0,0 from reward_versions where kind='fixed' limit 1`)
  await invoke()
  await invoke()
  assert.equal(
    (
      await pool.query(
        "select from mail_jobs where purpose='birthday' and member_id='birthday-sample' and status='sent'"
      )
    ).rowCount,
    1
  )
  await click("Customers")
  await p.locator("[name=q]").first().fill("Camille")
  await click("Search")
  await p.getByText("Camille", { exact: true }).click()
  await click("Email history")
  await shown(/Birthday · Accepted/)
  await shot("30-birthday-history")
  // The initial transport fails before delivery. Only the exact retry gets
  // the simulated authoritative refusal or session expiry.
  for (const status of [409, 401]) {
    await click("Campaigns")
    await click("Create campaign")
    await input("name").fill("Interrupted save")
    const attempts = []
    const intercept = async (route) => {
      const request = route.request()
      if (request.postDataJSON().action !== "save") return route.fallback()
      attempts.push([request.postData(), request.headers()["idempotency-key"]])
      return attempts.length === 1 ? route.abort() : route.fulfill({ status })
    }
    await p.route("**/api/admin/club/campaigns", intercept)
    await click("Save draft")
    await click("Retry original request")
    await shown(status === 401 ? /Session expired/ : /Club changed/)
    await expect(button("Retry original request")).toHaveCount(0)
    assert.equal(attempts.length, 2)
    assert.deepEqual(attempts[0], attempts[1])
    await p.unroute("**/api/admin/club/campaigns", intercept)
    await p.goto(entry)
    if (status === 401) {
      await shown(/A previous change was interrupted/)
      await expect(button("Create campaign")).toBeDisabled()
      await expect(button("Retry original request")).toHaveCount(0)
      await shot("marker-only")
      await click("I’ve checked")
    }
    await expect(button("Create campaign")).toBeEnabled()
    await click("Customers")
  }
  const second = await open(390)
  await second.locator("header select").selectOption("ar")
  await button("الحملات", second).click()
  await expect(second.getByText("Club lunch", { exact: true })).toBeVisible()
  if (dir)
    await second.screenshot({ path: dir + "/37-arabic.png", fullPage: true })
  const video = second.video()
  await second.context().close()
  if (video) {
    await video.saveAs(dir + "/mobile-arabic.webm")
    await video.delete()
  }
  console.log(
    "PASS campaign administration, artwork, test, schedule, cancellation and grant"
  )
}
