import assert from "node:assert/strict"
import { writeFile, mkdir } from "node:fs/promises"
import { randomBytes } from "node:crypto"
import { sale } from "./loyalty.mjs"

async function example(label, letter) {
  const dir = process.env.M07_REVIEW_DIR
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await writeFile(dir + "/" + label + ".html", letter.html)
  await writeFile(dir + "/" + label + ".txt", letter.text)
}

async function notificationChecks(query, sink, runMail) {
  const { prepareBirthdays } = load("../../features/communications/worker.ts")
  const { template } = load("../../features/communications/templates.ts")
  await example(
    "25-welcome",
    template(
      "welcome",
      "fr",
      "Café Olive",
      "Camille",
      "https://example.org/club"
    )()
  )
  await query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
 select 'ann'||i,1,'ann'||i||'@example.org','ann'||i||'@example.org','Camille','123',
 to_date('2000-'||to_char((now() at time zone 'Africa/Tunis')::date+i,'MM-DD'),'YYYY-MM-DD'),'fr','ANNAAAA'||chr(65+i),1
 from unnest(array[7,1,0]) i`)
  assert.equal(await prepareBirthdays(), 250)
  await query("update rate_limits set count=0 where key='club:birthday:page'")
  await prepareBirthdays()
  const cases = [
    ["crm8", "tier", "26-tier"],
    ["crm8", "stamp", "27-stamp"],
    ["crm1", "gift", "28-manual"],
    ["ann7", "birthday", "29-week"],
    ["ann1", "birthday", "29-tomorrow"],
    ["ann0", "birthday", "30-today"],
  ]
  await query(
    "update mail_jobs set due=4102444800000 where status='queued' and purpose in ('gift','tier','stamp','birthday')"
  )
  for (const [member, purpose, label] of cases) {
    const params = [member, purpose]
    assert.equal(
      (
        await query(
          "update mail_jobs set due=0 where member_id=$1 and purpose=$2 and status='queued'",
          params
        )
      ).rowCount,
      1,
      label
    )
    const before = sink.messages.length
    assert.equal((await runMail(1)).processed, 1, label)
    assert.equal(sink.messages.length, before + 1, label)
    const mime = sink.messages.at(-1)
    if (purpose === "tier") {
      assert.match(content(mime, "plain"), /فضي/)
      assert.match(content(mime, "plain"), /8%/)
    }
    if (purpose === "stamp")
      assert.match(content(mime, "plain"), /اكتملت بطاقة الأختام/)
    assert.match(content(mime, "plain"), /https:\/\/olive.example\/club/)
    await example(label, {
      html: content(mime, "html"),
      text: content(mime, "plain"),
    })
    assert.equal(
      (
        await query(
          "select from mail_jobs where member_id=$1 and purpose=$2 and status='sent'",
          params
        )
      ).rowCount,
      1,
      label
    )
  }
  sink.messages.length = 0
  console.log(
    "PASS earned tier, frozen stamp, manual and three local birthday messages"
  )
}
async function authDuringBacklog(sink) {
  const { clubHandler } = load("../../features/members/http.ts")
  const tasks = []
  const call = clubHandler("challenge", (task) => tasks.push(task))
  for (const body of [
    {
      purpose: "register",
      fullName: "Test Member",
      email: "new@example.org",
      phone: "+216 12 345 678",
      language: "fr",
      birthday: "2000-01-01",
    },
    { purpose: "login", email: "ann0@example.org" },
  ]) {
    const response = await call(
      new Request("https://localhost/api/club/challenge", {
        method: "POST",
        headers: {
          origin: "https://localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      })
    )
    assert.equal(response.status, 202)
    const before = sink.messages.length
    while (tasks.length) await tasks.shift()()
    assert.equal(sink.messages.length, before + 1, body.purpose)
  }
  console.log("PASS both OTP paths during promotional exhaustion")
}
import { createRequire } from "node:module"
import { capture, content } from "../support/smtp.mjs"
const load = createRequire(import.meta.url)
export async function checkCampaigns(query, cookie, reward, key) {
  const { command, preview, directory } = load(
    "../../features/communications/admin.ts"
  )
  const { runMail, finish } = load("../../features/communications/worker.ts")
  const { senderKey } = load("../../features/communications/budget.ts")
  const sink = await capture()
  const env = { ...process.env }
  try {
    for (const k of Object.keys(process.env))
      if (k === "VERCEL" || k.startsWith("VERCEL_")) delete process.env[k]
    Object.assign(process.env, {
      NODE_ENV: "development",
      MEMBER_OTP_KEY: randomBytes(32).toString("base64"),
      TRUSTED_INGRESS_MODE: "",
      CLUB_SMTP_CAPTURE_PORT: sink.port,
      GMAIL_USER: "",
      GMAIL_APP_PASSWORD: "",
      EMAIL_FROM_NAME: "Test Club",
      SITE_URL: "https://olive.example/menu?table=77",
    })
    await notificationChecks(query, sink, runMail)
    const copy = { en: "Lunch", fr: "Déjeuner", ar: "الغداء" }
    const draft = {
      name: "Lunch",
      message: copy,
      subject: copy,
      segment: "all",
      amount: 0,
      reward,
    }
    const call = (action, params, k = key()) =>
      command(cookie, k, { action, confirm: true, ...params })
    const get = async (id) =>
      (await directory(cookie, {})).rows.find((r) => r.id === id)
    await assert.rejects(directory(null, {}), { status: 401 })
    const t = performance.now()
    const sample = await preview(cookie, { draft, language: "ar" })
    assert.ok(sample.estimate.total >= 10000)
    assert.equal(sample.estimate.sample.length, 5)
    console.log(
      "Audience count and sample ms",
      Math.round(performance.now() - t)
    )
    const { audience } = load("../../features/communications/audience.ts")
    const { sql } = load("drizzle-orm")
    const db = load("../../db/transaction.ts")
    const matches = (segment, amount, member, now = Date.now()) =>
      db.withDatabaseTransaction(
        async (tx) =>
          (
            await tx.execute(
              sql`select id from (${audience({ ...draft, segment, amount }, now, "Africa/Tunis")}) m where id=${member}`
            )
          ).rows.length
      )
    for (const [segment, amount, person, expected, now] of [
      ["tier", 0, "crm1", 1],
      ["tier", 1, "crm8", 1],
      ["spend", 4000, "crm1", 1],
      ["spend", 4001, "crm1", 0],
      ["near", 146000, "crm1", 1],
      ["near", 145999, "crm1", 0],
      ["inactive", 30, "crm9", 1],
      ["new", 30, "crm9", 1, 30 * 86400000 + 1],
      ["new", 30, "crm9", 0, 30 * 86400000 + 2],
      ["birthdays", 1, "crm9", 1, Date.parse("2027-02-27T23:00Z")],
      ["birthdays", 1, "crm9", 0, Date.parse("2028-02-27T23:00Z")],
      ["stamps", 1, "crm9", 0],
    ])
      assert.equal(
        await matches(segment, amount, person, now),
        expected,
        segment + " " + amount
      )
    for (const segment of [
      "new",
      "inactive",
      "birthdays",
      "near",
      "spend",
      "stamps",
    ]) {
      const result = await preview(cookie, {
        draft: { ...draft, segment, amount: 1 },
        language: "en",
      })
      assert.ok(result.estimate.total >= 0)
    }
    const grants = async () =>
      (
        await query(
          "select count(*) total from issued_rewards where origin='campaign'"
        )
      ).rows[0].total
    const before = await grants()
    const french = (await preview(cookie, { draft, language: "fr" })).letter
    const test = await preview(
      cookie,
      { draft, language: "fr", email: "test@example.org" },
      true
    )
    assert.equal(test.outcome, "sent")
    assert.equal(await grants(), before)
    const mime = sink.messages[0]
    assert.match(mime, /^To: test@example\.org\r?$/m)
    assert.match(mime, /^From: Test Club <club@example\.invalid>/m)
    const subject = mime
      .match(/^Subject: (.+)/m)[1]
      .replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, b) =>
        Buffer.from(b, "base64").toString()
      )
    assert.equal(subject, "[TEST] Déjeuner")
    for (const [part, expected] of [
      ["plain", french.text],
      ["html", french.html],
    ]) {
      assert.equal(
        content(mime, part)
          .replaceAll("\r\n", "\n")
          .replaceAll("[TEST] ", "")
          .trim(),
        expected.trim()
      )
    }
    await assert.rejects(
      preview(
        cookie,
        { draft, language: "en", email: "one@example.org, two@example.org" },
        true
      ),
      { status: 400 }
    )
    const { encodeArtwork } = load("../../features/communications/artwork.ts")
    await assert.rejects(encodeArtwork(Buffer.from("<svg/>"), "image/png"))
    await assert.rejects(encodeArtwork(Buffer.alloc(3000001), "image/jpeg"))
    const { holiday } = load("../../features/admin/i18n/campaigns.ts")
    await example(
      "31-holiday",
      (
        await preview(cookie, {
          draft: { ...draft, ...holiday, reward: null },
          language: "en",
        })
      ).letter
    )
    assert.match(content(sink.messages[0], "html"), /Déjeuner/)
    assert.equal(
      (await query("select from mail_jobs where purpose='campaign'")).rowCount,
      0
    )
    const saved = await call("save", { draft })
    const id = saved.resourceId
    const change = { id, draft, revision: 1 }
    const race = await Promise.allSettled([
      call("save", change),
      call("save", change),
    ])
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1)
    const k = key(),
      publish = { ...change, revision: 2, zone: "Africa/Tunis" }
    const start = performance.now()
    const result = await call("publish", publish, k)
    console.log("Freeze ms", Math.round(performance.now() - start))
    assert.equal((await call("publish", publish, k)).revision, result.revision)
    assert.equal((await get(id)).total, sample.estimate.total)
    await assert.rejects(directory(null, { action: "activity" }), {
      status: 401,
    })
    await assert.rejects(
      directory(cookie, { action: "activity", purpose: "login" }),
      { status: 400 }
    )
    const activityStart = performance.now()
    const pageOf = (page, status = "queued") =>
      directory(cookie, {
        action: "activity",
        purpose: "campaign",
        status,
        page,
      })
    // One frozen job per member here. Other campaigns may repeat members.
    const expected = (
      await query(
        "select member_id from mail_jobs where campaign=$1 order by created_at desc,id",
        [id]
      )
    ).rows.map((row) => row.member_id)
    assert.equal(expected.length, sample.estimate.total)
    const pages = [await pageOf(0), await pageOf(1)]
    const seen = new Set()
    for (const [page, activity] of pages.entries()) {
      assert.equal(activity.rows.length, 20)
      assert.equal(activity.more, true)
      assert.deepEqual(
        activity.rows.map((row) => row.member),
        expected.slice(page * 20, page * 20 + 20)
      )
      assert.deepEqual(await pageOf(page), activity)
      for (const row of activity.rows) {
        assert.equal(row.purpose, "campaign")
        assert.equal(row.status, "queued")
        seen.add(row.member)
        assert.equal(row.campaign, draft.name)
        assert.deepEqual(Object.keys(row).sort(), [
          "attempts",
          "campaign",
          "created_at",
          "language",
          "member",
          "purpose",
          "recipient",
          "status",
          "updated_at",
        ])
      }
    }
    assert.equal(seen.size, 40)
    const last = Math.floor((expected.length - 1) / 20)
    const end = await pageOf(last)
    assert.equal(end.more, false)
    assert.deepEqual(
      end.rows.map((row) => row.member),
      expected.slice(last * 20)
    )
    assert.deepEqual(await pageOf(last + 1), { rows: [], more: false })
    assert.deepEqual(await pageOf(0, "sent"), { rows: [], more: false })
    console.log(
      "Activity pagination checks ms",
      Math.round(performance.now() - activityStart)
    )
    await call("pause", { id, revision: 3 })
    await query(
      "update mail_jobs set status='skipped' where purpose in ('tier','stamp','birthday','gift') and status='queued'"
    )
    assert.equal((await runMail()).processed, 0)
    // Owner exclusion after freeze, before resume. The worker must never
    // reserve capacity or issue a grant for this stopped recipient.
    assert.equal(
      (
        await query(
          "update mail_jobs set status='skipped',updated_at=greatest(created_at,$3),due=0 where campaign=$1 and member_id=$2 and status='queued'",
          [id, "crm6", Date.now()]
        )
      ).rowCount,
      1
    )
    await call("resume", { id, revision: 4 })
    await query(
      "update mail_jobs set due=due+86400000 where purpose='campaign' and member_id<>'crm1' and status='queued'"
    )
    sink.replies.push(450)
    await Promise.all([runMail(1), runMail(1)])
    assert.equal(sink.messages.length, 2)
    const status = async () =>
      (
        await query(
          "select * from mail_jobs where campaign=$1 and member_id='crm1'",
          [id]
        )
      ).rows[0]
    assert.equal((await status()).status, "queued")
    assert.equal(
      (
        await query(
          "select from mail_jobs where campaign=$1 and member_id='crm6' and status='skipped' and attempts=0",
          [id]
        )
      ).rowCount,
      1
    )
    assert.equal((await get(id)).issued, 1)
    assert.equal((await runMail(1)).processed, 0)
    await query(
      "update mail_jobs set due=0 where campaign=$1 and member_id='crm1'",
      [id]
    )
    sink.replies.push("disconnect")
    await runMail(1)
    assert.equal((await status()).failure, "interrupted")
    assert.equal(
      await finish((await status()).id, "obsolete", 2, "sent"),
      false
    )
    assert.equal((await get(id)).issued, 1)
    assert.equal((await runMail(1)).processed, 0)
    await query(
      "update mail_jobs set due=0 where campaign=$1 and member_id in ('crm3','crm4')",
      [id]
    )
    sink.replies.push(550, 250)
    await runMail(2)
    await example("32-campaign", {
      html: content(sink.messages.at(-1), "html"),
      text: content(sink.messages.at(-1), "plain"),
    })
    const totals = await get(id)
    assert.deepEqual(
      [totals.failed, totals.accepted, totals.uncertain, totals.issued],
      [1, 1, 1, 3]
    )
    const { reserve } = load("../../features/communications/budget.ts")
    const { withDatabaseTransaction } = load("../../db/transaction.ts")
    await query("update rate_limits set count=24 where key=$1", [
      senderKey() + ":bulk",
    ])
    const allocations = await Promise.all(
      Array.from({ length: 4 }, () =>
        withDatabaseTransaction((tx) => reserve(tx, true))
      )
    )
    assert.equal(allocations.filter(Boolean).length, 1)
    await query("update rate_limits set count=25 where key=$1", [
      senderKey() + ":bulk",
    ])
    await query(
      "update mail_jobs set due=0 where campaign=$1 and member_id='crm5'",
      [id]
    )
    assert.equal((await runMail(1)).processed, 0)
    assert.equal((await get(id)).issued, 3)
    await authDuringBacklog(sink)
    await query("update rate_limits set window_start=1 where key=$1", [
      senderKey() + ":bulk",
    ])
    sink.replies.push(535)
    await runMail(1)
    assert.equal((await directory(cookie, {})).capacity, "blocked")
    await query(
      sale("during-outage", 22000, new Date().toISOString(), { member: "crm7" })
    )
    assert.equal(
      (
        await query(
          "select from visit_settlements s join loyalty_entries e on s.visit_id=e.visit_id where s.visit_id='during-outage' and e.spend=22000"
        )
      ).rowCount,
      1
    )
    await call("cancel", { id, revision: 5 })
    const final = await get(id)
    assert.equal(final.pending, 0)
    assert.equal(final.issued, 4)
    assert.equal(final.stopped, final.total - 3)
    await query("update rate_limits set window_start=1 where key=$1", [
      senderKey() + ":block",
    ])
    // A recipient registered after publication cannot enter the original set.
    await query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      values('late',1,'late@example.org','late@example.org','Late','123','2000-01-01','en','ZZZMMMMM',1)`)
    assert.equal((await get(id)).total, sample.estimate.total)
    const plain = { ...draft, reward: null, segment: "tier", amount: 1 }
    const other = (await call("save", { draft: plain })).resourceId
    await call("publish", {
      id: other,
      draft: plain,
      revision: 1,
      zone: "Africa/Tunis",
    })
    assert.ok((await get(other)).pending >= 1)
    await runMail(1)
    assert.equal((await get(other)).accepted, 1)
    assert.equal((await get(other)).issued, 0)
    const interrupted = (await call("save", { draft: { ...plain, amount: 0 } }))
      .resourceId
    await call("publish", {
      id: interrupted,
      draft: { ...plain, amount: 0 },
      revision: 1,
      zone: "Africa/Tunis",
    })
    await query(
      "update mail_jobs set created_at=1,updated_at=1,status='sending',attempts=1,lease='lost' where campaign=$1 and member_id='late'",
      [interrupted]
    )
    await runMail(0)
    assert.equal((await get(interrupted)).uncertain, 1)
    await call("cancel", { id: interrupted, revision: 2 })
    await verifyInlineDelivery(sink)
    console.log(
      "PASS campaigns, local test, replay, frozen recipients, competing workers, retry, loss, permanent failure, capacity and cancel"
    )
  } finally {
    sink.close()
    for (const name of Object.keys(process.env))
      if (!(name in env)) delete process.env[name]
    Object.assign(process.env, env)
  }
}

async function verifyInlineDelivery(sink) {
  const { render, rewardDetails } = load(
    "../../features/communications/campaign.ts"
  )
  const { attach } = load("../../features/communications/admin.ts")
  const { sender } = load("../../features/communications/smtp.ts")
  const jpeg = await load("sharp")({
    create: { width: 300, height: 480, channels: 3, background: "#354431" },
  })
    .jpeg()
    .toBuffer()
  const facts = rewardDetails(
    "en",
    {
      kind: "fixed",
      value: "5000",
      minimum: "0",
      labels: { en: "House voucher" },
      days: 14,
    },
    "Africa/Tunis",
    Date.parse("2027-12-31"),
    Date.parse("2028-01-02T23:00Z")
  )
  const make = (src) =>
    render(
      "en",
      "Café Olive",
      "Lina",
      "Brunch",
      "Sunday",
      "https://olive.example/menu",
      facts,
      { src, alt: "Our terrace" }
    )
  const data = "data:image/jpeg;base64," + jpeg.toString("base64")
  const preview = make(data)
  assert.equal(
    await sender()("lina@example.org", attach(make("cid:campaign@club"), jpeg)),
    "sent"
  )
  const mime = sink.messages.at(-1)
  assert.match(mime, /^Subject: Brunch/m)
  assert.match(mime, /^To: lina@example.org/m)
  assert.match(mime, /Content-ID: <campaign@club>/i)
  assert.match(mime, /Content-Disposition: inline/i)
  const part = mime.split("Content-Type: image/jpeg")[1]
  assert.ok(part)
  assert.deepEqual(
    Buffer.from(part.split("\r\n\r\n")[1].split("\r\n--")[0], "base64"),
    jpeg
  )
  const html = content(mime, "html").replaceAll("\r\n", "\n").trim()
  assert.equal(html.replace("cid:campaign@club", data), preview.html)
  assert.equal(
    content(mime, "plain").replaceAll("\r\n", "\n").trim(),
    preview.text
  )
  for (const source of [html, preview.text]) {
    assert.match(source, /5 TND/)
    assert.match(source, /Dec 31, 2027 – Jan 2, 2028/)
    assert.match(source, /https:\/\/olive.example\/club/)
  }
}
