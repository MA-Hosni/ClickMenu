import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { capture, content, nextReply } from "../support/smtp.mjs"
import { sale } from "./loyalty.mjs"

export async function publicationMail(query, read, save, key) {
  const { runMail } = createRequire(import.meta.url)(
    "../../features/communications/worker.ts"
  )
  const sink = await capture()
  const env = { ...process.env }
  try {
    for (const k of Object.keys(process.env))
      if (k === "VERCEL" || k.startsWith("VERCEL_")) delete process.env[k]
    Object.assign(process.env, {
      NODE_ENV: "test",
      GMAIL_USER: "",
      GMAIL_APP_PASSWORD: "",
      SITE_URL: "https://olive.example",
      EMAIL_FROM_NAME: "Test Club",
      CLUB_SMTP_CAPTURE_PORT: "",
    })
    assert.equal((await runMail()).enabled, false)
    process.env.CLUB_SMTP_CAPTURE_PORT = sink.port
    await query("update mail_jobs set due=4102444800000 where status='queued'")
    const names = { en: "Sun", fr: "Soleil", ar: "شمس" }
    for (const [i, l] of Object.keys(names).entries()) {
      await query(
        `insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
        values ($1,1,$2,$2,$3,'123','1990-02-01',$1,$4,1)`,
        [l, l + "@example.org", "Guest " + l, "ACDEFGH" + "ABC"[i]]
      )
      await query(sale("paid" + l, 120000, "2026-02-01", { member: l }))
    }
    const current = await read("loyalty")
    const tiers = current.tiers.map((t) => ({
      ...t.presentation,
      level: t.level,
      archived: false,
      threshold: String(Number(t.threshold) / 1000),
      rate: String(t.bps / 100),
      color: t.presentation.color ?? "",
    }))
    Object.assign(tiers[1], { threshold: "90", rate: "8" })
    Object.assign(tiers[2], { threshold: "100", rate: "6", names })
    const publish = async (revision) => {
      const { levelReview } = await read("loyalty", { levelPreview: tiers })
      const id = key()
      const apply = () =>
        save("tiers", revision, { tiers, impact: levelReview.token }, id)
      const [result, duplicate] = await Promise.all([apply(), apply()])
      assert.deepEqual(duplicate, result)
      assert.deepEqual(await apply(), result)
      return result.revision
    }
    const jobs = async () =>
      (
        await query(`select j.status,j.language,j.attempts,v.level
      from mail_jobs j join tier_events e on e.id=j.id and e.member_id=j.member_id
      join tier_versions v on v.id=e.tier where j.purpose='tier' and j.id like 'publication:%'
      and j.member_id in ('en','fr','ar') order by j.language`)
      ).rows
    const promoted = await publish(current.config.revision)
    assert.deepEqual(
      (await jobs()).map((j) => j.level),
      Array(3).fill(tiers[2].level)
    )
    assert.equal(
      (
        await query(
          "select from tier_events where member_id in ('en','fr','ar')"
        )
      ).rowCount,
      6
    )
    tiers[2].rate = "12"
    const raised = await publish(promoted)
    tiers[2].rate = "3"
    await publish(raised)
    assert.equal((await jobs()).length, 3)
    await query(
      "update mail_jobs set due=4102444800000 where status='queued' and (purpose<>'tier' or member_id not in ('en','fr','ar'))"
    )
    nextReply(sink.port, 450)
    await runMail(1)
    assert.equal(
      (await jobs()).filter((j) => j.attempts === 1 && j.status === "queued")
        .length,
      1
    )
    sink.messages.length = 0
    await query(
      "update mail_jobs set due=0 where purpose='tier' and member_id in ('en','fr','ar')"
    )
    await Promise.all([runMail(), runMail()])
    await runMail()
    assert.equal((await runMail()).processed, 0)
    assert.equal(sink.messages.length, 3)
    for (const [l, name] of Object.entries(names)) {
      const message = sink.messages.find((m) =>
        m.includes("To: " + l + "@example.org")
      )
      assert.ok(message, l)
      const body = content(message, "plain")
      assert.ok(body.includes(name))
      assert.match(body, /12%/)
      assert.ok(content(message, "html").includes(name))
      for (const other of Object.keys(names))
        if (other !== l) assert.ok(!body.includes("Guest " + other))
    }
    assert.ok((await jobs()).every((j) => j.status === "sent"))
    // The worker can see a committed queued job while the reversal transaction
    // already owns its member. It must skip the lock and never dispatch it.
    await query(`insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
      values ('undo',1,'undo@example.org','undo@example.org','Fixture','123','1990-02-01','en','ACDEFGHD',1)`)
    await query(sale("pendingMail", 120000, "2026-02-02", { member: "undo" }))
    await query(
      "update mail_jobs set due=4102444800000 where status='queued' and purpose<>'tier'"
    )
    const load = createRequire(import.meta.url)
    const { withDatabaseTransaction } = load("../../db/transaction.ts")
    const { sql } = load("drizzle-orm")
    await withDatabaseTransaction(async (tx) => {
      await tx.execute(sql`insert into payment_reversals(id,payment_id,created_at,device_id,command_id,amount_millimes,reason)
        select id,id,created_at+1,device_id,'cancel-mail',amount_millimes,'fixture' from payments where id='pendingMail'`)
      assert.equal((await runMail(1)).processed, 0)
    })
    assert.equal((await runMail()).processed, 0)
    assert.deepEqual(
      (
        await query(
          "select status from mail_jobs where member_id='undo' and purpose='tier'"
        )
      ).rows,
      [{ status: "failed" }]
    )
    assert.equal(sink.messages.length, 3)
    console.log(
      "PASS six publication events, three local notices, protected 12%, EN FR AR, replay, transient retry and duplicate dispatch"
    )
  } finally {
    sink.close()
    for (const k of Object.keys(process.env))
      if (!(k in env)) delete process.env[k]
    Object.assign(process.env, env)
  }
}
