import "../../support/register-types.mjs"
import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"

const load = createRequire(import.meta.url)
Object.assign(process.env, { NODE_ENV: "test", DATABASE_DRIVER: "postgres",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/unused", DATABASE_URL_POOLED: "" })
const { clubHandler, memberCookie } = load("../../../features/members/http.ts")
const { template } = load("../../../features/communications/templates.ts")
const { mailConfig } = load("../../../features/communications/smtp.ts")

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

test("secure member cookies are host-only and expire with the session", () => {
  const cookie = memberCookie(true, { token: "sample", expiresAt: 2000000000000 })
  assert.match(cookie, /^__Host-cm-member=sample;/)
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", new Date(2000000000000).toUTCString()])
    assert.ok(cookie.includes(part))
  assert.doesNotMatch(cookie, /Domain=/i)
  assert.match(memberCookie(true), /Max-Age=0/)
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
  const base = { NODE_ENV: "production", EMAIL_FROM_NAME: "Club", GMAIL_USER: "a@example.org", GMAIL_APP_PASSWORD: "abcdefghijklmnop" }
  assert.equal(mailConfig(base).from.address, base.GMAIL_USER)
  assert.equal(mailConfig({ ...base, GMAIL_USER: "b@example.org" }).from.address, "b@example.org")
  for (const bad of [{}, { ...base, GMAIL_APP_PASSWORD: "" }, { ...base, EMAIL_FROM_NAME: "a\r\nBcc:x" },
    { ...base, CLUB_SMTP_CAPTURE_PORT: "1025" }, { ...base, GMAIL_USER: "a@example.org,b@example.org" }])
    assert.throws(() => mailConfig(bad), /mail_unavailable/)
  assert.equal(mailConfig({ NODE_ENV: "development", CLUB_SMTP_CAPTURE_PORT: "1025" }).transport.host, "127.0.0.1")
})
