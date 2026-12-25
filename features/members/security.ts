import "server-only"
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto"

export const cookieName = (secure: boolean) => secure ? "__Host-cm-member" : "cm-member"

export function memberToken(cookie: string | null, secure: boolean) {
  const prefix = cookieName(secure) + "="
  const matches = cookie?.split(";").map(s => s.trim()).filter(s => s.startsWith(prefix))
  return matches?.length === 1 ? matches[0].slice(prefix.length) : null
}

export const OTP_LIFETIME = 10 * 60_000
export const MAX_ATTEMPTS = 5
export const RESEND_DELAY = 60_000
export const SESSION_LIFETIME = 30 * 86_400_000

export function otpKey(value: string | undefined) {
  const key = Buffer.from(value ?? "", "base64")
  if (key.length !== 32 || key.toString("base64") !== value) throw new Error("member_auth_unavailable")
  return key
}

export function memberCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("")
}

export function otp() {
  return randomInt(1_000_000).toString().padStart(6, "0")
}

export function otpDigest(key: Buffer, id: string, purpose: string, emailKey: string, digits: string) {
  return createHmac("sha256", key).update(JSON.stringify(["member-otp", id, purpose, emailKey, digits])).digest("hex")
}

export function matchesOtp(expected: string, candidate: string) {
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(candidate, "hex"))
}

export function bearer() {
  return randomBytes(32).toString("base64url")
}

export function sessionDigest(token: string) {
  return createHash("sha256").update("member-session:").update(token).digest("hex")
}

// Public correlation only. The stored session digest binds this tag to
// 256 fresh secret bits. The challenge handle itself never enters the cookie.
export function generation(handle: string) {
  return createHash("sha256").update("club-generation:").update(handle).digest("base64url")
}

export function sessionGeneration(token: string) {
  return token.split(".")[1] ?? generation(token) // pre-M02-A cookies
}

export function validSessionToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}(?:\.[A-Za-z0-9_-]{43})?$/.test(value)
}

type Lifetime = { createdAt: number; expiresAt: number }

export function sessionActive(row: Lifetime & { revokedAt: number | null }, now: number) {
  return row.revokedAt === null && row.createdAt <= now && now < row.expiresAt &&
    now < row.createdAt + SESSION_LIFETIME
}

export function challengeActive(row: Lifetime & { state: string; attempts: number }, now: number) {
  return row.state === "open" && row.attempts < MAX_ATTEMPTS &&
    row.createdAt <= now && now < row.expiresAt && now < row.createdAt + OTP_LIFETIME
}

export function canResend(last: number, now: number) {
  return now >= last + RESEND_DELAY
}
