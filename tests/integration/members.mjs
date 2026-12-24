import "../support/register-types.mjs"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import { mock } from "node:test"
import pg from "pg"

const load = createRequire(import.meta.url)
export async function testMembers(config) {
  assert.equal(config.database, "first_run")
  assert.equal(config.host, "127.0.0.1")
  const { createPostgresTransactionRunner } = load("../../db/transaction.ts")
  const { createMemberAuth } = load("../../features/members/auth.ts")
  const pool = new pg.Pool({ ...config, max: 5 })
  const query = (text, params) => pool.query(text, params)
  const scalar = async (text, params) => Object.values((await query(text, params)).rows[0])[0]
  const count = table => scalar("SELECT count(*)::int FROM " + table)
  let now = Date.parse("2026-12-24T12:00Z")
  const sent = new Map()
  const send = async message => async code => {
    sent.set(message.challengeId, { ...message, code })
    return "sent"
  }
  const codes = ["ABCDEFGH", "ABCDEFGH", "BCDEFGHJ"]
  const options = {
    transaction: createPostgresTransactionRunner(pool), now: () => now,
    secret: randomBytes(32).toString("base64"), generateCode: () => codes.shift() ?? "CDEFGHJK",
  }
  const auth = createMemberAuth(options)
  const profile = { fullName: "آمنة", email: "Member+one@Example.org", phone: "+21612345678",
    language: "ar", birthday: "2000-02-29" }
  const ip = "192.0.2.1"
  const register = (data = profile, deliver = send) => auth.request("register", data, ip, deliver)
  const login = () => auth.request("login", { email: profile.email }, ip, send)
  const verify = (id, purpose = "register", code = sent.get(id).code) => auth.verify(purpose, id, code, ip)
  const v2Credentials = async () => (await query(`SELECT
    (SELECT jsonb_agg(s ORDER BY token_hash) FROM sessions s) staff,
    (SELECT jsonb_agg(c ORDER BY id) FROM participant_credentials c) ordering`)).rows[0]
  try {
    const before = await v2Credentials()
    assert.ok(before.staff.length && before.ordering.length)
    const service = await Promise.all(["table_visits", "payments"].map(count))
    await assert.rejects(register({ ...profile, birthday: "2026-12-25" }), { field: "birthday" })
    assert.equal(await scalar("SELECT count FROM rate_limits WHERE key LIKE 'club:requestIp:%'"), 1)
    const unknown = await login()
    assert.equal(sent.has(unknown), false)
    assert.equal(await auth.verify("login", unknown, "000000", ip), null)
    now += 60000
    // Distinct IP counters force the race to reach identity and row locks.
    const ids = await Promise.all([register(), auth.request("register",
      { ...profile, email: " member+ONE@example.org " }, "192.0.2.2", send)])
    const id = ids.find(key => sent.has(key))
    assert.ok(id)
    assert.equal(sent.size, 1)
    assert.equal(await count("members"), 0)
    assert.equal(await count("member_challenges"), 1)
    assert.equal(await verify(id, "login"), null)
    const wrong = sent.get(id).code === "999999" ? "000000" : "999999"
    assert.equal(await verify(id, "register", wrong), null)
    assert.equal(await scalar("SELECT attempts FROM member_challenges WHERE id=$1", [id]), 1)
    console.log("PASS concurrent normalized registration, cooldown, purpose and persistent wrong attempt")

    await query("ALTER TABLE member_sessions ADD CONSTRAINT inject_failure CHECK (false)")
    await assert.rejects(verify(id), /member_auth_unavailable/)
    assert.equal(await count("members"), 0)
    assert.equal(await count("member_sessions"), 0)
    assert.equal(await scalar("SELECT state FROM member_challenges WHERE id=$1", [id]), "open")
    assert.equal(await scalar("SELECT count(*)::int FROM mail_jobs WHERE purpose='welcome'"), 0)
    await query("ALTER TABLE member_sessions DROP CONSTRAINT inject_failure")
    const results = await Promise.all([verify(id), auth.verify("register", id, sent.get(id).code, "192.0.2.2")])
    const session = results.find(Boolean)
    assert.equal(results.filter(Boolean).length, 1)
    assert.equal(await verify(id), null)
    assert.equal(await count("members"), 1)
    assert.equal(await count("member_sessions"), 1)
    assert.equal(await scalar("SELECT birthday::text FROM members"), profile.birthday)
    assert.equal(await scalar("SELECT language FROM members"), "ar")
    assert.equal(await scalar("SELECT email_key FROM members"), profile.email.toLowerCase())
    assert.equal(await scalar("SELECT count(*)::int FROM mail_jobs WHERE purpose='welcome'"), 1)
    assert.equal(await scalar("SELECT count(*)::int FROM member_challenges WHERE code_digest IS NOT NULL OR email IS NOT NULL OR full_name IS NOT NULL"), 0)
    assert.equal(await scalar("SELECT count(*)::int FROM rate_limits WHERE key LIKE '%@%'"), 0)
    assert.equal(await scalar("SELECT count(*)::int FROM member_sessions WHERE token_digest=$1", [session.token]), 0)
    assert.equal(await auth.session(session.token), session.memberId)
    assert.equal(await auth.session("ABCDEFGH"), null)
    assert.equal(await auth.session(id), null)
    assert.equal(await auth.session(randomBytes(32).toString("hex")), null)
    assert.equal(await auth.session(randomBytes(32).toString("base64url")), null)
    assert.deepEqual(await v2Credentials(), before)
    assert.deepEqual(await Promise.all(["table_visits", "payments"].map(count)), service)
    console.log("PASS rollback, concurrent single consumption, scrub, welcome, session and V2 isolation")

    const duplicate = "INSERT INTO members SELECT (jsonb_populate_record(NULL::members,to_jsonb(m) || $1::jsonb)).* FROM members m LIMIT 1"
    await assert.rejects(query(duplicate, [{ id: "dup", email: profile.email.toUpperCase(), code: "DEFGHJKM" }]), { code: "23505" })
    await assert.rejects(query(duplicate, [{ id: "dup", email: "dup@example.org", email_key: "dup@example.org" }]), { code: "23505" })
    await assert.rejects(query("UPDATE member_sessions SET member_id='absent'"), { code: "23503" })
    await assert.rejects(query("UPDATE members SET email_key='unrelated'"), { code: "23514" })
    await assert.rejects(query("UPDATE members SET language='de'"), { code: "23514" })
    await assert.rejects(query("UPDATE members SET phone=''"), { code: "23514" })
    await assert.rejects(query(`INSERT INTO mail_jobs(id,member_id,created_at,updated_at,purpose,language,status,attempts)
      SELECT 'duplicate',id,1,1,'welcome',language,'queued',0 FROM members`), { code: "23505" })
    const other = await register({ ...profile, email: "other@example.org" })
    assert.ok(await verify(other))
    assert.equal(await count("members"), 2)
    assert.equal(await scalar("SELECT count(*)::int FROM members WHERE code='BCDEFGHJ'"), 1)
    let collisions = 0
    const colliding = createMemberAuth({ ...options, generateCode: () => { collisions++; return "ABCDEFGH" } })
    const stuck = await register({ ...profile, email: "collision@example.org" })
    await assert.rejects(colliding.verify("register", stuck, sent.get(stuck).code, ip), /member_auth_unavailable/)
    assert.equal(collisions, 5)
    assert.equal(await count("members"), 2)
    assert.equal(await scalar("SELECT state FROM member_challenges WHERE id=$1", [stuck]), "open")
    now += 60000
    const repeat = await register({ ...profile, fullName: "Replacement" })
    assert.equal((await verify(repeat)).memberId, session.memberId)
    assert.equal(await scalar("SELECT full_name FROM members WHERE id=$1", [session.memberId]), profile.fullName)
    assert.equal(await scalar("SELECT count(*)::int FROM mail_jobs WHERE purpose='welcome'"), 2)
    console.log("PASS database uniqueness, foreign key, collision retry and immutable existing identity")

    now += 60000
    const old = await login()
    now += 60000
    const fresh = await login()
    assert.equal(await verify(old, "login"), null)
    const loggedIn = await verify(fresh, "login")
    assert.equal(loggedIn.memberId, session.memberId)
    assert.notEqual(loggedIn.token, session.token)
    await auth.revoke(session.token)
    assert.equal(await auth.session(session.token), null)
    assert.equal(await auth.session(loggedIn.token), session.memberId)
    console.log("PASS supersession, fresh login and independent revocation")

    now += 3600000
    for (let cycle = 0; cycle < 3; cycle++) {
      const challenge = await login()
      const bad = sent.get(challenge).code === "111111" ? "222222" : "111111"
      for (let i = 0; i < 5; i++) assert.equal(await verify(challenge, "login", bad), null)
      assert.equal(await verify(challenge, "login"), null)
      assert.equal(await scalar("SELECT attempts FROM member_challenges WHERE id=$1", [challenge]), 5)
      now += 60000
    }
    const blocked = await login()
    assert.ok(sent.has(blocked))
    assert.equal(await verify(blocked, "login"), null)
    console.log("PASS exhausted challenges and aggregate verification limit across resends")

    now += 3600000
    const failure = await register({ ...profile, email: "failed@example.org" }, async () => async () => { throw Error("sensitive") })
    assert.equal(await scalar("SELECT status FROM mail_jobs WHERE challenge_id=$1", [failure]), "failed")
    assert.equal(await scalar("SELECT failure FROM mail_jobs WHERE challenge_id=$1", [failure]), "delivery")
    assert.equal(await scalar("SELECT code_digest FROM member_challenges WHERE id=$1", [failure]), null)
    now += 60000
    const expired = await register({ ...profile, email: "failed@example.org" })
    assert.ok(sent.has(expired))
    const abandoned = await register({ ...profile, email: "abandoned@example.org" })
    // Simulate process loss between the immediate send and the status write.
    await query("UPDATE mail_jobs SET status='sending' WHERE challenge_id=$1", [abandoned])
    now += 600000
    assert.equal(await verify(expired), null)
    await auth.cleanup()
    assert.equal(await scalar("SELECT failure FROM mail_jobs WHERE challenge_id=$1", [abandoned]), "interrupted")
    assert.equal(await scalar("SELECT email FROM member_challenges WHERE id=$1", [abandoned]), null)
    now = loggedIn.expiresAt
    assert.equal(await auth.session(loggedIn.token), null)
    await auth.cleanup()
    assert.equal(await count("member_sessions"), 0)
    assert.deepEqual(await v2Credentials(), before)
    console.log("PASS failed delivery, fresh resend, expiry and bounded cleanup")

    let pause = true
    const delayed = createMemberAuth({ ...options, transaction: async work => {
      const result = await options.transaction(work)
      if (pause) {
        pause = false
        now += 600000
      }
      return result
    } })
    const stale = await delayed.request("register", { ...profile, email: "timer@example.org" }, ip, send)
    assert.equal(sent.has(stale), false, "expired after commit must not be submitted")
    const state = id => scalar("SELECT state FROM member_challenges WHERE id=$1", [id])
    const failureOf = id => scalar("SELECT failure FROM mail_jobs WHERE challenge_id=$1", [id])
    assert.equal(await state(stale), "expired")
    assert.equal(await failureOf(stale), "interrupted")

    // Delay preparation while another request commits on a separate transaction.
    const replacing = { ...profile, email: "replace@example.org" }
    let replacement
    const superseded = await register(replacing, async message => {
      now += 60000
      replacement = await register(replacing)
      return send(message)
    })
    assert.equal(await state(superseded), "superseded")
    assert.equal(sent.has(superseded), false)
    assert.equal(await failureOf(superseded), "interrupted")
    assert.equal(await state(replacement), "open")
    assert.ok(await verify(replacement))

    const invalid = await register({ ...profile, email: "invalid@example.org" }, async message => {
      // Model a terminal challenge independently of the still-sending mail row.
      await query(`UPDATE member_challenges SET state='failed', closed_at=$2, code_digest=NULL,
        email=NULL,email_key=NULL,full_name=NULL,phone=NULL,birthday=NULL WHERE id=$1`, [message.challengeId, now])
      return send(message)
    })
    assert.equal(sent.has(invalid), false)
    assert.equal(await state(invalid), "failed")
    assert.equal(await failureOf(invalid), "interrupted")
    console.log("PASS expiry after commit, supersession, replacement verification and invalidation before dispatch")

    const cleaned = await register({ ...profile, email: "cleaned@example.org" }, async message => {
      now += 600000
      await auth.cleanup()
      return send(message)
    })
    assert.equal(sent.has(cleaned), false)
    assert.equal(await failureOf(cleaned), "interrupted")
    assert.equal(await state(cleaned), "expired")
    const terminal = await register({ ...profile, email: "terminal@example.org" }, async message => {
      await query("UPDATE mail_jobs SET status='failed', failure='interrupted' WHERE challenge_id=$1", [message.challengeId])
      return send(message)
    })
    assert.equal(sent.has(terminal), false)
    assert.equal(await state(terminal), "open")
    assert.equal(await failureOf(terminal), "interrupted")
    const late = await register({ ...profile, email: "late@example.org" }, async () => async () => {
      now += 600000
      await auth.cleanup()
      return "sent"
    })
    assert.equal(await state(late), "expired")
    assert.equal(await failureOf(late), "interrupted")
    let nextLogin
    const rejected = await auth.request("login", { email: profile.email }, ip, async () => async () => {
      now += 60000
      nextLogin = await login()
      return "failed"
    })
    assert.equal(await state(rejected), "superseded")
    assert.equal(await failureOf(rejected), "delivery")
    assert.equal((await verify(nextLogin, "login")).memberId, session.memberId)
    console.log("PASS cleanup before submission, terminal job suppression and late provider result fencing")

    let checkedOut, plaintext, leaked = false
    const auditCounts = () => Promise.all(["admin_audit_events", "activity_events"].map(count))
    const auditBefore = await auditCounts()
    const logs = ["log", "info", "warn", "error", "debug"].map(name => mock.method(console, name, () => {}))
    try {
      const normal = await register({ ...profile, email: "normal@example.org" }, async message => {
        leaked = Object.hasOwn(message, "code")
        return async code => {
          checkedOut = pool.totalCount - pool.idleCount
          plaintext = code
          return "sent"
        }
      })
      assert.equal(checkedOut, 0)
      assert.ok(typeof plaintext === "string" && /^\d{6}$/.test(plaintext))
      assert.equal(leaked, false)
      assert.equal(await scalar("SELECT status FROM mail_jobs WHERE challenge_id=$1", [normal]), "sent")
      const rows = await query(`SELECT to_jsonb(c) challenge, to_jsonb(j) job FROM member_challenges c
        JOIN mail_jobs j ON j.challenge_id=c.id WHERE c.id=$1`, [normal])
      assert.equal(rows.rowCount, 1)
      assert.equal(JSON.stringify(rows.rows).includes(JSON.stringify(plaintext)), false)
      assert.deepEqual(await auditCounts(), auditBefore)
      assert.ok(logs.every(log => log.mock.callCount() === 0))
    } finally {
      for (const log of logs) log.mock.restore()
    }
    console.log("PASS immediate submission releases the connection and keeps the code out of persisted metadata and logs")

    now += 3600000
    for (let i = 0; i < 5; i++) {
      assert.ok(sent.has(await login()))
      now += 60000
    }
    assert.equal(sent.has(await login()), false)
    // Exercise shared Wi-Fi headroom and the actual delivery ceiling without
    // performing hundreds of sends. No raw address appears in a counter key.
    await query("UPDATE rate_limits SET count=239 WHERE key LIKE 'club:requestIp:%'")
    assert.ok(sent.has(await register({ ...profile, email: "last@example.org" })))
    assert.equal(sent.has(await register({ ...profile, email: "over@example.org" })), false)
    await query("UPDATE rate_limits SET count=400 WHERE key='club:delivery:otp'")
    const capped = await auth.request("register", { ...profile, email: "capped@example.org" }, "192.0.2.3", send)
    assert.equal(sent.has(capped), false)
    assert.equal(await scalar("SELECT count(*)::int FROM rate_limits WHERE key LIKE '%192.0.2.%'"), 0)
    console.log("PASS shared IP, identity resend and sender budgets")

    const hour = 3600000
    now += 24 * hour
    const start = now
    const total = "club:delivery:otp"
    const registrations = "club:delivery:register"
    const counter = key => scalar("SELECT count FROM rate_limits WHERE key=$1", [key])
    const join = n => auth.request("register", { ...profile, email: "budget" + n + "@example.org" },
      "192.0.2." + n, send)
    assert.ok(sent.has(await login()))
    now += hour
    assert.ok(sent.has(await join(10)))
    assert.equal(await scalar("SELECT max(window_start)::text FROM rate_limits WHERE key=$1", [registrations]), String(start))
    await query("UPDATE rate_limits SET count=299 WHERE key=$1", [registrations])
    await query("UPDATE rate_limits SET count=300 WHERE key=$1", [total])
    const race = await Promise.all([join(11), join(12)])
    assert.equal(race.filter(id => sent.has(id)).length, 1)
    assert.equal(await counter(registrations), 300)
    assert.equal(sent.has(await join(13)), false)
    assert.equal(await counter(total), 301)
    assert.ok(sent.has(await login()))
    assert.equal(await counter(total), 302)
    assert.equal(await counter(registrations), 300)

    now += hour
    await query("UPDATE rate_limits SET count=399 WHERE key=$1", [total])
    await query("UPDATE rate_limits SET count=290 WHERE key=$1", [registrations])
    const last = await Promise.all([login(), join(14)])
    assert.equal(last.filter(id => sent.has(id)).length, 1)
    assert.equal(sent.has(await join(15)), false)
    assert.equal(await counter(total), 400)
    assert.equal(await counter(registrations), sent.has(last[1]) ? 291 : 290)
    now = start + 24 * hour - 1
    assert.equal(sent.has(await join(16)), false)
    now++
    assert.ok(sent.has(await join(17)))
    assert.equal(await counter(total), 1)
    assert.equal(await counter(registrations), 1)
    // A deployment during an old window has only the aggregate count.
    await query("DELETE FROM rate_limits WHERE key=$1", [registrations])
    await query("UPDATE rate_limits SET count=300 WHERE key=$1", [total])
    assert.equal(sent.has(await join(18)), false)
    assert.equal(await counter(total), 300)
    assert.ok(sent.has(await login()))
    assert.equal(await counter(registrations), 300)
    console.log("PASS synchronized OTP windows, registration reservation and concurrent final allocations")
  } finally {
    await pool.end()
  }
}
