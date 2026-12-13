import "server-only"
import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import { realtimeOutbox } from "../../db/schema"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../db/transaction"
import { publish, realtimeConfig, type StaffEvent } from "./ably"

export async function invalidateSessions(tx: DatabaseTransaction, version: number) {
  const config = realtimeConfig()
  if (!config) return
  const now = Date.now()
  await tx.insert(realtimeOutbox).values({
    id: randomUUID(),
    createdAt: now,
    nextAttemptAt: now,
    aggregateId: "sessions",
    eventType: "sessions.changed",
    audience: config.channel,
    version,
  })
}

type Claim = { id: string; version: string; attempts: number }

export async function claimSessions(channel: string, now: number) {
  return withDatabaseTransaction(async (tx) => {
    await tx.execute(sql`DELETE FROM realtime_outbox WHERE id IN (
      SELECT id FROM realtime_outbox WHERE audience = ${channel} AND delivered_at < ${now - 86400000}
      ORDER BY delivered_at LIMIT 50 FOR UPDATE SKIP LOCKED)`)
    const result = await tx.execute<Claim>(sql`
      WITH due AS (
        SELECT id FROM realtime_outbox
        WHERE audience = ${channel} AND event_type = 'sessions.changed' AND aggregate_id = 'sessions'
          AND delivered_at IS NULL AND next_attempt_at <= ${now}
          AND (lease_until IS NULL OR lease_until <= ${now})
        ORDER BY next_attempt_at, id LIMIT 50 FOR UPDATE SKIP LOCKED
      )
      UPDATE realtime_outbox o SET lease_until = ${now + 30000}, attempts = attempts + 1
      FROM due WHERE o.id = due.id RETURNING o.id, o.version::text, o.attempts`)
    return result.rows
  })
}

// One staff aggregate so far. Newer versions supersede all earlier claimed versions.
// The attempt number fences late completions after a lease has been reclaimed.
export async function dispatchSessions(send = publish) {
  const config = realtimeConfig()
  if (!config) return
  try {
    const batch = await claimSessions(config.channel, Date.now())
    if (!batch.length) return
    const newest = batch.reduce((a, b) => (BigInt(a.version) > BigInt(b.version) ? a : b))
    const event: StaffEvent = {
      id: newest.id,
      type: "sessions.changed",
      aggregateId: "sessions",
      version: newest.version,
    }
    let delivered = false
    try {
      await send(config, event)
      delivered = true
    } catch {
      if (batch.some((row) => row.attempts >= 4)) console.warn("Repeated staff invalidation failure")
    }
    const now = Date.now()
    await withDatabaseTransaction(async (tx) => {
      await tx.execute(sql`
        UPDATE realtime_outbox SET lease_until = NULL,
          delivered_at = ${delivered ? now : null}::bigint,
          next_attempt_at = ${now}::bigint + CASE attempts WHEN 1 THEN 5000 WHEN 2 THEN 15000
            WHEN 3 THEN 60000 ELSE 300000 END
        WHERE (id, attempts) IN (${sql.join(
          batch.map((row) => sql`(${row.id}, ${row.attempts}::int)`),
          sql`, `
        )})
          AND delivered_at IS NULL`)
    })
  } catch {
    // A delivery or acknowledgement crash leaves the lease available for recovery.
    console.warn("Staff invalidation deferred")
  }
}
