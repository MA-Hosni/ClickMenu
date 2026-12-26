import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import { mock } from "node:test"
import { capture, content, digits } from "../support/smtp.mjs"
import "../support/register-types.mjs"

const load = createRequire(import.meta.url)
const origin = "https://localhost"
const register = { purpose: "register", fullName: "آمنة <نور>", birthday: "2000-02-29",
  phone: "+216 12 345 678", email: "Member+One@example.org", language: "ar" }

export async function testClub(query, config) {
  assert.equal(config.host, "127.0.0.1")
  assert.equal(config.database, "admin_test")
  assert.equal(process.env.NODE_ENV, "development")
  const sink = await capture()
  const { messages, replies } = sink
  const env = { ...process.env }
  Object.assign(process.env, { CLUB_SMTP_CAPTURE_PORT: sink.port, MEMBER_OTP_KEY: randomBytes(32).toString("base64"),
    GMAIL_USER: "", GMAIL_APP_PASSWORD: "", EMAIL_FROM_NAME: "Test Club", TRUSTED_INGRESS_MODE: "" })
  // The preceding admin rehearsal simulates a hosted deployment.
  for (const key of Object.keys(process.env)) if (key === "VERCEL" || key.startsWith("VERCEL_")) delete process.env[key]
  const { clubHandler } = load("../../features/members/http.ts")
  const { maintainMembership, welcome } = load("../../features/communications/member-mail.ts")
  const work = []
  const drain = async () => { while (work.length) await work.shift()() }
  const handler = action => clubHandler(action, task => work.push(task))
  const scalar = async (sql, params) => Object.values((await query(sql, params)).rows[0])[0]
  async function call(action, body, cookie = "") {
    const route = action === "wallet" ? load("../../features/loyalty/wallet-http.ts").readWallet : handler(action)
    const response = await route(new Request(origin + "/api/club/" + action, {
      method: body ? "POST" : "GET", headers: { "content-type": "application/json", origin, cookie },
      body: body && JSON.stringify(body),
    }))
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    return { status: response.status, retry: response.headers.get("retry-after"),
      inactive: response.headers.get("X-Club-Inactive"),
      cookie: response.headers.get("set-cookie")?.split(";")[0], body: await response.json() }
  }
  async function challenge(data) {
    const res = await call("challenge", data)
    assert.equal(res.status, 202)
    assert.equal(res.retry, null)
    assert.deepEqual(Object.keys(res.body).sort(), ["challengeId", "generation", "lifetimeMs", "resendMs"])
    assert.match(res.body.generation, /^[A-Za-z0-9_-]{43}$/)
    assert.notEqual(res.body.generation, res.body.challengeId)
    assert.equal(res.body.lifetimeMs, 600000)
    assert.equal(res.body.resendMs, 60000)
    assert.match(res.body.challengeId, /^[A-Za-z0-9_-]{43}$/)
    return res.body.challengeId
  }
  const login = { purpose: "login", email: " member+one@EXAMPLE.ORG " }
  try {
    for (const field of ["email", "fullName", "birthday", "phone"]) {
      const invalid = await call("challenge", { ...register, [field]: undefined })
      assert.equal(invalid.status, 400)
      assert.equal(invalid.body.field, field)
    }
    assert.equal((await call("challenge", { email: "a".repeat(5000) })).status, 413)
    process.env.TRUSTED_CLIENT_IP_HEADER = "x-real-ip"
    assert.equal((await call("challenge", register)).status, 503)
    process.env.TRUSTED_CLIENT_IP_HEADER = ""
    delete process.env.CLUB_SMTP_CAPTURE_PORT
    assert.equal((await call("challenge", register)).status, 503)
    process.env.CLUB_SMTP_CAPTURE_PORT = sink.port
    await challenge({ ...login, email: "missing@example.org" })
    const id = await challenge(register)
    await challenge(register)
    assert.equal(work.length, 1)
    assert.equal(messages.length, 0)
    assert.equal(await scalar("SELECT count(*)::int FROM members"), 0)
    await drain()
    assert.equal(messages.length, 1)
    const code = digits(messages[0])
    assert.ok(content(messages[0], "html").includes('lang="ar" dir="rtl"'))
    const verify = { purpose: "register", challengeId: id, code }
    assert.equal((await call("verify", { ...verify, code: code === "111111" ? "222222" : "111111" })).status, 401)
    const results = await Promise.all([call("verify", verify), call("verify", verify)])
    assert.deepEqual(results.map(r => r.status).sort(), [200, 401])
    const ok = results.find(r => r.status === 200)
    assert.deepEqual(ok.body, { authenticated: true })
    assert.ok(ok.cookie.startsWith("__Host-cm-member="))
    assert.equal((await call("verify", verify)).status, 401)
    assert.equal(messages.length, 1)
    // Break only the saved-branding read in this disposable database.
    const saved = await scalar("SELECT payload FROM restaurant_catalogs WHERE id=1")
    try {
      await query("UPDATE restaurant_catalogs SET payload='invalid' WHERE id=1")
      await drain()
      assert.equal(await scalar("SELECT status FROM mail_jobs WHERE purpose='welcome'"), "queued")
      assert.equal(await scalar("SELECT attempts FROM mail_jobs WHERE purpose='welcome'"), 0)
      assert.equal(await scalar("SELECT count(*)::int FROM rate_limits WHERE key='club:welcome:smtp'"), 0)
      assert.equal((await call("session", undefined, ok.cookie)).body.member.email, register.email)
      assert.equal(messages.length, 1)
    } finally {
      await query("UPDATE restaurant_catalogs SET payload=$1 WHERE id=1", [saved])
    }
    await Promise.all([maintainMembership(), maintainMembership()])
    await welcome()
    assert.equal(await scalar("SELECT count FROM rate_limits WHERE key='club:welcome:smtp'"), 1)
    console.log("PASS branding failure leaves an uncharged queued welcome and valid session, concurrent maintenance recovers once")
    assert.equal(messages.length, 2)
    assert.ok(content(messages[1], "html").includes("&lt;نور&gt;"))
    assert.equal(await scalar("SELECT count(*)::int FROM mail_jobs WHERE purpose='welcome' AND status='sent'"), 1)
    const session = await call("session", undefined, ok.cookie)
    const target = { generation: session.body.generation }
    assert.equal(session.inactive, null)
    assert.match(target.generation, /^[A-Za-z0-9_-]{43}$/)
    assert.ok(session.body.expiresAt > session.body.serverTime)
    assert.equal((await call("logout", {}, ok.cookie)).status, 409)
    assert.equal((await call("session", undefined, "__Host-cm-member=" + target.generation)).body.member, null)
    assert.equal(session.body.member.fullName, register.fullName)
    assert.deepEqual(Object.keys(session.body.member).sort(), ["birthday","code","createdAt","email","fullName","language","phone","progress"])
    await checkProgress(query, () => call("session", undefined, ok.cookie), session.body.member)
    assert.equal((await call("session", undefined, "tabletap_session=" + ok.cookie.split("=")[1])).body.member, null)
    assert.equal((await call("session", undefined, "__Host-cm-member=" + session.body.member.code)).body.member, null)
    const fixed = Date.now()
    const clock = mock.method(Date, "now", () => fixed)
    try {
      await query("UPDATE rate_limits SET window_start=$1, count=899 WHERE key LIKE 'clubSession:%'", [fixed - fixed % 60000])
      assert.equal((await call("wallet", target, ok.cookie)).status, 200)
      await query("UPDATE rate_limits SET count=900 WHERE key LIKE 'clubWallet:%'")
      const throttled = await call("wallet", target, ok.cookie)
      assert.equal(throttled.status, 429)
      assert.equal(throttled.retry, String(Math.ceil((60000 - fixed % 60000) / 1000)))
      const lastSession = await call("session", undefined, ok.cookie)
      assert.equal(lastSession.status, 200)
      assert.equal(lastSession.body.member.email, register.email)
      const blocked = await call("session", undefined, "__Host-cm-member=" + "a".repeat(43))
      assert.equal(blocked.status, 429)
      assert.equal(blocked.retry, String(Math.ceil((60000 - fixed % 60000) / 1000)))
      assert.equal((await call("session")).body.member, null)
      assert.equal((await call("session")).inactive, "none")
      await challenge({ ...login, email: "unknown@example.org" })
      await query("UPDATE rate_limits SET count=1800 WHERE key LIKE 'clubIngress:%'")
      for (const [action, body] of [["challenge", register], ["verify", verify]]) {
        const denied = await call(action, body)
        assert.equal(denied.status, 429)
        assert.equal(denied.retry, String(Math.ceil((600000 - fixed % 600000) / 1000)))
        assert.deepEqual(denied.body, { error: "rate_limited" })
      }
      const loggedOut = await call("logout", target, ok.cookie + "; tabletap_session=staff; cm-order-test=table")
      assert.equal(loggedOut.cookie, undefined)
      assert.equal(loggedOut.status, 200)
      await query("UPDATE rate_limits SET count=240 WHERE key LIKE 'clubLogout:%'")
      assert.equal((await call("logout", {}, ok.cookie)).status, 429)
    } finally {
      clock.mock.restore()
      await query("DELETE FROM rate_limits WHERE key LIKE 'clubWallet:%' OR key LIKE 'clubSession:%' OR key LIKE 'clubLogout:%' OR key LIKE 'clubIngress:%'")
    }
    console.log("PASS independent wallet and session saturation leaves anonymous reads, challenges and logout independent")
    for (let i = 0; i < 2; i++) {
      const loggedOut = await call("logout", target, ok.cookie + "; tabletap_session=staff; cm-order-test=table")
      assert.equal(loggedOut.cookie, undefined)
      assert.equal(loggedOut.status, 200)
    }
    assert.equal((await call("session", undefined, ok.cookie)).body.member, null)
    assert.equal((await call("session", undefined, ok.cookie)).inactive, target.generation)
    console.log("PASS Club HTTP validation, trusted IP, generic challenge, concurrent verification, isolated session and single welcome")

    const stale = await challenge({ ...register, email: "stale@example.org" })
    await query("UPDATE member_challenges SET created_at=1,expires_at=2 WHERE id=$1", [stale])
    await drain()
    assert.equal(messages.length, 2)
    assert.equal(await scalar("SELECT failure FROM mail_jobs WHERE challenge_id=$1", [stale]), "interrupted")
    replies.push("disconnect")
    const lost = await challenge({ ...register, email: "lost@example.org" })
    await drain()
    assert.equal(messages.length, 3)
    assert.equal(await scalar("SELECT state FROM member_challenges WHERE id=$1", [lost]), "failed")
    replies.push("timeout")
    const timed = await challenge({ ...register, email: "timeout@example.org" })
    await drain()
    assert.equal(await scalar("SELECT status FROM mail_jobs WHERE challenge_id=$1", [timed]), "failed")
    assert.equal(messages.length, 3)
    const resend = { ...register, email: "resend@example.org" }
    const first = await challenge(resend)
    await query("UPDATE rate_limits SET window_start=0 WHERE key LIKE 'club:resend:%'")
    const fresh = await challenge(resend)
    await drain()
    assert.equal(messages.length, 4)
    assert.equal(await scalar("SELECT failure FROM mail_jobs WHERE challenge_id=$1", [first]), "interrupted")
    assert.equal(await scalar("SELECT status FROM mail_jobs WHERE challenge_id=$1", [fresh]), "sent")
    const stored = await scalar(`SELECT jsonb_build_array(to_jsonb(c),to_jsonb(j)) FROM member_challenges c
      JOIN mail_jobs j ON j.challenge_id=c.id WHERE c.id=$1`, [fresh])
    assert.equal(JSON.stringify(stored).includes(JSON.stringify(digits(messages.at(-1)))), false)
    console.log("PASS real Nodemailer loopback, stale suppression, lost acknowledgement and greeting timeout without OTP retry")

    await query("UPDATE rate_limits SET window_start=0 WHERE key LIKE 'club:resend:%'")
    const duplicate = await challenge({ ...register, email: login.email, fullName: "Other" })
    await drain()
    const repeat = await call("verify", { ...verify, challengeId: duplicate, code: digits(messages.at(-1)) })
    assert.equal(repeat.status, 200)
    await drain()
    assert.equal(await scalar("SELECT full_name FROM members"), register.fullName)
    assert.equal(await scalar("SELECT count(*)::int FROM mail_jobs WHERE purpose='welcome'"), 1)
    await query("UPDATE member_sessions SET created_at=1, expires_at=2 WHERE revoked_at IS NULL")
    assert.equal((await call("session", undefined, repeat.cookie)).body.member, null)
    const current = await challenge({ ...register, email: "active@example.org" })
    await maintainMembership()
    assert.equal(await scalar("SELECT state FROM member_challenges WHERE id=$1", [current]), "open")
    assert.equal(await scalar("SELECT count(*)::int FROM member_sessions WHERE expires_at=2"), 0)
    await drain()
    const second = await call("verify", { ...verify, challengeId: current, code: digits(messages.at(-1)) })
    assert.equal(second.status, 200)
    const staleLogout = await call("logout", target, second.cookie)
    assert.equal(staleLogout.status, 409)
    assert.equal(staleLogout.cookie, undefined)
    assert.deepEqual(staleLogout.body, { error: "session_changed" })
    assert.equal((await call("session", undefined, second.cookie)).body.member.email, "active@example.org")
    replies.push(451, 250)
    await drain()
    assert.equal(await scalar("SELECT attempts FROM mail_jobs WHERE purpose='welcome' AND attempts=2 AND status='sent'"), 2)
    const third = await challenge({ ...register, email: "third@example.org" })
    await drain()
    const proof = { ...verify, challengeId: third, code: digits(messages.at(-1)) }
    const conflict = await call("verify", proof, second.cookie)
    assert.equal(conflict.status, 409)
    assert.equal(conflict.cookie, undefined)
    const confirmed = await call("verify", proof)
    assert.equal(confirmed.status, 200)
    replies.push("disconnect")
    await drain()
    await maintainMembership()
    assert.equal(await scalar("SELECT count(*)::int FROM mail_jobs WHERE purpose='welcome' AND failure='interrupted' AND attempts=1"), 1)
    assert.equal((await call("session", undefined, confirmed.cookie)).body.member.email, "third@example.org")
    const other = await handler("session")(new Request(origin + "/api/club/session?memberId=other", {
      headers: { cookie: second.cookie },
    }))
    assert.equal((await other.json()).member.email, "active@example.org")
    console.log("PASS duplicate registration, expired sessions, cleanup, transient welcome retry and uncertain delivery quarantine")

    if (process.env.CLICKMENU_TEST_CHROME === "1") {
      await query("UPDATE rate_limits SET window_start=0 WHERE key LIKE 'club:resend:%'")
      await browserLogin(handler, login, drain, messages)
    }
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key]
    Object.assign(process.env, env)
    sink.close()
  }
}

async function browserLogin(handler, login, drain, messages) {
  const { chromium } = await import("@playwright/test")
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  try {
    const page = await browser.newPage()
    const actions = { "/api/club/challenges": "challenge", "/api/club/challenges/verify": "verify",
      "/api/club/session": "session", "/api/club/logout": "logout" }
    await page.route("**/*", async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      const action = actions[url.pathname]
      if (!action) return route.fulfill({ contentType: "text/html", body: "<title>Test</title>" })
      const result = await handler(action)(new Request(url, { method: request.method(),
        headers: await request.allHeaders(), body: request.postData() }))
      await route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: await result.text() })
    })
    const call = (path, body) => page.evaluate(async ([path, body]) => {
      const response = await fetch("/api/club/" + path, body ? { method: "POST",
        headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
      return response.json()
    }, [path, body])
    await page.goto(origin)
    const { challengeId } = await call("challenges", login)
    await drain()
    const before = messages.length
    const result = await call("challenges/verify", { challengeId, purpose: "login", code: digits(messages.at(-1)) })
    assert.equal(result.authenticated, true)
    assert.equal(await page.evaluate(() => document.cookie), "")
    await page.reload()
    assert.equal((await call("session")).member.email, register.email)
    await page.goto(origin + "/other")
    await call("logout", { generation: (await call("session")).generation })
    await page.goBack()
    assert.equal((await call("session")).member, null)
    await drain()
    assert.equal(messages.length, before)
    console.log("PASS Chrome login, HttpOnly, reload, logout and fresh session lookup after back navigation")
  } finally { await browser.close() }
}

async function checkProgress(query, read, { progress, ...profile }) {
  assert.deepEqual(progress,{rank:0,bps:0,spend:0,next:150000,stamps:null})
  const { rows: [settings] } = await query("DELETE FROM club_settings WHERE id=1 RETURNING policy,revision")
  try {
    const result = await read()
    assert.equal(result.status, 200)
    assert.deepEqual(result.body.member, profile)
  } finally {
    await query("INSERT INTO club_settings(id,policy,revision) VALUES(1,$1,$2)", [settings.policy, settings.revision])
  }
  assert.deepEqual((await read()).body.member.progress, progress)
}
