import "server-only"
import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import { realtimeOutbox } from "../../db/schema"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../db/transaction"
import { deliveryFailure, publish, realtimeConfig, type StaffEvent } from "./ably"

export async function invalidateSessions(tx: DatabaseTransaction, version: number) {
  return invalidateStaff(tx, "sessions", version)
}

export async function invalidateStaff(tx: DatabaseTransaction, aggregateId: string, version: number) {
  const config = realtimeConfig()
  if (!config) return
  const now = Date.now()
  await tx.insert(realtimeOutbox).values({
    id: randomUUID(),
    createdAt: now,
    nextAttemptAt: now,
    aggregateId,
    eventType: aggregateId === "sessions" ? "sessions.changed" : "operations.changed",
    audience: config.channel,
    version,
  })
}

type Claim = StaffEvent & { attempts: number }

export async function claimSessions(channel: string, now: number) {
  return withDatabaseTransaction(async (tx) => {
    await tx.execute(sql`DELETE FROM realtime_outbox WHERE id IN (
      SELECT id FROM realtime_outbox WHERE audience = ${channel} AND delivered_at < ${now - 86400000}
      ORDER BY delivered_at LIMIT 50 FOR UPDATE SKIP LOCKED)`)
    const result = await tx.execute<Claim>(sql`
      WITH due AS (
        SELECT id FROM realtime_outbox
        WHERE audience = ${channel} AND event_type IN ('sessions.changed','operations.changed')
          AND delivered_at IS NULL AND next_attempt_at <= ${now}
          AND (lease_until IS NULL OR lease_until <= ${now})
        ORDER BY next_attempt_at, id LIMIT 50 FOR UPDATE SKIP LOCKED
      )
      UPDATE realtime_outbox o SET lease_until = ${now + 30000}, attempts = attempts + 1
      FROM due WHERE o.id = due.id RETURNING o.id, o.version::text, o.attempts, o.event_type AS type, o.aggregate_id AS "aggregateId"`)
    return result.rows
  })
}

// Coalesce only within one aggregate. A failed batch can be safely redelivered.
// The attempt number fences late completions after a lease has been reclaimed.
export async function dispatchSessions(send = publish) {
  const config = realtimeConfig()
  if (!config) return
  try {
    const batch = await claimSessions(config.channel, Date.now())
    if (!batch.length) return
    const newest = new Map<string, StaffEvent>()
    for (const { id, type, aggregateId, version } of batch) {
      if (BigInt(version) > BigInt(newest.get(aggregateId)?.version ?? 0))
        newest.set(aggregateId, { id, type, aggregateId, version })
    }
    const events = [...newest.values()]
    let delivered = false
    try {
      await send(config, events.length === 1 ? events[0] : events)
      delivered = true
    } catch (error) {
      const repeated = batch.some(row => row.attempts >= 4)
      console.warn(repeated ? "Repeated staff invalidation failure" : "Staff invalidation failure", deliveryFailure(error))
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
