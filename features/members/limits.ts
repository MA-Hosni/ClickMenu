import "server-only"
import { createHmac } from "node:crypto"
import { eq, inArray, sql } from "drizzle-orm"
import { rateLimits } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import { canResend } from "./security"

const minute = 60_000
const limits = {
  requestIp: [240, 10 * minute],
  verifyIp: [1000, 10 * minute],
  sends: [5, 60 * minute],
  checks: [15, 60 * minute],
  welcome: [50, 24 * 60 * minute],
} as const

const totalKey = "club:delivery:otp"
const registrationKey = "club:delivery:register"
const day = 24 * 60 * minute

// Serialize both purposes, including first use and the window rollover. Read
// the clock after acquiring the lock. Only successful allocations write counts.
export async function allocateOtp(tx: DatabaseTransaction, purpose: "register" | "login", clock: () => number) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${totalKey}, 0))`)
  const now = clock()
  const rows = await tx.select().from(rateLimits).where(inArray(rateLimits.key, [totalKey, registrationKey]))
  const total = rows.find(row => row.key === totalKey && row.windowStart > now - day)
  const start = total?.windowStart ?? now
  const used = total?.count ?? 0
  if (used >= 400) return false

  const registrations = rows.find(row => row.key === registrationKey && row.windowStart === start)
  // On upgrade an existing global window has no purpose breakdown. Treat its
  // prior allocations conservatively, without ever reserving against logins.
  const joined = registrations?.count ?? Math.min(used, 300)
  const registering = purpose === "register"
  if (registering && joined >= 300) return false

  const allocations = [{ key: totalKey, windowStart: start, count: used + 1 }]
  if (registering || !registrations) allocations.push({
    key: registrationKey, windowStart: start, count: joined + Number(registering),
  })
  await tx.insert(rateLimits).values(allocations).onConflictDoUpdate({
    target: rateLimits.key,
    set: { windowStart: sql`excluded.window_start`, count: sql`excluded.count` },
  })
  return true
}

export function subject(secret: Buffer, value: string) {
  return createHmac("sha256", secret).update("member-limit:").update(value).digest("hex")
}

// Same rate_limits store and retention as V2. Charge inside the caller's
// transaction so concurrent resends cannot bypass a limit or reset a newer row.
export async function charge(tx: DatabaseTransaction, bucket: keyof typeof limits, digest: string, now: number) {
  const [max, duration] = limits[bucket]
  const key = "club:" + bucket + ":" + digest
  const reset = sql`${rateLimits.windowStart} <= ${now - duration}`
  const [row] = await tx.insert(rateLimits).values({ key, windowStart: now, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        windowStart: sql`CASE WHEN ${reset} THEN excluded.window_start ELSE ${rateLimits.windowStart} END`,
        count: sql`CASE WHEN ${reset} THEN 1 ELSE least(${rateLimits.count} + 1, ${max + 1}) END`,
      },
    }).returning({ count: rateLimits.count })
  return row.count <= max
}

// Keyed across both purposes and retained even if delivery fails or the
// challenge is consumed. The advisory lock also covers the first insertion.
export async function reserveSend(tx: DatabaseTransaction, identity: string, clock: () => number) {
  const key = "club:resend:" + identity
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`)
  const [last] = await tx.select().from(rateLimits).where(eq(rateLimits.key, key))
  const now = clock()
  if (last && !canResend(last.windowStart, now)) return false
  if (!await charge(tx, "sends", identity, now)) return false
  await tx.insert(rateLimits).values({ key, windowStart: now, count: 1 })
    .onConflictDoUpdate({ target: rateLimits.key, set: { windowStart: now } })
  return true
}
