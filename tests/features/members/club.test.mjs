import "../../support/register-types.mjs"
import test from "node:test"
import { randomBytes } from "node:crypto"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const load = createRequire(import.meta.url)
Object.assign(process.env, { NODE_ENV: "test", TRUSTED_CLIENT_IP_HEADER: "x-real-ip", DATABASE_DRIVER: "postgres",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/unused", DATABASE_URL_POOLED: "" })
const { clubHandler, memberCookie } = load("../../../features/members/http.ts")
const { template } = load("../../../features/communications/templates.ts")
const { mailConfig, sender } = load("../../../features/communications/smtp.ts")
const gmail = { EMAIL_FROM_NAME: "Club", GMAIL_USER: "a@example.org", GMAIL_APP_PASSWORD: randomBytes(8).toString("hex") }

test("club mutations reject foreign origins, bad media types and unsupported methods without storage", async () => {
  const url = "https://localhost/api/club/challenges"
  const handler = clubHandler("challenge", () => assert.fail())
  for (const [method, origin, type, status] of [
    ["GET", "https://localhost", "application/json", 405],
    ["POST", "https://other.invalid", "application/json", 403],
    ["POST", "https://localhost", "application/jsonp", 415],
  ]) {
    const res = await handler(new Request(url, { method, headers: { origin, "content-type": type } }))
    assert.equal(res.status, status)
    assert.match(res.headers.get("cache-control"), /private.*no-store/)
  }
})

test("Club generation is stable for legacy cookies and bound into the new session digest", () => {
  const { bearer, generation, validSessionToken, sessionGeneration, sessionDigest } = load("../../../features/members/security.ts")
  const secret = bearer()
  const tag = generation(bearer())
  const token = secret + "." + tag
  assert.ok(validSessionToken(secret) && validSessionToken(token))
  assert.equal(sessionGeneration(secret), generation(secret))
  assert.notEqual(sessionGeneration(secret), secret)
  assert.equal(sessionGeneration(token), tag)
  assert.notEqual(sessionDigest(token), sessionDigest(secret + "." + generation(secret)))
  assert.equal(validSessionToken(token + "." + tag), false)
})

test("secure member cookies are host-only and expire with the session", () => {
  const cookie = memberCookie(true, { token: "sample", expiresAt: 2000000000000 })
  assert.match(cookie, /^__Host-cm-member=sample;/)
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", new Date(2000000000000).toUTCString()])
    assert.ok(cookie.includes(part))
  assert.doesNotMatch(cookie, /Domain=/i)
  assert.doesNotMatch(cookie, /Max-Age=0/)
})

test("production rejects insecure transport even for session reads", async () => {
  const env = process.env
  try {
    process.env = { NODE_ENV: "production", TRUSTED_INGRESS_MODE: "vercel",
      TRUSTED_CLIENT_IP_HEADER: "x-real-ip", SITE_URL: "https://menu.example.org" }
    const handler = clubHandler("session", () => assert.fail())
    const response = await handler(new Request("http://menu.example.org/api/club/session"))
    assert.equal(response.status, 403)
    assert.deepEqual(await response.json(), { error: "forbidden" })
  } finally { process.env = env }
})

for (const language of ["en", "fr", "ar"]) for (const purpose of ["register", "login", "welcome"]) {
  test(`club mail ${language} ${purpose} escapes content and has a text alternative`, () => {
    const render = template(purpose, language, "Café <B> & Co", "آمنة <img>")
    const result = render("001234")
    assert.match(result.html, /&lt;B&gt; &amp; Co/)
    assert.ok(result.html.includes('lang="' + language + '" dir="' + (language === "ar" ? "rtl" : "ltr") + '"'))
    assert.doesNotMatch(result.html, /<img|<script|https?:/i)
    assert.doesNotMatch(result.subject, /[\r\n]/)
    assert.ok(result.text.includes("Café <B> & Co"))
    if (purpose === "welcome") {
      assert.match(result.html, /آمنة &lt;img&gt;/)
      assert.doesNotMatch(result.text, /001234/)
    } else {
      assert.match(result.html, /dir="ltr"[^>]*>001234</)
      assert.match(result.text, /001234/)
    }
  })
}

test("SMTP configuration fails closed, switches senders and confines capture to local tests", () => {
  const base = { NODE_ENV: "production", ...gmail }
  assert.equal(mailConfig(base).from.address, base.GMAIL_USER)
  assert.equal(mailConfig({ ...base, GMAIL_USER: "b@example.org" }).from.address, "b@example.org")
  for (const bad of [{}, { ...base, GMAIL_APP_PASSWORD: "" }, { ...base, EMAIL_FROM_NAME: "a\r\nBcc:x" },
    { ...base, CLUB_SMTP_CAPTURE_PORT: "1025" }, { ...base, GMAIL_USER: "a@example.org,b@example.org" }])
    assert.throws(() => mailConfig(bad), /mail_unavailable/)
  assert.equal(mailConfig({ NODE_ENV: "development", CLUB_SMTP_CAPTURE_PORT: "1025" }).transport.host, "127.0.0.1")
})

test("SMTP blocks Preview, incomplete hosting, CI and test credentials before transport creation", t => {
  const create = t.mock.method(load("nodemailer"), "createTransport", () => ({}))
  const original = process.env
  const prod = { ...gmail, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production" }
  const capture = { ...gmail, NODE_ENV: "development", CLUB_SMTP_CAPTURE_PORT: "1025" }
  try {
    for (const env of [
      { ...prod, VERCEL_ENV: "preview" }, { ...prod, VERCEL_TARGET_ENV: "preview" },
      { ...gmail, NODE_ENV: "production", VERCEL_URL: "host.invalid" },
      { ...gmail, NODE_ENV: "production", TRUSTED_INGRESS_MODE: "vercel" },
      { ...gmail, NODE_ENV: "production", VERCEL_REGION: "test" },
      { ...gmail, NODE_ENV: "production", VERCEL: "1" },
      { ...gmail, NODE_ENV: "production", VERCEL_ENV: "production" },
      { ...prod, NODE_ENV: "development" }, { ...prod, VERCEL_ENV: "staging" },
      { ...capture, VERCEL_ENV: "preview" }, { ...capture, VERCEL: "1" },
      { ...gmail, NODE_ENV: "test" }, { ...gmail, NODE_ENV: "development", NODE_TEST_CONTEXT: "child-v8" },
      { ...gmail, NODE_ENV: "production", CI: "true" }, gmail,
    ]) {
      process.env = env
      assert.throws(() => sender(), /mail_unavailable/)
    }
    assert.equal(create.mock.callCount(), 0)
    for (const env of [prod, { ...gmail, NODE_ENV: "production" }, { ...gmail, NODE_ENV: "development" }]) {
      const { transport } = mailConfig(env)
      assert.equal(transport.host, "smtp.gmail.com")
      assert.ok(transport.secure && transport.tls.rejectUnauthorized)
    }
    assert.equal(mailConfig({ ...capture, NODE_ENV: "test", CI: "true" }).transport.host, "127.0.0.1")
  } finally { process.env = original }
})

function request(action, value) {
  const origin = "https://localhost"
  const read = action === "session"
  return clubHandler(action, () => assert.fail())(new Request(origin + "/api/club", {
    method: read ? "GET" : "POST", body: read ? undefined : "{}",
    headers: { origin, "x-real-ip": "192.0.2.1", "content-type": "application/json", cookie: value ? "__Host-cm-member=" + value : "" },
  }))
}

test("absent and malformed cookies cost no rate or session queries", async t => {
  const store = t.mock.method(load("../../../lib/rate-limit-store.ts"), "postgresRateLimitStore", () => assert.fail())
  for (const value of [undefined, "short", "+".repeat(43)]) {
    assert.deepEqual(await (await request("session", value)).json(), { member: null })
    assert.deepEqual(await (await request("logout", value)).json(), { authenticated: false })
  }
  assert.equal(store.mock.callCount(), 0)
})

for (const action of ["challenge", "verify", "session", "logout"]) {
  test(action + " limits include private reset delay before touching credentials", async t => {
    t.mock.method(Date, "now", () => 600000 + 40123)
    const keys = []
    t.mock.method(load("../../../lib/rate-limit-store.ts"), "postgresRateLimitStore", () => ({
      hit: key => { keys.push(key.split(":")[0]); return 100000 },
    }))
    const response = await request(action, "a".repeat(43))
    assert.equal(response.status, 429)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    assert.equal(response.headers.get("set-cookie"), null)
    assert.deepEqual(await response.json(), { error: "rate_limited" })
    assert.deepEqual(keys, [action === "session" ? "clubSession" : action === "logout" ? "clubLogout" : "clubIngress"])
    assert.equal(response.headers.get("retry-after"), ["session", "logout"].includes(action) ? "20" : "560")
  })
}

test("429 with no reset delay still asks for at least one second", async t => {
  const { ApiError } = load("../../../lib/api-security.ts")
  t.mock.method(load("../../../lib/rate-limit-store.ts"), "postgresRateLimitStore", () => {
    throw new ApiError("private", 429)
  })
  const response = await request("challenge")
  assert.equal(response.headers.get("retry-after"), "1")
  assert.deepEqual(await response.json(), { error: "rate_limited" })
})
