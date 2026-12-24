import "server-only"
import { createHmac } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import { rateLimits } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import { canResend } from "./security"

const minute = 60_000
const limits = {
  requestIp: [240, 10 * minute],
  verifyIp: [1000, 10 * minute],
  sends: [5, 60 * minute],
  checks: [15, 60 * minute],
  delivery: [400, 24 * 60 * minute],
  welcome: [50, 24 * 60 * minute],
} as const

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
