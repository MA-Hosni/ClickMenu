import "server-only"
import { createHash } from "node:crypto"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction as Tx } from "../../db/transaction"
import { mailConfig } from "./smtp"

const day = 86400000
export function senderKey() {
  return (
    "club:notifications:" +
    createHash("sha256")
      .update(mailConfig().from.address.toLowerCase())
      .digest("hex")
  )
}
export function allowed(bulk: boolean) {
  try {
    const config = mailConfig()
    return (
      config.transport.host === "127.0.0.1" ||
      (process.env.VERCEL_ENV === "production" &&
        process.env.CLUB_NOTIFICATIONS === "enabled" &&
        (!bulk || process.env.CLUB_MARKETING === "approved"))
    )
  } catch {
    return false
  }
}
// Separate, non-borrowing partitions. OTP 400 + welcome 50 + other 40 = 490.
// First use and rollover of both non-auth counters share one serialized decision.
export async function reserve(tx: Tx, bulk: boolean) {
  const key = senderKey()
  await tx.execute<Record<string, unknown>>(
    sql`select pg_advisory_xact_lock(hashtextextended(${key},0))`
  )
  const now = Date.now()
  const { rows } = await tx.execute<{
    key: string
    count: number
    window_start: string
  }>(sql`
 select * from rate_limits where key in (${key},${key + ":bulk"},${key + ":block"}) and window_start>${now - day}`)
  const row = (suffix: string) => rows.find((r) => r.key === key + suffix)
  if (
    row(":block") ||
    Number(row("")?.count) >= 40 ||
    (bulk && Number(row(":bulk")?.count) >= 25)
  )
    return false
  for (const k of bulk ? [key, key + ":bulk"] : [key]) {
    await tx.execute<
      Record<string, unknown>
    >(sql`insert into rate_limits(key,count,window_start) values(${k},1,${now})
 on conflict(key) do update set count=case when rate_limits.window_start<=${now - day} then 1 else rate_limits.count+1 end,
 window_start=case when rate_limits.window_start<=${now - day} then ${now} else rate_limits.window_start end`)
  }
  return true
}
export async function block(tx: Tx) {
  await tx.execute<
    Record<string, unknown>
  >(sql`insert into rate_limits(key,count,window_start) values(${senderKey() + ":block"},1,${Date.now()})
 on conflict(key) do update set window_start=excluded.window_start`)
}
export async function capacity(tx: Tx) {
  if (!allowed(false)) return "off"
  const key = senderKey()
  const { rows } = await tx.execute<Record<string, unknown>>(
    sql`select key,count from rate_limits where key in (${key},${key + ":bulk"},${key + ":block"}) and window_start>${Date.now() - day}`
  )
  if (rows.some((r) => r.key === key + ":block")) return "blocked"
  if (!allowed(true)) return "off"
  return rows.some((r) => Number(r.count) >= (r.key === key ? 40 : 25))
    ? "limited"
    : "ready"
}
