import "../../support/register-types.mjs"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import test from "node:test"
import assert from "node:assert/strict"

const load = createRequire(import.meta.url)
const { registration, emailIdentity, MemberInputError } = load("../../../features/members/identity.ts")
const { memberCode, otp, otpDigest, matchesOtp, challengeActive, sessionActive, canResend, otpKey } =
  load("../../../features/members/security.ts")

const today = "2026-12-24"
const profile = { fullName: "  آمنة بن علي ", phone: " +216 12 345 678 ", birthday: "2000-02-29",
  email: "  Sara.Example+Home@GMAIL.com ", language: "ar" }

test("registration requires all profile fields and rejects injected authority", () => {
  for (const key of Object.keys(profile)) {
    const input = { ...profile }
    delete input[key]
    assert.throws(() => registration(input, today), MemberInputError)
    assert.throws(() => registration({ ...profile, [key]: " " }, today), MemberInputError)
  }
  for (const input of [null, [], { ...profile, memberId: "x" }, { ...profile, language: "de" },
    { ...profile, phone: "hello" }, { ...profile, fullName: "x".repeat(121) }])
    assert.throws(() => registration(input, today), MemberInputError)
})

test("normalization preserves aliases, Unicode and shared international phone numbers", () => {
  const first = registration(profile, today)
  assert.equal(first.fullName, "آمنة بن علي")
  assert.equal(first.emailKey, "sara.example+home@gmail.com")
  assert.equal(first.email, "Sara.Example+Home@GMAIL.com")
  for (const language of ["fr", "en"]) {
    const other = registration({ ...profile, email: "saraexample@gmail.com", fullName: "Zoë 李", language }, today)
    assert.notEqual(other.emailKey, first.emailKey)
    assert.equal(other.phone, first.phone)
    assert.equal(other.fullName, "Zoë 李")
  }
})

test("civil birthday accepts today and leap day without timezone conversion", () => {
  for (const birthday of [today, "2024-02-29", "1900-01-01"])
    assert.equal(registration({ ...profile, birthday }, today).birthday, birthday)
  for (const birthday of ["1900-02-29", "2026-12-25", "2024-04-31", "2020-2-1", "0000-01-01", "2001-01-01T00:00Z"])
    assert.throws(() => registration({ ...profile, birthday }, today), { field: "birthday" })
})

test("validation errors carry a safe field and never echo the input", () => {
  for (const bad of ["a@b", ".bad@example.org", "a..b@example.org", "a@-b.org", "a @example.org", "a@x.org\nBcc:x"])
    assert.throws(() => emailIdentity(bad), { field: "email", message: "invalid_member_input" })
})

test("membership identifiers and OTPs have distinct human input formats", () => {
  for (let i = 0; i < 100; i++) {
    assert.match(memberCode(), /^[A-HJKMNP-Z2-9]{8}$/)
    assert.match(otp(), /^[0-9]{6}$/)
  }
})

test("keyed OTP comparisons bind identity, purpose and challenge and preserve leading zeros", () => {
  const key = otpKey(randomBytes(32).toString("base64"))
  const args = ["id", "register", "a@example.org", "001234"]
  const digest = otpDigest(key, ...args)
  assert.ok(matchesOtp(digest, otpDigest(key, ...args)))
  for (const [i, value] of ["other", "login", "b@example.org", "001235"].entries())
    assert.equal(matchesOtp(digest, otpDigest(key, ...args.with(i, value))), false)
  for (const value of ["", "bad", "x".repeat(44)]) assert.throws(() => otpKey(value), /member_auth_unavailable/)
})

test("challenge expiry, attempts, supersession, replay and resend boundaries", () => {
  const open = { state: "open", createdAt: 1, expiresAt: 600001, attempts: 4 }
  assert.ok(challengeActive(open, 600000))
  assert.equal(challengeActive(open, 600001), false)
  assert.equal(challengeActive({ ...open, attempts: 5 }, 100), false)
  for (const state of ["consumed", "superseded", "failed", "expired"])
    assert.equal(challengeActive({ ...open, state }, 100), false)
  assert.equal(canResend(1, 60000), false)
  assert.ok(canResend(1, 60001))
})

test("sessions have absolute server expiry and revocation", () => {
  const row = { createdAt: 10, expiresAt: 100, revokedAt: null }
  assert.ok(sessionActive(row, 99))
  assert.equal(sessionActive(row, 9), false)
  assert.equal(sessionActive(row, 100), false)
  assert.equal(sessionActive({ ...row, revokedAt: 42 }, 50), false)
})
